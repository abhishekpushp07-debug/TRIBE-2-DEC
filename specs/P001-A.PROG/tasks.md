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
- [x] T015 [US1] Independent review of version 2: failed (58 findings); version 3 was replaced by version 4 (D-166).

Version 4 (D-165, D-166, D-167, narrowed by D-191; the simplicity audit). The paused build's T016 to T024 are replaced by these:
- [x] T025 [US1] Spec version 4 (R1 to R12, 19 tests by exact name), this plan and these tasks: `specs/P001-A.PROG/spec.md`, `plan.md`, `tasks.md`.
- [x] T026 [US1] Rewrite `scripts/test/p001-progress.test.mjs` (19 tests); record red log `P001-A.PROG.r7` (R1) against version 2: `evidence/redlogs/P001-A.PROG.r7.json`, `.log`. The paused red log r6 is not kept: its tests changed.
- [x] T027 [US1] `scripts/progress.py` (version 2) reads and writes four columns, finds the spec at `specs/<id>/spec.md` and creates `evidence/<id>/tests/` before a run; move `plan/progress.csv` to four columns in the same commit; save the check in `evidence/P001-A.PROG/ledger-migration.txt`.
- [x] T028 [US1] Record red log `P001-A.PROG.r8` (all 19 tests) against T027: `evidence/redlogs/P001-A.PROG.r8.json`, `.log`.
- [x] T034 [US1] Correct the five tests that version 4's first run showed too weak: R2's five-field row had four fields; R4 a run pocket whose linked output is gone at HEAD; R7 a `todo` marker, and a backticked list item outside `## Tests` in every fixture spec; R8 another status keeps the commit; R9 the XML is scanned without the spec reporter too, and a scanner that cannot start. Record red log `P001-A.PROG.r9` against T027 before version 4 lands.
- [x] T029 [US1] Write version 4 of `scripts/progress.py` from the sketch; green.
- [x] T030 [US1] Simplify pass: code lines and per-function complexity before and after; `mypy --strict`, ruff `ANN` and `C901`, `tsc --strict`, ESLint: `evidence/P001-A.PROG/lint.txt`.
- [x] T035 [US1] A fast screen (each planted defect against its own requirement's tests only) and six more defects found seven survivors: the 3 re-checked are not chosen at random, a list item's second name, a scanner that starts and fails, a doc pocket proven by its evidence folder, a code pocket's commit that changed only its evidence folder, a proof commit that came in through a merge, and counts without thousands separators. R3, R4, R5, R7, R9 and R10 gained their cases; red log `P001-A.PROG.r11` against version 4 with the seven planted; `mutations.py` lists 87 defects.
- [x] T036 [US1] The full run showed R5's merge case surviving the defect without `--full-history`: both sides made the same commit (same tree, parent, author, time and message), so nothing was merged. Main's commit now also changes another file, and the test asserts that a merge was made; red log `P001-A.PROG.r12` against version 4 with that defect planted.
- [x] T037 [US1] The full run showed R12 catching a ledger read before the lock only by chance, when six parallel marks raced. R12 now changes the ledger while a mark waits for the lock, before the parallel marks, and asserts the change is kept; red log `P001-A.PROG.r13` against version 4 with that defect planted. A first recording, not kept, had the parallel marks first: their race caught the defect before the new check ran.
- [x] T031 [US1] Planted defects, at least one per requirement plus the review's survivors: `evidence/P001-A.PROG/mutations.py`, `mutations.txt` (87 of 87 caught at f9d6da7).
- [x] T032 [US1] Harness before and after: `evidence/P001-A.PROG/suite-before-harness.log` (78acc99: 85 tests, 7 failures), `suite-after-harness.log` (efe2c89: 92 tests, the same 7 failures; this file's 12 tests became 19, all passing); delete version 2's `red.log` and `simplify.txt` (D-170, D-177).
- [ ] T033 [US1] After the merge, from the main checkout (full history, D-166): `record P001-A.PROG`, delete `tests.txt`, commit, independent review (D-172), then `mark P001-A.PROG done`.
