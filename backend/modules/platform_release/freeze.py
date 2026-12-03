"""Pocket freeze and release check (Tribe 6 P1, CS-199, REQ-4/REQ-5).

  python -m modules.platform_release.freeze start ID --owns GLOB [GLOB ...] [--depends TEXT ...]
         [--contracts TEXT ...] [--checks TEXT ...] [--baseline COMMIT] [--out-root DIR] [--repo DIR]
  python -m modules.platform_release.freeze check ID [--head COMMIT] [--out-root DIR] [--repo DIR]
  python -m modules.platform_release.freeze rule ID --file PATH --by NAME --reason TEXT [--out-root DIR]

`start` writes <out-root>/<ID>/freeze.md: owned files, dependencies, shared contracts touched, acceptance checks
and the baseline commit, plus one machine-readable JSON block. `check` lists every file changed between the
baseline and HEAD. A file is allowed only if an owned glob matches it, or a recorded ruling names it, or it is the
freeze file itself. The owned globs and the baseline come from the freeze as first committed: a later commit that
widens its own freeze fails the check. Rulings are read from the current file. Exit 0 means pass; exit 1 means fail, and every unlisted file is named. `rule` records a ruling,
the only way past a failure.
"""
from __future__ import annotations

import argparse
import fnmatch
import json
import re
import sys
from pathlib import Path

from .common import POCKETS_DIR, REPO, git, utc_iso

ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")
BLOCK = re.compile(r"```json freeze\n(.*?)\n```", re.S)


def _path(out_root: Path, pocket: str) -> Path:
    if not ID.match(pocket):
        raise ValueError(f"bad pocket id {pocket!r}")
    return out_root / pocket / "freeze.md"


def render(rec: dict) -> str:
    def items(xs):
        return "\n".join(f"- `{x}`" if "/" in x or "*" in x else f"- {x}" for x in xs) or "- (none)"
    rulings = "\n".join(f"- `{r['file']}` · {r['by']} · {r['at']} · {r['reason']}" for r in rec["rulings"]) or "- (none)"
    return (f"# Freeze · {rec['pocket']}\n\n- **Baseline commit:** `{rec['baseline']}`\n- **Frozen:** {rec['created_utc']}\n\n"
            f"## Owned files\n{items(rec['owns'])}\n\n## Dependencies\n{items(rec['depends'])}\n\n"
            f"## Shared contracts touched\n{items(rec['contracts'])}\n\n## Acceptance checks\n{items(rec['checks'])}\n\n"
            f"## Rulings\n{rulings}\n\n```json freeze\n{json.dumps(rec, indent=1, sort_keys=True)}\n```\n")


def load(out_root: Path, pocket: str) -> dict:
    m = BLOCK.search(_path(out_root, pocket).read_text())
    if not m:
        raise ValueError("freeze file has no machine-readable block")
    return json.loads(m.group(1))


def start(pocket, owns, depends=(), contracts=(), checks=(), baseline="HEAD", out_root=POCKETS_DIR, repo=REPO) -> Path:
    if not owns:
        raise ValueError("a freeze must own at least one file or glob")
    p = _path(Path(out_root), pocket)
    if p.exists():
        raise FileExistsError(f"{p} exists: a pocket is frozen once")
    rec = {"pocket": pocket, "baseline": git("rev-parse", baseline, repo=repo), "owns": sorted(owns),
           "depends": list(depends), "contracts": list(contracts), "checks": list(checks), "rulings": [],
           "created_utc": utc_iso()}
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(render(rec))
    return p


def rule(pocket, file, by, reason, out_root=POCKETS_DIR) -> None:
    if not (by and reason):
        raise ValueError("a ruling needs --by and --reason")
    if file.startswith("/") or ".." in Path(file).parts or not file.strip():
        raise ValueError("a ruling names a repository-relative file path")
    rec = load(Path(out_root), pocket)
    rec["rulings"].append({"file": file, "by": by, "reason": reason, "at": utc_iso()})
    _path(Path(out_root), pocket).write_text(render(rec))


