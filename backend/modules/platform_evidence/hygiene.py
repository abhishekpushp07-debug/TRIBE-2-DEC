"""Evidence hygiene: find secrets, tokens, signed URLs, emails and phone numbers. Report file, line and kind only.

    cd /app/backend
    python -m modules.platform_evidence.hygiene                 # scan docs/evidence and docs/decisions
    python -m modules.platform_evidence.hygiene PATH [PATH...]  # scan given files or folders
    python -m modules.platform_evidence.hygiene --self-test     # planted fake values must all be caught

Exit 0 = clean (or self-test passed), 1 = hits found (or self-test failed). Values are never printed.
Extends the Tribe 1 scan (docs/evidence/tribe/phase-001/commands.md §6).
"""
from __future__ import annotations

import argparse
import re
import subprocess
import sys
import tempfile
from functools import lru_cache
from pathlib import Path

from modules.platform_evidence import history

REPO = Path(__file__).resolve().parents[3]
DEFAULT_ROOTS = (REPO / "docs" / "evidence", REPO / "docs" / "decisions")
ENV_FILES = (REPO / "backend" / ".env", REPO / "mobile" / ".env", REPO / "frontend" / ".env")
MESSAGE = "evidence contains a secret or personal data"

PATTERNS: tuple[tuple[str, re.Pattern], ...] = tuple((k, re.compile(p)) for k, p in (
    ("db_url", r"\b(?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis|amqps?)://\S+"),
    ("signed_url_param", r"[?&](?:X-Amz-Signature|X-Amz-Credential|Signature|sig|token|access_token)=[^\s&\"']+"),
    ("url", r"\bhttps?://[^\s)\"'<>]+"),
    ("aws_access_key", r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b"),
    ("jwt", r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}"),
    ("private_key", r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    ("secret_assignment",
     r"(?i)\b(?:secret|token|password|passwd|api[_-]?key|access[_-]?key)\b[\"']?\s*[:=]\s*[\"']?[^\s\"',]{8,}"),
    ("email", r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b"),
    ("phone", r"(?<![\w.+])(?:\+91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?![\w.])"),
    ("phone", r"(?<!\w)\+\d{1,3}(?:[\s-]?\d){7,13}(?!\d)"),
    ("phone", r"(?<![\w.])\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?![\w.])"),
    ("id_number", r"(?<![\w.-])\d{4}[\s-]\d{4}[\s-]\d{4}(?![\w.-])"),
    ("bearer_token", r"(?i)\bbearer\s+[A-Za-z0-9._~+/-]{16,}"),
))
_LONG = re.compile(r"[A-Za-z0-9+/_=-]{32,}")
# U-01b: one MANIFEST.md table row, exactly "| `path` | lines | bytes | `64-hex` |", nothing else on the line.
_MANIFEST_ROW = re.compile(r"\|\s*`[^`|\s]+`\s*\|\s*\d+\s*\|\s*\d+\s*\|\s*`[0-9a-f]{64}`\s*\|\s*")


@lru_cache(maxsize=1)
def env_values() -> tuple[tuple[str, str], ...]:
    """(name, value) for every .env value worth matching literally. Values stay in memory only."""
    out = []
    for f in ENV_FILES:
        if not f.exists():
            continue
        for line in f.read_text().splitlines():
            if "=" not in line or line.lstrip().startswith("#"):
                continue
            k, v = line.split("=", 1)
            v = v.strip().strip("\"'")
            if len(v) >= 6 and not re.fullmatch(r"\d+|true|false", v, re.I):
                out.append((k.strip(), v))
    return tuple(out)


@lru_cache(maxsize=256)
def _is_commit(s: str) -> bool:
    return subprocess.run(["git", "-C", str(REPO), "cat-file", "-e", f"{s}^{{commit}}"],
                          capture_output=True).returncode == 0


def _long_tokens(line: str):
    for m in _LONG.finditer(line):
        s = m.group(0)
        hexy = re.fullmatch(r"[0-9a-fA-F]{32,}", s)
        mixed = "/" not in s and re.search(r"\d", s) and re.search(r"[A-Z]", s) and re.search(r"[a-z]", s)
        if not (hexy or mixed):
            continue
        if re.fullmatch(r"[0-9a-f]{40}", s) and (_is_commit(s) or s in history.PRE_FORK_COMMITS):
            continue  # a commit of this repository, or a listed pre-fork commit (D-105)
        if re.fullmatch(r"[0-9a-f]{64}", s) and ("sha256" in line.lower() or _MANIFEST_ROW.fullmatch(line)):
            continue  # a recorded SHA-256 digest (labelled line, or a MANIFEST row: `path` | lines | bytes | `digest`)
        yield m


def find(line: str, envs=None) -> list[tuple[str, tuple[int, int]]]:
    """All (kind, span) hits in one line."""
    hits = [(k, m.span()) for k, p in PATTERNS for m in p.finditer(line)]
    hits += [("long_token", m.span()) for m in _long_tokens(line)]
    for name, v in (env_values() if envs is None else envs):
        i = line.find(v)
        if i >= 0:
            hits.append((f"env_value:{name}", (i, i + len(v))))
    return hits


def redact(text: str, envs=None) -> str:
    out = []
    for line in text.split("\n"):
        for kind, (a, b) in sorted(find(line, envs), key=lambda h: -h[1][0]):
            line = line[:a] + f"<redacted:{kind.split(':')[0]}>" + line[b:]
        out.append(line)
    return "\n".join(out)


def _files(roots):
    for r in roots:
        r = Path(r)
        if r.is_file():
            yield r
        elif r.is_dir():
            yield from sorted(p for p in r.rglob("*") if p.is_file())


def scan(roots=DEFAULT_ROOTS, envs=None) -> dict:
    """Scan text files. Returns {"result", "files_scanned", "binary_skipped", "hits": [{file, line, kind}]}."""
    hits, scanned, binary = [], 0, 0
    for f in _files(roots):
        try:
            text = f.read_bytes().decode("utf-8")
            if "\x00" in text:
                raise UnicodeDecodeError("utf-8", b"", 0, 1, "nul")
        except UnicodeDecodeError:
            binary += 1
            continue
        scanned += 1
        shown = str(f.relative_to(REPO)) if f.is_relative_to(REPO) else str(f)
        for n, line in enumerate(text.splitlines(), start=1):
            for kind in sorted({k for k, _ in find(line, envs)}):
                hits.append({"file": shown, "line": n, "kind": kind})
    return {"result": "failed" if hits else "clean", "files_scanned": scanned, "binary_skipped": binary,
            "hits": hits}


def _plants() -> list[tuple[str, str]]:
    """Fake values, assembled at runtime so this source file holds none of them literally."""
    return [
        ("aws_access_key", "key AKIA" + "FAKE0000FAKE0000" + " here"),
        ("jwt", "bearer eyJ" + "hbGciOiJIUzI1NiJ9" + ".eyJzdWIiOiJ4In0" + ".c2ln"),
        ("db_url", "conn mongodb" + "://plant:plant@db.invalid/x"),
        ("signed_url_param", "link https" + "://bucket.invalid/obj?X-Amz-Signature=" + "ab" * 8),
        ("url", "see https" + "://plant.invalid/path"),
        ("secret_assignment", "api_key = " + "PLANTED" + "VALUE123"),
        ("private_key", "-----BEGIN " + "RSA PRIVATE KEY-----"),
        ("email", "mail harness.plant" + "@" + "example.invalid"),
        ("phone", "call +91 98" + "765 43210"),
        ("phone", "intl +44 20" + " 7946 0958"),
        ("phone", "us (415) 555" + "-0134"),
        ("id_number", "idn 2345 6789" + " 0123"),
        ("bearer_token", "auth Bearer abcdef0123" + "456789xyz"),
        ("long_token", "tok Q7xK2pL9mN4vB8cR" + "1tY6wE3zA5sD0fG2hJ4k"),
        ("long_token", "commit 0123456789abcdef" + "0123456789abcdef01234567"),  # D-105: not a listed pre-fork ID
        ("env_value:FAKE_ENV", "env plantedenv" + "value987"),
    ]


def self_test() -> dict:
    """Every planted value must be caught on its own line, the report must not echo values,
    and a clean control file must give zero hits."""
    plants = _plants()
    envs = (("FAKE_ENV", "plantedenv" + "value987"),)
    with tempfile.TemporaryDirectory(prefix="tribe_hygiene_") as d:
        planted, clean = Path(d) / "planted.md", Path(d) / "clean.md"
        planted.write_text("\n".join(line for _, line in plants) + "\n")
        clean.write_text("# clean\ncommit and digest lines are fine\nsha256 " + "0" * 64 + "\nTRIBE_01 CAMPUS_A\n"
                         + "pre-fork commit " + min(history.PRE_FORK_COMMITS) + "\n")  # D-105: a listed ID is clean
        res = scan([planted], envs=envs)
        clean_res = scan([clean], envs=envs)
    found = {(h["line"], h["kind"]) for h in res["hits"]}
    missed = [f"line {i}: {k}" for i, (k, _) in enumerate(plants, start=1) if (i, k) not in found]
    report = repr(res)
    leaked = [k for k, line in plants if line.split(" ", 1)[1] in report]
    ok = not missed and not leaked and clean_res["result"] == "clean"
    return {"result": "passed" if ok else "failed", "planted": len(plants), "detected": len(plants) - len(missed),
            "missed": missed, "values_echoed": len(leaked), "clean_control_hits": len(clean_res["hits"])}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Evidence hygiene scan (values are never printed).")
    ap.add_argument("paths", nargs="*", type=Path)
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args(argv)
    if a.self_test:
        r = self_test()
        print(f"self-test {r['result']}: detected {r['detected']}/{r['planted']}, values echoed {r['values_echoed']},"
              f" clean-control hits {r['clean_control_hits']}")
        for m in r["missed"]:
            print("  missed", m)
        return 0 if r["result"] == "passed" else 1
    r = scan(a.paths or DEFAULT_ROOTS)
    for h in r["hits"]:
        print(f"{h['file']}:{h['line']}  {h['kind']}")
    print(f"{r['result']}: files_scanned={r['files_scanned']} binary_skipped={r['binary_skipped']} hits={len(r['hits'])}")
    if r["hits"]:
        print(MESSAGE)
    return 1 if r["hits"] else 0


if __name__ == "__main__":
    sys.exit(main())
