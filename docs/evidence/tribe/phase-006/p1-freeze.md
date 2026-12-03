# Tribe 6 P1 · Freeze and release check (CS-199, REQ-4/REQ-5) [observed 2026-12-03 UTC]

- **Tool:** `python -m modules.platform_release.freeze start|check|rule` (`backend/modules/platform_release/freeze.py`).
- **`start`:** writes `<out-root>/<ID>/freeze.md`.
  - Contents: owned files and globs, dependencies, shared contracts touched, acceptance checks, the baseline commit, and a machine-readable `json freeze` block.
  - A pocket is frozen only once.
- **`check`:** looks at `git diff --name-only <baseline>..HEAD`. Every changed file must match an owned glob, be named in a recorded ruling, or be the freeze file itself.
  - Otherwise the check exits 1 and names the file.
  - Exit 2 means refused input.
- **`rule`:** records a ruling (`--by`, `--reason`, UTC time) in the freeze file. This is the only way past a failure.

## Path note (REQ-4 and REQ-18)
- **Default path:** REQ-4's default `docs/evidence/tribe/pockets/<ID>/` is the tool's default from Tribe 7 on.
- **This phase:** it uses `--out-root docs/evidence/tribe/phase-006/pockets`, because REQ-18 does not list `docs/evidence/tribe/pockets/`.

## Tribe 6 is frozen under its own tool
- **Freeze file:** `pockets/T6/freeze.md`, with baseline `9c18c71` (the Tribe 5 final commit) and exactly the REQ-18 paths as owned globs.
- **Timing:** the freeze was written after P0's commit, so P0 is checked against it after the fact.
- **Result:** `check T6` at `d4c80db` passed: 13 changed files, 0 unlisted.

## JRN-2 in a scratch clone (main history untouched)
- **Setup:** froze `T6-DUMMY` with owns `backend/modules/platform_release/dummy_pocket.py`.
- **In scope:** a commit inside the freeze list → `check` exits **0**.
- **Outside the list:** a commit that changes `backend/server.py` → exit **1** and `release check FAILED: changed outside the freeze list: backend/server.py`.
- **Ruling:** after `rule --file backend/server.py --by root --reason "demo ruling"` → exit **0**, with `ruled: [backend/server.py]`.
- **Unit tests:** `backend/modules/platform_release/tests/test_freeze.py` (4 tests, in a temporary git repo).
