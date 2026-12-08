#!/usr/bin/env python3
"""SKETCH (untested, for measuring the simplify proposal): scripts/progress.py at its smallest that still meets CLAUDE.md s9.

Commands: seed, add, status, mark, record, update. Percent = floor(done x 10000 / total) / 100.
Checks on a pocket claimed done, all read from a clean checkout of HEAD: (1) its commit is on HEAD's history and changed
evidence/<id>/tests.txt; (2) tests.txt is `$ <command>` ... `exit code: 0` and a clean node --test run (Node 24, spec reporter);
(3) every test the spec names is defined in a committed test file and has its own pass line; (4) `update` re-runs 3 random
done pockets in that checkout and applies checks 2 and 3 to the re-run. Exit: 0 fine, 1 a check fails, 2 refused, 4 secret.
"""
import argparse
import csv
import json
import os
import random
import re
import subprocess
import sys
import tempfile
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")
ROOT = Path(__file__).resolve().parents[1]
LEDGER, PROGRESS_MD, PHASES = ROOT / "plan/progress.csv", ROOT / "PROGRESS.md", ROOT / "memory/product/TRIBE-BUILD-GUIDE/phases"
FIELDS = ["id", "phase", "title", "status", "commit", "evidence"]
STATUSES = ("todo", "doing", "done", "blocked")
PROVE = ("Benchmark run", "Design gate", "Independent review", "Device regression")
ID = re.compile(r"(P\d{3}-[AB])\.[A-Za-z0-9]+")
ENV = ("PATH", "HOME", "LANG", "TZ", "TMPDIR", "JAVA_HOME", "ANDROID_HOME", "GRADLE_USER_HOME")  # nothing secret passes
WARNING = re.compile(r"^\(node:\d+\) (\[\w+\] )?\w*Warning", re.M)
TEST_FILE = re.compile(r"\.test\.m?[jt]s$")
COMMAND = re.compile(r"(\w+=\S+ )*node --test( --[\w-]+(=\S+)?)*( \S+\.test\.m?[jt]s)+")   # a re-run must run real test files


class Refused(Exception):
    pass


def git(*args: str, cwd: Path = ROOT) -> str:
    return subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, check=True, env=clean_env()).stdout


def clean_env() -> dict[str, str]:
    return {k: v for k, v in os.environ.items() if k in ENV} | {"NO_COLOR": "1"}


def now() -> datetime:
    return datetime.fromisoformat(os.environ["PROGRESS_NOW"]).astimezone(IST) if "PROGRESS_NOW" in os.environ else datetime.now(IST)


def pct(bp: int) -> str:
    return f"{bp // 100}.{bp % 100:02d}"


# ------------------------------------------------------------------ the guide and the ledger

def expected() -> list[tuple[str, str]]:
    """Every guide pocket (`- **A.**` lines before 'Done means proven') and 4 prove pockets per phase, in guide order."""
    rows = []
    for f in sorted(PHASES.glob("P[0-9][0-9][0-9].md")):
        text, feature = f.read_text(encoding="utf-8").split("## Done means proven")[0], ""
        for line in text.splitlines():
            if m := re.match(r"### (\S+) · ", line):
                feature = m.group(1) + ": "
            elif m := re.match(r"- \*\*([0-9]?[A-Z])\.\*\*\s*(\*\*(.+?)\*\*|.*?[.:](?=\s|$)|.*)", line):
                title = (m.group(3) or m.group(2)).replace("`", "").strip().rstrip(".:").strip()[:120]
                rows.append((f"{f.stem}-A.{m.group(1)}", feature + title))
        rows += [(f"{f.stem}-B.{n}", title) for n, title in enumerate(PROVE, 1)]
    return rows


def load(complete: bool = True) -> list[dict[str, str]]:
    rows = list(csv.DictReader(LEDGER.open(encoding="utf-8"))) if LEDGER.exists() else []
    if rows and (list(rows[0]) != FIELDS or any(None in r.values() or None in r for r in rows)):
        raise Refused(f"{LEDGER}: every row must have exactly the fields {','.join(FIELDS)}")
    return valid(rows, complete)


def valid(rows: list[dict[str, str]], complete: bool = True) -> list[dict[str, str]]:
    """The total cannot shrink: every guide and prove pocket has a row; ids are unique and well formed; statuses known."""
    ids = [r["id"] for r in rows]
    phases = {f.stem for f in PHASES.glob("P[0-9][0-9][0-9].md")}
    bad = [r["id"] for r in rows if not (m := ID.fullmatch(r["id"])) or r["phase"] != m.group(1) or r["status"] not in STATUSES
           or r["id"][:4] not in phases]
    missing = [pid for pid, _ in expected() if pid not in set(ids)] if complete else []
    if bad or missing or len(ids) != len(set(ids)):
        raise Refused(f"invalid ledger: bad rows {bad[:5]}, missing {missing[:5]}, duplicates {len(ids) - len(set(ids))}")
    return rows


