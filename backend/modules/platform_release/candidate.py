"""Candidate manifest (Tribe 6 P2, CS-200, REQ-6).

  python -m modules.platform_release.candidate --id ID [--evidence PATH ...] [--out-root DIR]

Writes one canonical, immutable `docs/evidence/release/<ID>/manifest.json` describing HEAD:
- the source commit;
- SHA-256 of every lockfile (the committed blob at the source commit; an untracked lockfile is hashed from the
  working tree and marked `tracked: false`);
- the flag registry version and hash;
- the declared-routes hash, plus the schema paths the app really serves;
- the schema revision marker;
- the evidence links;
- the UTC creation time.

T18-R2 (D-67): it first runs the perf profile (`perf.gate`: `pytest -m perf`, 3 passes of 3, each on a calm machine)
and refuses the cut otherwise; the result is recorded under `perf`.

The command refuses if tracked files differ from HEAD outside `docs/`, `memory/` (documents, never served) and the platform-owned `.emergent/` (T21 H1), so the manifest describes a commit
and not a working tree.
"""
from __future__ import annotations

import argparse
import dataclasses
import json
import sys
from pathlib import Path

from .common import RELEASE_DIR, REPO, git, sha256_bytes, utc_iso

LOCKFILES = ("backend/requirements.txt", "mobile/yarn.lock", "frontend/yarn.lock")
SCHEMA_REVISION = "r0: no migrations; MongoDB collections are created on first write"
MANIFEST_VERSION = 1
NON_CODE = ("docs/", "memory/")  # evidence and planning documents: never served, may be uncommitted
PLATFORM_OWNED = (".emergent/",)  # T21 H1 (D-97): platform-written, never served; the ONLY other drift the cut ignores
CODE_DIRS = ("backend", "mobile", "frontend")  # untracked files here would be served but not in the commit
ROUTES_FILE = "backend/tests/harness/added_routes.py"
STAMP_FILE = "backend/RELEASE_COMMIT"  # written by write(): the serving commit for images without .git


def _canon(obj) -> bytes:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), default=sorted).encode()


def lockfiles(commit: str, repo: Path = REPO) -> dict:
    out = {}
    for path in LOCKFILES:
        tracked = bool(git("ls-files", path, repo=repo))
        if tracked:
            import subprocess
            blob = subprocess.run(["git", "show", f"{commit}:{path}"], cwd=repo, capture_output=True, check=True).stdout
        else:
            p = repo / path
            blob = p.read_bytes() if p.is_file() else None
        out[path] = {"sha256": sha256_bytes(blob) if blob is not None else None, "tracked": tracked}
    return out


def flags_identity() -> dict:
    from modules.platform_flags import registry
    return {"registry_version": registry.REGISTRY_VERSION, "registry_digest": registry.REGISTRY_DIGEST,
            "registry_sha256": sha256_bytes(_canon([dataclasses.asdict(e) for e in registry.ENTRIES]))}


def routes_identity() -> dict:
    import server  # the real app: schema paths as served, not as hoped
    from tests.harness.added_routes import ADDED_ROUTES

    from . import info
    declared = [dataclasses.asdict(a) for a in ADDED_ROUTES]
    return {"sha256": sha256_bytes(_canon(declared)), "count": len(declared),
            "file_sha256": sha256_bytes((REPO / ROUTES_FILE).read_bytes()),  # hidden routes included; checked at close-out
            "schema_paths": sorted(server.app.openapi()["paths"]),
            "route_digest": info.route_digest(server.app)}  # REQ-28: the full table, for when the schema is hidden


def contract_identity() -> dict:
    """Tribe 12 CS-161 (REQ-6/7/8): refuse to cut while the contract test fails; record the snapshot."""
    from modules.platform_api import contract as api
    findings = api.gate()
    if findings:
        raise RuntimeError(f"contract test fails: {len(findings)} finding(s), first {json.dumps(findings[0])}")
    rel = str(api.SNAPSHOT.relative_to(REPO))
    if not git("ls-files", "--", rel, repo=REPO):
        raise RuntimeError(f"{rel} is not committed")
    return {"snapshot": rel, "sha256": sha256_bytes(api.SNAPSHOT.read_bytes()),
            "n1_released": api.last_released()[0]}