def _first_committed(path: Path, repo: Path) -> dict | None:
    """The freeze as first committed. Later edits to owns, baseline or the other frozen fields do not count."""
    try:
        rel = str(path.resolve().relative_to(repo.resolve()))
    except ValueError:
        return None
    added = git("log", "--diff-filter=A", "--format=%H", "--", rel, repo=repo).splitlines()
    if not added:
        return None
    m = BLOCK.search(git("show", f"{added[-1]}:{rel}", repo=repo))
    return json.loads(m.group(1)) if m else None


FROZEN = ("pocket", "baseline", "owns", "depends", "contracts", "checks")


def check(pocket, head="HEAD", out_root=POCKETS_DIR, repo=REPO) -> dict:
    out_root, repo = Path(out_root), Path(repo)
    path = _path(out_root, pocket)
    current = load(out_root, pocket)
    first = _first_committed(path, repo)
    rec = first or current  # not committed yet: the working-tree freeze (reported below)
    edited = [k for k in FROZEN if first is not None and current.get(k) != first.get(k)]
    changed = [f for f in git("diff", "--name-only", f"{rec['baseline']}..{head}", repo=repo).splitlines() if f]
    try:
        own_file = str(path.resolve().relative_to(repo.resolve()))
    except ValueError:
        own_file = None
    ruled = {r["file"] for r in current["rulings"] if r.get("by") and r.get("reason") and r.get("at")}
    unlisted = [f for f in changed if f != own_file and f not in ruled
                and not any(fnmatch.fnmatchcase(f, g) for g in rec["owns"])]
    problems = [f"freeze file edited after it was committed: {edited}"] if edited else []
    if first is None:
        problems.append("freeze file is not committed: commit it before the pocket's work")
    return {"pocket": pocket, "baseline": rec["baseline"][:7], "head": git("rev-parse", "--short=7", head, repo=repo),
            "freeze_committed": first is not None, "changed": len(changed), "ruled": sorted(ruled & set(changed)),
            "unlisted": unlisted, "problems": problems,
            "result": "pass" if not (unlisted or problems) else "fail"}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("start")
    s.add_argument("pocket")
    s.add_argument("--owns", nargs="+", required=True)
    for opt in ("--depends", "--contracts", "--checks"):
        s.add_argument(opt, nargs="*", default=[])
    s.add_argument("--baseline", default="HEAD")
    c = sub.add_parser("check")
    c.add_argument("pocket")
    c.add_argument("--head", default="HEAD")
    r = sub.add_parser("rule")
    r.add_argument("pocket")
    r.add_argument("--file", required=True)
    r.add_argument("--by", required=True)
    r.add_argument("--reason", required=True)
    for p in (s, c, r):
        p.add_argument("--out-root", type=Path, default=POCKETS_DIR)
        p.add_argument("--repo", type=Path, default=REPO)
    a = ap.parse_args(argv)
    try:
        if a.cmd == "start":
            print(start(a.pocket, a.owns, a.depends, a.contracts, a.checks, a.baseline, a.out_root, a.repo))
            return 0
        if a.cmd == "rule":
            rule(a.pocket, a.file, a.by, a.reason, a.out_root)
            print("ruling recorded")
            return 0
        res = check(a.pocket, a.head, a.out_root, a.repo)
    except (ValueError, FileExistsError, FileNotFoundError, RuntimeError) as e:
        print(f"refused: {e}", file=sys.stderr)
        return 2
    print(json.dumps(res, indent=1))
    if res["unlisted"]:
        print("release check FAILED: changed outside the freeze list: " + ", ".join(res["unlisted"]), file=sys.stderr)
    for p in res["problems"]:
        print(f"release check FAILED: {p}", file=sys.stderr)
    return 0 if res["result"] == "pass" else 1


if __name__ == "__main__":
    sys.exit(main())
