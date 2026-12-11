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

## Version 3 (re-aimed 11 Dec 2026: `specs/P001-A.B/reaim-v3.md`)

Version 1's lines above stay as they were. T010 is answered by T019 to T021 and T025, and T025 ticks it, adding the tag `[overview]` at that time. Each line below carries one tag (D-208, `plan/crucial-test.md`). Its paths agree with `plan/crucial-paths.txt` once the head adds the entries that `specs/P001-A.B/reaim-v3.md` lists for it.

- [x] T011 [head] Re-aim note and version 3 of the spec, plan and tasks: `specs/P001-A.B/reaim-v3.md`, `specs/P001-A.B/spec.md`, `specs/P001-A.B/plan.md`, `specs/P001-A.B/tasks.md`.
- [ ] T012 [head] R10, `names`: first its three tests in `scripts/test/p001-progress.test.mjs`, their names in `scripts/test/test-names.json`, and a red log in `evidence/redlogs/` recorded with `node scripts/redlog.mjs record P001-A.B --covers scripts/progress.py -- <command>`. Then the subcommand and the reader it shares with judge in `scripts/progress.py`: the smallest code that turns the tests green. Defect list: `specs/P001-A.B/defects/names.json`.
- [ ] T013 [head] R7, the harness: first the `--junit` test in `scripts/test/suite.test.mjs`, its name in `scripts/test/test-names.json`, and a red log in `evidence/redlogs/` that covers `scripts/suite.mjs`. Then the option in `scripts/suite.mjs`. Defect list: `specs/P001-A.B/defects/junit.json`.
- [ ] T014 [head] R7 to R9: first the new `scripts/test/p001-suite-xml.test.mjs` (four tests), its names in `scripts/test/test-names.json`, and a red log in `evidence/redlogs/` that covers `Makefile` and `package.json`. Then the five layer scripts in `package.json` and the test recipe in `Makefile`; the verify line does not change, and `.run/test-output.log` stays. Defect list: `specs/P001-A.B/defects/make.json`.
- [ ] T015 [head] R11: delete `scripts/verify-steps.mjs` and `scripts/test/p001-verify-steps.test.mjs`, and remove their four names from `scripts/test/test-names.json`. Delete version 1's outputs: `evidence/P001-A.B/baseline/`, `evidence/P001-A.B/install-reason.log`, `evidence/P001-A.B/mutations.py`, `evidence/P001-A.B/mutations.txt`, `evidence/P001-A.B/red-map.log`, `evidence/P001-A.B/simplify.txt`, `evidence/P001-A.B/suite-after-harness.log` and `evidence/P001-A.B/tests.txt`. Then `git grep -l verify-steps -- Makefile package.json gate.config.json scripts` must print nothing.
- [ ] T016 [head] Simplify and lint pass after green on `scripts/progress.py`, `scripts/suite.mjs`, `Makefile` and `package.json`: code lines and decision points before and after, kept for the report line (D-177; no simplify file).
- [ ] T017 [head] Planted defects, run once at the final code: `node scripts/mutate.mjs specs/P001-A.B/defects/names.json`, then the same for `specs/P001-A.B/defects/junit.json` and `specs/P001-A.B/defects/make.json`. The outputs go in `evidence/P001-A.B.mut-names/`, `evidence/P001-A.B.mut-junit/` and `evidence/P001-A.B.mut-make/`. Every defect must be caught. If one is not, a test is added (red first) and that list runs again.
- [ ] T018 [head] R12: the base run and the final run, as `specs/P001-A.B/plan.md` describes, into `evidence/suite/<base>/` (with `evidence/suite/<base>/how.txt`) and `evidence/suite/<final>/`. The comm output goes in `evidence/P001-A.B/comm.txt`: the four verify-steps names, with any other line explained. Fill the Baseline section of `specs/P001-A.B/spec.md`: every failure at the final commit, with its owning pocket from the ledger.
- [ ] T019 [overview] Review (Rule 70 as D-213 amends it): two Opus reviewers, one per pair of lenses (correctness, with a spec and fact check; evasion in normal work, with break it and reproduce), each given the three defect lists. The findings are typed and graded (Rule 72) in `evidence/P001-A.B/review.md`, and the head rules on them.
- [ ] T020 [head] Fix pass: answer each blocker and major once, in `evidence/P001-A.B/review.md`, test first with a red log in `evidence/redlogs/`. Then run once more the defect list of each changed file. Minors go to a follow-up pocket.
- [ ] T021 [overview] Fix check: one new Opus reviewer on the fix diff and the code it touches, typed in `evidence/P001-A.B/review.md`. A third reader runs on a lens only for a new blocker or major (D-213); D-211's known limits apply.
- [ ] T022 [overview] Proposals, written by the head in the scratch folder and not committed:
  - one register entry that holds the Lightness list of `plan/repo-map.md`, each proving pocket checked against `plan/progress.csv`;
  - status lines for D-168, D-178 and D-191, with D-191's amendment if the head cuts the full-suite clause;
  - the one report line for P001-A.B (D-177), with T016's numbers;
  - the HANDOFF lines.
- [ ] T023 [hands] Paste T022's exact text: B's section in `reports/P001-A.md` becomes its one line (D-177), and the lines go into `HANDOFF.md`. Nothing else changes. This is a Sonnet 5.5 trial job of the kind "document edit from exact text" (Rule 33).
- [ ] T024 [overview] Fold and merge: T022's register text goes into `plan/02-decision-register.md`. Then `node scripts/gate.mjs check`, `node scripts/summaries.mjs stale` and `node scripts/summaries.mjs check` must pass. Then merge into tribe with `--no-ff`, and check again after the commit.
- [ ] T025 [overview] After the merge, from the main checkout: run the `record` command of `specs/P001-A.B/spec.md`, which writes `evidence/P001-A.B/tests/results.xml` and `evidence/P001-A.B/tests/run.txt`, and commit. Then run `python3 scripts/progress.py mark P001-A.B done`, which updates `plan/progress.csv`, and tick T010.
