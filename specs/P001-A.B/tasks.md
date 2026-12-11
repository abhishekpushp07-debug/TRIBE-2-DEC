# P001-A.B · Tasks

- [x] T001 [US1] Spec (`spec.md`) and plan (`plan.md`).
- [x] T002 [US1] Write `scripts/test/p001-verify-steps.test.mjs` (R4) and record it red with `scripts/redlog.mjs record P001-A.B --covers scripts/verify-steps.mjs` before the script exists.
- [x] T003 [US1] Write `scripts/test/p001-repo-map.test.mjs` (R1 to R3) and run it red before the map exists (`evidence/P001-A.B/red-map.log`).
- [x] T004 [US1] Write `scripts/verify-steps.mjs`, the smallest code that turns T002 green.
- [x] T005 [US1] Write `plan/repo-map.md` from the first-build audit, checking every row against the files; T003 green.
- [x] T006 [US1] Baseline (R5): one run in a clean worktree of dc64176, Node 24, `testdb` skipped with its reason (`evidence/P001-A.B/baseline/`). It found three failures in this project's own test files (lint, suite, secrets scan); their fixes go with the reviews of P001-A.PROG and P001-A.A.
- [x] T007 [US1] Simplify pass (D15, D16): `evidence/P001-A.B/simplify.txt`.
- [x] T008 [US1] Planted defects against the script and the map tests: `evidence/P001-A.B/mutations.txt`. The first run caught 42 of 43: nested-test diagnostics had no fixture; one was added (R4, second test), and the final run catches 43 of 43.
- [x] T009 [US1] Converge: `tests.txt` (spec reporter), the harness layer before and after, the gate, the report section, commit.
- [ ] T010 [US1] Independent review, then `mark P001-A.B done`.

## Version 3 (re-aimed 11 Dec 2026, cut on 12 Dec by the head's rulings B1 to B4: `specs/P001-A.B/reaim-v3.md`)

Version 1's lines above stay as they were. T010 is answered by T015 to T017 and T021; T021 ticks it and adds the tag `[overview]` (ruling B4). Each line below carries one tag (D-208, `plan/crucial-test.md`). Its paths agree with `plan/crucial-paths.txt` once CRUCIAL's T003 lists `scripts/test/test-names.json` (ruling B2) and the head lists this pocket's new test, defect list and mutation evidence at the merge.

- [x] T011 [head] Re-aim note and version 3 of the spec, plan and tasks: the first cut at 15dec3b, and this one to rulings B1 to B4. Files: `specs/P001-A.B/reaim-v3.md`, `specs/P001-A.B/spec.md`, `specs/P001-A.B/plan.md`, `specs/P001-A.B/tasks.md`.
- [ ] T012 [head] R8: first the two tests in the new `scripts/test/p001-make-test.test.mjs`, their names in `scripts/test/test-names.json`, and a red log in `evidence/redlogs/` recorded with `node scripts/redlog.mjs record P001-A.B --covers Makefile -- <command>`. Then the test recipe in `Makefile`, the smallest change that turns the tests green: the verify line does not change, and `.run/test-output.log` stays. Then a simplify pass, whose numbers are kept for the report line, and the defect list `specs/P001-A.B/defects/make.json`.
- [ ] T013 [head] R11: delete `scripts/verify-steps.mjs` and `scripts/test/p001-verify-steps.test.mjs`, and remove their four names from `scripts/test/test-names.json`. Delete `evidence/P001-A.B/tests.txt`, `evidence/P001-A.B/mutations.py`, `evidence/P001-A.B/mutations.txt`, `evidence/P001-A.B/simplify.txt` and `evidence/P001-A.B/red-map.log`. `evidence/P001-A.B/baseline/` stays as history. Then `git grep -l verify-steps -- Makefile package.json gate.config.json scripts` must print nothing.
- [ ] T014 [head] At the final code, nothing else broke: the output of `node scripts/suite.mjs` goes in `evidence/P001-A.B/suite.txt` (exit 0, only the known-red items). The diff of `scripts/test/test-names.json` from the base must be exactly four names out and two in. Then `node scripts/mutate.mjs specs/P001-A.B/defects/make.json` runs once, into `evidence/P001-A.B.mut-make/`, and every defect must be caught.
- [ ] T015 [overview] Review (Rule 70 as D-213 amends it): two Opus reviewers, one per pair of lenses (correctness, with a spec and fact check; evasion in normal work, with break it and reproduce), each given the defect list. The findings are typed and graded (Rule 72) in `evidence/P001-A.B/review.md`, and the head rules on them.
- [ ] T016 [head] Fix pass: answer each blocker and major once, in `evidence/P001-A.B/review.md`, test first with a red log in `evidence/redlogs/`. If `Makefile` changed, run the defect list once more. Minors go to a follow-up pocket.
- [ ] T017 [overview] Fix check: one new Opus reviewer on the fix diff and the code it touches, typed in `evidence/P001-A.B/review.md`. A third reader runs only for a new blocker or major (D-213).
- [ ] T018 [overview] Proposals, in the scratch folder and not committed: D-219 and the Lightness entry are already written. Add the one report line for P001-A.B (D-177), with T012's numbers, and the HANDOFF lines.
- [ ] T019 [hands] Paste T018's exact text: B's section in `reports/P001-A.md` becomes its one line (D-177), and the lines go into `HANDOFF.md`. Nothing else changes. This is a Sonnet 5.5 trial job of the kind "document edit from exact text" (Rule 33).
- [ ] T020 [overview] Fold and merge: D-219 and the Lightness entry go into `plan/02-decision-register.md`. Then `node scripts/gate.mjs check`, `node scripts/summaries.mjs stale` and `node scripts/summaries.mjs check` must pass. Then merge into tribe with `--no-ff`, and check again after the commit.
- [ ] T021 [overview] After the merge, from the main checkout: run the `record` command of `specs/P001-A.B/spec.md`, which writes `evidence/P001-A.B/tests/results.xml` and `evidence/P001-A.B/tests/run.txt`, and commit. Then run `python3 scripts/progress.py mark P001-A.B done`, which updates `plan/progress.csv`, and tick T010 with `[overview]` added.
