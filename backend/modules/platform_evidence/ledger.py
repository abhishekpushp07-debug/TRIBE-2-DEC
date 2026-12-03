"""Ledger row writer: docs/evidence/tribe/pockets/<ID>/ledger.md with every field of plan/04-pocket-method.md §5.

    cd /app/backend
    python -m modules.platform_evidence.ledger CS-001
    python -m modules.platform_evidence.ledger T002-P0 --set "Title=..." --set "Label=Implemented" [--force]

Unknown fields read "Pending". An existing row is only replaced with --force (git keeps the history).
The row is hygiene-scanned before it is written; a hit refuses the write and names the field.
"""
from __future__ import annotations

import argparse
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from modules.platform_evidence import hygiene

REPO = Path(__file__).resolve().parents[3]
POCKETS_DIR = REPO / "docs" / "evidence" / "tribe" / "pockets"
PENDING = "Pending"

# plan/04-pocket-method.md §5, in order.
FIELDS = (
    "ID", "Tribe phase", "Source phase", "Release wave", "Title", "Owner", "Actor", "Precondition",
    "Baseline commit", "Candidate commit", "Flags/config", "Scope files", "Fixture hash/version",
    "Test command + exit code", "Proof links", "Accepted risk", "Rollback", "Label",
)
_ID = re.compile(r"[A-Z][A-Z0-9]{0,9}-[A-Z0-9][A-Z0-9-]{0,19}")


def render(pocket_id: str, values: dict[str, str]) -> str:
    rows = {f: PENDING for f in FIELDS}
    rows.update(values)
    rows["ID"] = pocket_id
    cell = lambda v: v.replace("|", "\\|").replace("\n", " ").strip() or PENDING  # noqa: E731
    lines = [f"# Ledger row · {pocket_id}", "",
             'Fields from `plan/04-pocket-method.md` §5. "Pending" means not yet known.', "",
             "| Field | Value |", "|---|---|"]
    lines += [f"| {f} | {cell(rows[f])} |" for f in FIELDS]
    lines += ["", f"Written (UTC): {datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}", ""]
    return "\n".join(lines)


def parse_sets(pairs: list[str]) -> dict[str, str]:
    canon = {f.lower(): f for f in FIELDS}
    out = {}
    for p in pairs:
        if "=" not in p:
            raise ValueError("--set needs Field=value")
        k, v = p.split("=", 1)
        f = canon.get(k.strip().lower())
        if f is None or f == "ID":
            raise ValueError(f"unknown or fixed field: {k.strip()!r}")
        out[f] = v
    return out


def write(pocket_id: str, values: dict[str, str], force: bool = False, root: Path = POCKETS_DIR) -> Path:
    if not _ID.fullmatch(pocket_id):
        raise ValueError("pocket ID must look like CS-001 or T002-P0")
    bad = [f for f, v in values.items() if hygiene.find(v)]
    if bad:
        raise ValueError(f"{hygiene.MESSAGE}: field(s) {bad}")
    text = render(pocket_id, values)
    path = root / pocket_id / "ledger.md"
    if path.exists() and not force:
        raise FileExistsError(f"{path.relative_to(REPO) if path.is_relative_to(REPO) else path} exists; use --force")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
    return path


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Write one pocket ledger row.")
    ap.add_argument("pocket_id")
    ap.add_argument("--set", action="append", default=[], metavar="FIELD=VALUE")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args(argv)
    try:
        path = write(a.pocket_id, parse_sets(a.set), a.force)
    except (ValueError, FileExistsError) as e:
        print(f"refused: {e}")
        return 1
    pending = render(a.pocket_id, parse_sets(a.set)).count(f"| {PENDING} |")
    print(f"wrote {path.relative_to(REPO)} ({len(FIELDS)} fields, {pending} Pending)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