def save(rows: list[dict[str, str]]) -> None:
    rank = {pid: n for n, (pid, _) in enumerate(expected())}
    with tempfile.NamedTemporaryFile("w", dir=LEDGER.parent, delete=False, newline="", encoding="utf-8") as fh:
        out = csv.DictWriter(fh, FIELDS, lineterminator="\n")
        out.writeheader()
        out.writerows(sorted(rows, key=lambda r: (r["phase"], rank.get(r["id"], len(rank)))))
    os.replace(fh.name, LEDGER)


# ------------------------------------------------------------------ checks 1 to 3, on a clean checkout of HEAD

@contextmanager
def head_tree():
    with tempfile.TemporaryDirectory() as tmp:
        git("worktree", "add", "--detach", "--quiet", tmp, "HEAD")
        try:
            yield Path(tmp)
        finally:
            git("worktree", "remove", "--force", tmp)


def commits() -> dict[str, set[str]]:
    """Check 1 for every pocket at once: each commit on HEAD's history that changed a tests.txt, and which ones."""
    if git("rev-parse", "--is-shallow-repository").strip() == "true":
        raise Refused("a shallow clone cannot show the history check 1 needs")
    log = git("log", "--format=%x00%H", "--name-only", "HEAD", "--", "evidence/*/tests.txt")
    return {h: set(files) for h, *files in (block.split() for block in log.split("\0")[1:])}


def run_problems(run: str, names: list[str]) -> list[str]:
    """Checks 2 and 3 on one run's text: the command, exit code 0, a clean node summary, a pass line per named test."""
    lines = run.rstrip("\n").split("\n")
    count = {k: sum(map(int, re.findall(rf"^ℹ {k} (\d+)$", run, re.M))) for k in ("pass", "fail", "skipped", "todo", "cancelled")}
    problems = [f"{k} {n}" for k, n in count.items() if n and k != "pass"]
    problems += ["the first line is not `$ node --test <test files>`"] * (not COMMAND.fullmatch(lines[0][2:]) or not lines[0].startswith("$ "))
    problems += ["exit code is not 0"] * (lines[-1] != "exit code: 0")
    problems += ["no passing test"] * (not count["pass"]) + ["a runtime warning"] * bool(WARNING.search(run))
    return problems + [f"`{n}` has no pass line" for n in names if not re.search(rf"^\s*✔ {re.escape(n)} \(\d[\d.]*ms\)$", run, re.M)]


def pocket_problems(tree: Path, row: dict[str, str], touched: dict[str, set[str]], tests: str) -> list[str]:
    pid = row["id"]
    run_file, specs = tree / f"evidence/{pid}/tests.txt", list(tree.glob(f"specs/{pid}-*/spec.md"))
    if f"evidence/{pid}/tests.txt" not in touched.get(row["commit"], ()):
        return [f"check 1: {row['commit'][:12] or 'no commit'} is not a commit on HEAD that changed evidence/{pid}/tests.txt"]
    if not run_file.exists() or len(specs) != 1:
        return [f"check 2: evidence/{pid}/tests.txt or its one spec is not committed"]
    spec = specs[0].read_text(encoding="utf-8")
    section = spec.split("\n## Tests\n", 1)[-1].split("\n## ", 1)[0] if "\n## Tests\n" in spec else ""
    names = re.findall(r"^- `([^`]+)`$", section, re.M)
    problems = ["check 3: the spec names no test"] * (not names) + [f"check 3: `{n}` is in no test file" for n in names if n not in tests]
    if re.search(r"^Changes a screen: yes$", spec, re.M) and not list(tree.glob(f"previews/{pid}/*.png")):
        problems.append(f"check 2: the spec changes a screen, previews/{pid}/ has no image")
    return problems + [f"check 2/3: {p}" for p in run_problems(run_file.read_text(encoding="utf-8"), names)]


