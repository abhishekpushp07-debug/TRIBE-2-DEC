# P001-A.B · Tasks

- [x] T001 [US1] Spec (`spec.md`) and plan (`plan.md`).
- [x] T002 [US1] Write `scripts/test/p001-verify-steps.test.mjs` (R4) and record it red with `scripts/redlog.mjs record P001-A.B --covers scripts/verify-steps.mjs` before the script exists.
- [x] T003 [US1] Write `scripts/test/p001-repo-map.test.mjs` (R1 to R3) and run it red before the map exists (`evidence/P001-A.B/red-map.log`).
- [x] T004 [US1] Write `scripts/verify-steps.mjs`, the smallest code that turns T002 green.
- [x] T005 [US1] Write `plan/repo-map.md` from the first-build audit, checking every row against the files; T003 green.
- [x] T006 [US1] Baseline (R5): one run in a clean worktree of dc64176, Node 24, `testdb` skipped with its reason (`evidence/P001-A.B/baseline/`). It found three failures in this project's own test files (lint, suite, secrets scan); their fixes go with the reviews of P001-A.PROG and P001-A.A.
- [x] T007 [US1] Simplify pass (D15, D16): `evidence/P001-A.B/simplify.txt`.
- [x] T008 [US1] Planted defects against the script and the map tests: `evidence/P001-A.B/mutations.txt`. The first run caught 42 of 43: nested-test diagnostics had no fixture; one was added (R4, second test), and the final run catches 43 of 43.
- [ ] T009 [US1] Converge: `tests.txt` (spec reporter), the harness layer before and after, the gate, the report section, commit.
- [ ] T010 [US1] Independent review, then `mark P001-A.B done`.
