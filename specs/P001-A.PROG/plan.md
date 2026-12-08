# P001-A.PROG · Plan (version 2)

No tables, no endpoints, no screens. One script with a CSV ledger, its tests, its evidence. Version 1 (commit 639c36d) had no plan file; this plan covers both versions.

## Files

| File | Change |
|---|---|
| `scripts/progress.py` | Version 1: `seed`, `add`, `status`, `mark`, `record`, `update` and checks 1 to 4. Version 2: check 2 and check 3 read node's TAP output too, a TAP warning counts, and the simplify pass (one file, fewer and smaller functions). |
| `scripts/test/p001-progress.test.mjs` | Version 1: 11 tests, each in a throwaway git repository with two small guide phases. Version 2: TAP cases in R5 and R6 (`makeDone` takes a reporter), a third R5 test (a warning in both reporters, no pass, no command line, a `Picked up` line, an uncommitted run), a spec that names no test (R6), a missing spec (R7). |
| `evidence/redlogs/P001-A.PROG.r2.{json,log}`, `P001-A.PROG.r3.{json,log}` | The red runs before the TAP fixes, recorded by `scripts/redlog.mjs`. |
| `evidence/P001-A.PROG/` | `tests.txt` (green, spec reporter), `mutations.py` and `mutations.txt` (planted defects), `simplify.txt` (lines and complexity before and after), suite logs before and after. Version 1's `red.log` stays. |
| `plan/progress.csv`, `PROGRESS.md` | Written only by the script. |

## Design choices (simplest that meets the spec)

- One Python file with no dependencies beyond the standard library, so it runs wherever `python3` runs.
- Files are read at HEAD with one `git cat-file --batch` per run (not one `git show` per file), so `status` stays fast with thousands of done pockets; a file that is not committed reads as missing.
- The ledger order is one sort: by phase half (`P001-A`, `P001-B`, …), then by the guide's order, with added pockets after the guide's, in the order they were added.
- `add` appends the row and runs the same validation as every other command, so a bad id, a duplicate or an unknown phase is refused by one rule.
- `record` scans its output in a temporary folder before anything is written to `evidence/`, so a refused run leaves nothing behind.
- A run's format is told by its summary line: `ℹ tests N` (node's spec reporter), `# tests N` (TAP); otherwise Gradle's `BUILD SUCCESSFUL` or pytest's `N passed`.