def summarize(rows: list[dict[str, str]], tree: Path) -> dict:
    touched = commits()
    tests = "\n".join(p.read_text(encoding="utf-8") for p in tree.rglob("*") if TEST_FILE.search(p.name) and "node_modules" not in p.parts)
    failing = {r["id"]: p for r in rows if r["status"] == "done" and (p := pocket_problems(tree, r, touched, tests))}
    verified = [r["id"] for r in rows if r["status"] == "done" and r["id"] not in failing]
    return {"verified": verified, "failing": failing, "bp": len(verified) * 10000 // len(rows)}


def first_line(done: int, total: int, bp: int, at: datetime) -> str:
    return f"PROGRESS {pct(bp)}%  ({done:,} / {total:,} pockets)   scripts/progress.py at {at:%H:%M} IST"


# ------------------------------------------------------------------ record and the re-check

def run(command: str, cwd: Path, timeout: int) -> tuple[int, str]:
    """`bash -c command`, minimal environment, stdout and stderr in order, the whole process group killed at the timeout."""
    p = subprocess.Popen(["bash", "-c", command], cwd=cwd, env=clean_env(), stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         start_new_session=True)
    try:
        out = p.communicate(timeout=timeout)[0]
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, 9)
        out = p.communicate()[0] + f"\n(stopped after {timeout} s)\n".encode()
    kept = [x for x in out.decode("utf-8", "replace").split("\n") if not x.startswith("Picked up ")]
    return p.returncode if p.returncode >= 0 else 124, "\n".join(kept)


def as_run(command: str, code: int, output: str) -> str:
    header = f"# recorded {now():%Y-%m-%d %H:%M} IST at {git('rev-parse', '--short=7', 'HEAD').strip()}; lines starting with \"Picked up \" are left out"
    return "\n".join([f"$ {command}", header, output.rstrip("\n"), f"exit code: {code}"]) + "\n"


def secret_free(text: str) -> bool:
    """scripts/scan-logs.mjs on the text (stdin); a scanner that cannot run counts as a hit."""
    scan = subprocess.run(["node", str(ROOT / "scripts/scan-logs.mjs"), "-"], input=text, capture_output=True, text=True, check=False)
    return scan.returncode == 0


def cmd_record(a: argparse.Namespace) -> int:
    next(r for r in load() if r["id"] == a.id)
    if git("status", "--porcelain", "--untracked-files=no").strip() or not COMMAND.fullmatch(a.command):
        raise Refused("record needs a clean tracked tree and a command like `node --test <test files>`")
    code, output = run(a.command, ROOT, a.timeout)
    text = as_run(a.command, code, output)
    if not secret_free(text):
        print("record refused: the output holds secret-looking or personal data; nothing saved", file=sys.stderr)
        return 4
    (ROOT / f"evidence/{a.id}").mkdir(parents=True, exist_ok=True)
    (ROOT / f"evidence/{a.id}/tests.txt").write_text(text, encoding="utf-8")
    print(f"recorded evidence/{a.id}/tests.txt (exit code {code})")
    return code


def recheck(tree: Path, pool: list[str], rng: random.Random, timeout: int) -> tuple[list[str], list[str]]:
    picked, failed = rng.sample(pool, min(3, len(pool))), []
    for pid in picked:
        command = (tree / f"evidence/{pid}/tests.txt").read_text(encoding="utf-8").split("\n", 1)[0][2:]
        spec = next(tree.glob(f"specs/{pid}-*/spec.md")).read_text(encoding="utf-8")
        text = as_run(command, *run(command, tree, timeout))
        problems = run_problems(text, re.findall(r"^- `([^`]+)`$", spec.split("\n## Tests\n", 1)[-1], re.M))
        if problems or not secret_free(text):
            failed.append(pid)
            print(f"{pid}: re-check failed: {'; '.join(problems) or 'secret-looking output (not shown)'}", file=sys.stderr)
    return picked, failed


# ------------------------------------------------------------------ commands

def cmd_seed(a: argparse.Namespace) -> int:
    rows = load(complete=False)
    have = {r["id"] for r in rows}
    added = [dict(id=pid, phase=pid.split(".")[0], title=t, status="todo", commit="", evidence="") for pid, t in expected() if pid not in have]
    save(rows + added)
    print(f"seed: added {len(added)} rows ({len(rows) + len(added):,} pockets in all)")
    return 0


def cmd_add(a: argparse.Namespace) -> int:
    rows = load() + [dict(id=a.id, phase=a.id.split(".")[0], title=" ".join(a.title.split()), status="todo", commit="", evidence="")]
    save(valid(rows))                                               # refuses a bad or repeated id
    print(f"added {a.id} ({len(rows):,} pockets in all; the percent can go down)")
    return 0


def cmd_status(a: argparse.Namespace) -> int:
    rows = load()
    with head_tree() as tree:
        s = summarize(rows, tree)
    if a.json:
        print(json.dumps({"percent": pct(s["bp"]), "done": len(s["verified"]), "total": len(rows), "failing": s["failing"]}, indent=1))
    else:
        print(first_line(len(s["verified"]), len(rows), s["bp"], now()), *(f"{k}: {p}" for k, ps in s["failing"].items() for p in ps), sep="\n")
    return 1 if s["failing"] else 0