def default_evidence(repo: Path = REPO) -> list[str]:
    ev = sorted(str(p.relative_to(repo)) for p in (repo / "docs" / "evidence" / "tribe").glob("phase-00*/summary.md"))
    return ev + ["docs/evidence/tribe/phase-006/"]


def drift(repo: Path = REPO) -> list[str]:
    """The tracked-tree drift check, before the perf passes and again at build (T21 H1, D-97). Ignored: documents
    (`docs/`, `memory/`), the stamp, and platform-owned `.emergent/` only. Anything else (a served file, a test file,
    untracked code) refuses. Returns every changed tracked path (the ignored ones end up in `uncommitted_documents`)."""
    changed = [ln.split(maxsplit=1)[1] for ln in git("status", "--porcelain", "--untracked-files=no", repo=repo)
               .splitlines() if ln.strip()]
    untracked_code = [ln[3:] for ln in git("status", "--porcelain", "--untracked-files=all", "--", *CODE_DIRS, repo=repo)
                      .splitlines() if ln.startswith("??") and ln[3:] not in LOCKFILES]
    modified = [f for f in changed if not f.startswith(NON_CODE + PLATFORM_OWNED) and f != STAMP_FILE]
    if modified or untracked_code:
        parts = ([f"tracked files differ from HEAD: {modified[:5]}"] if modified else []) + \
                ([f"untracked code files: {untracked_code[:5]}"] if untracked_code else [])
        raise RuntimeError("; ".join(parts) + "; commit first")
    return changed


def build(cid: str, evidence: list[str] | None = None, repo: Path = REPO, perf: dict | None = None) -> dict:
    changed = drift(repo)
    commit = git("rev-parse", "HEAD", repo=repo)
    contract = contract_identity()
    return {"manifest_version": MANIFEST_VERSION, "id": cid, "source_commit": commit, "contract": contract,
            "lockfiles": lockfiles(commit, repo), "flags": flags_identity(), "declared_routes": routes_identity(),
            "uncommitted_documents": sorted(set(changed) - {STAMP_FILE}),
            "schema_revision": SCHEMA_REVISION, "evidence": evidence if evidence is not None else default_evidence(repo),
            **({"perf": perf} if perf is not None else {}),
            "created_utc": utc_iso()}


def write(manifest: dict, out_root: Path = RELEASE_DIR) -> Path:
    d = Path(out_root) / manifest["id"]
    p = d / "manifest.json"
    if p.exists():
        raise FileExistsError(f"{p} exists: a candidate manifest is immutable")
    d.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(manifest, indent=1, sort_keys=True) + "\n")
    if Path(out_root).resolve() == RELEASE_DIR.resolve():  # the real candidate stamps the commit; test copies do not
        (REPO / STAMP_FILE).write_text(manifest["source_commit"] + "\n")
        if manifest.get("contract"):  # Tribe 12: this candidate's contract, the N-1 for the next one once Released
            from modules.platform_api import contract as api
            api.RELEASED_DIR.mkdir(parents=True, exist_ok=True)
            (api.RELEASED_DIR / f"{manifest['id']}.openapi.json").write_bytes(api.SNAPSHOT.read_bytes())
    return p


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--id", required=True)
    ap.add_argument("--evidence", nargs="*")
    ap.add_argument("--out-root", type=Path, default=RELEASE_DIR)
    a = ap.parse_args(argv)
    import re
    if not re.match(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$", a.id):
        print("refused: bad candidate id", file=sys.stderr)
        return 2
    try:
        import time as _t

        from . import perf
        rec = a.out_root / f"{a.id}-perf-{_t.strftime('%Y%m%dT%H%M%SZ', _t.gmtime())}.json"  # D-81: kept either way
        drift()  # T21 H1: refuse before spending the perf passes; build() checks again after them
        p = write(build(a.id, a.evidence, perf=perf.gate(record=rec)), a.out_root)
    except (RuntimeError, FileExistsError) as e:
        print(f"refused: {e}", file=sys.stderr)
        return 2
    print(p)
    return 0


if __name__ == "__main__":
    sys.exit(main())
