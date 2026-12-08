# P001-A.PROG · Tasks

Version 1 (commit 639c36d; this file was written in version 2):
- [x] T001 [US1] Write `scripts/test/p001-progress.test.mjs` (R1–R10) and run it red: 11 of 11 fail, the script is missing (`evidence/P001-A.PROG/red.log`).
- [x] T002 [US1] Write `scripts/progress.py` and run the tests green; seed `plan/progress.csv` (3,730 pockets).
- [x] T003 [US1] First `update`: the entry at the top of `PROGRESS.md` (commit b8964d3).

Version 2 (Node 22 prints TAP when its output is not a terminal; found while recording P001-A.A's evidence):
- [x] T010 [US1] Add the TAP cases to R5 and R6; run red under Node 22 with `scripts/redlog.mjs record P001-A.PROG.r2`; read TAP's summary and `ok <n> - <name>` lines; green.
- [x] T011 [US1] Simplify pass (D15, D16): `evidence/P001-A.PROG/simplify.txt`.
- [x] T012 [US1] Planted defects against the simplified script. Planning them showed untested checks: a warning in TAP is missed (red log `P001-A.PROG.r3`, then fixed), and no test covered a warning in the spec reporter, a run with no pass, a missing command line, a `Picked up` line, an uncommitted run, a spec that names no test or a missing spec. Tests added. The first run of 29 planted defects left one survivor (a spec-reporter line that only contains the name); R6 gained that case, and the final run catches 29 of 29 (`mutations.txt`).
- [x] T013 [US1] Spec version 2 (R5, R6 and the test list), this plan and these tasks.
- [x] T014 [US1] Record `tests.txt` (spec reporter, 12 of 12); harness after: 76 tests, 70 pass, the same 6 failures as at HEAD; commit.
- [ ] T015 [US1] Independent review, then `mark P001-A.PROG done`.