def cmd_mark(a: argparse.Namespace) -> int:
    rows = load()
    row = next(r for r in rows if r["id"] == a.id)
    if a.status == "done":
        commit = a.commit or git("log", "-1", "--format=%H", "--", f"evidence/{a.id}/tests.txt").strip()
        candidate = dict(row, status="done", commit=commit, evidence=f"evidence/{a.id}/")
        with head_tree() as tree:
            problems = summarize([candidate], tree)["failing"].get(a.id, [])
        if problems:
            print(*problems, "not marked done", sep="\n", file=sys.stderr)
            return 1
        row.update(candidate)
    row["status"] = a.status
    save(rows)
    return 0


def cmd_update(a: argparse.Namespace) -> int:
    rows, at = load(), now()
    with head_tree() as tree:
        s = summarize(rows, tree)
        rng = random.Random(a.seed) if a.seed is not None else random.SystemRandom()
        picked, failed = recheck(tree, s["verified"], rng, a.timeout)
    back = [*s["failing"], *failed]
    rows = load()                                                   # read again: a mark made during the re-check is kept
    for r in rows:
        r["status"] = "doing" if r["id"] in back and r["status"] == "done" else r["status"]
    save(rows)
    done = [p for p in s["verified"] if p not in failed]
    bp, prev = len(done) * 10000 // len(rows), previous()
    lines = [first_line(len(done), len(rows), bp, at), since(prev, at, bp, done, len(rows)),
             f"Abhi chal raha: {a.now or 'kuch nahi'}", f"Atka hua: {a.blocked or 'kuch nahi'}",
             f"Jaanch: {len(picked)} done pockets dobara test kiye: {len(picked) - len(failed)}/{len(picked)} pass"
             + (f" · wapas doing: {', '.join(back)}" if back else ""), f"Agla: {a.next or 'tay nahi'}"]
    meta = json.dumps({"at": at.isoformat(timespec="minutes"), "bp": bp, "total": len(rows), "done": done}, separators=(",", ":"))
    old = re.sub(r"^<!-- progress .* -->\n", "", PROGRESS_MD.read_text(encoding="utf-8"), flags=re.M)   # only the newest keeps it
    head, sep, rest = old.partition("\n## ")
    entry = f"## {at:%Y-%m-%d %H:%M} IST\n<!-- progress {meta} -->\n```text\n" + "\n".join(lines) + "\n```\n"
    PROGRESS_MD.write_text(head.rstrip("\n") + "\n\n" + entry + ("\n## " + rest if sep else ""), encoding="utf-8")
    print(*lines, sep="\n")
    return 0


def previous() -> dict | None:
    m = re.search(r"^<!-- progress (\{.*\}) -->$", PROGRESS_MD.read_text(encoding="utf-8"), re.M) if PROGRESS_MD.exists() else None
    return json.loads(m.group(1)) if m else None


def since(prev: dict | None, at: datetime, bp: int, done: list[str], total: int) -> str:
    if prev is None:
        return "Pichhle 3 ghante: yeh pehla update hai"
    then = datetime.fromisoformat(prev["at"]).astimezone(IST)
    h, m = divmod(int((at - then).total_seconds()) // 60, 60)
    new, lost = [p for p in done if p not in prev["done"]], [p for p in prev["done"] if p not in done]
    text = f"Pichhle {h} ghante {m} min ({then:%H:%M} IST se): {'+' if bp >= prev['bp'] else '-'}{pct(abs(bp - prev['bp']))}% ({len(new)} pockets)"
    text += (": " + ", ".join(new)) * bool(new) + (" · wapas doing: " + ", ".join(lost)) * bool(lost)
    return text + (f" · total badla: {prev['total']:,} → {total:,}" if prev["total"] != total else "")


def main() -> int:
    ap = argparse.ArgumentParser(prog="scripts/progress.py")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("seed").set_defaults(fn=cmd_seed)
    p = sub.add_parser("add")
    p.add_argument("id")
    p.add_argument("--title", required=True)
    p.set_defaults(fn=cmd_add)
    p = sub.add_parser("status")
    p.add_argument("--json", action="store_true")
    p.set_defaults(fn=cmd_status)
    p = sub.add_parser("mark")
    p.add_argument("id")
    p.add_argument("status", choices=STATUSES)
    p.add_argument("--commit")
    p.set_defaults(fn=cmd_mark)
    p = sub.add_parser("record")
    p.add_argument("id")
    p.add_argument("command")
    p.add_argument("--timeout", type=int, default=3600)
    p.set_defaults(fn=cmd_record)
    p = sub.add_parser("update")
    for opt in ("--now", "--blocked", "--next"):
        p.add_argument(opt, default="")
    p.add_argument("--seed", type=int)
    p.add_argument("--timeout", type=int, default=3600)
    p.set_defaults(fn=cmd_update)
    a = ap.parse_args()
    try:
        return a.fn(a)
    except (Refused, StopIteration, subprocess.CalledProcessError) as e:
        print(f"progress: refused: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
