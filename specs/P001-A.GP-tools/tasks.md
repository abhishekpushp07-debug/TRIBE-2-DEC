# Tasks (one line per task; [head] = Opus 5.5, [hands] = Sonnet 5.5)
- [X] T001 [head] GP6 tests for R17 in scripts/test/mutate.test.mjs, red log, then scripts/mutate.mjs; R18 choice returned
- [X] T002 [hands] GP2 tests for R1-R3 in scripts/test/budget.test.mjs, red log, then scripts/cost-report.py
- [X] T003 [hands] GP2 tests for R4-R8 in scripts/test/budget.test.mjs, red log, then scripts/budget.py and the plan/cost-ledger.csv header
- [X] T004 [hands] GP3 tests for R9-R10 in scripts/test/pack.test.mjs, red log, then scripts/pack.mjs
- [X] T005 [hands] GP4 tests for R11-R15 in scripts/test/summaries.test.mjs, red log, then scripts/summaries.mjs
- [X] T006 [head] GP5 tests for R16 in scripts/test/gate.test.mjs, red log, then scripts/gate.mjs
- [X] T007 [hands] defect lists for GP2, GP3 and GP4 in specs/P001-A.GP-tools/defects/*.json; mutate.mjs run on each, evidence saved

## Follow-ups F1 to F7 (rulings N1 to N7, spec R67 to R73)
- [X] T008 [head] Write the R67 tests (shallow clone: stale, redlog record, gate) in `scripts/test/summaries.test.mjs` and `scripts/test/gate.test.mjs` (no list runs `scripts/test/tools.test.mjs`, so the redlog test sits with the other "redlog:" tests); red log P001-A.GP.r64 (`evidence/redlogs/P001-A.GP.r64.json`) covers `scripts/summaries.mjs`, `scripts/redlog.mjs`.
- [X] T009 [head] Write the R68 tests (a path outside the root; git's fatal line) in `scripts/test/summaries.test.mjs` and `scripts/test/gate.test.mjs`; red log P001-A.GP.r65 (`evidence/redlogs/P001-A.GP.r65.json`) covers `scripts/summaries.mjs`, `scripts/hardened-git.mjs`. The setting's test in the pack tool's tests is T016.
- [X] T010 [head] Write the R69 test (core.fileMode false) and the R70 test (a name not UTF-8) in `scripts/test/gate.test.mjs`; red logs P001-A.GP.r66 and .r67 (`evidence/redlogs/P001-A.GP.r66.json`, `evidence/redlogs/P001-A.GP.r67.json`) cover `scripts/gate.mjs`.
- [X] T011 [head] Write the R71 test (a covered link) in `scripts/test/gate.test.mjs`, beside the other "redlog:" tests; red log P001-A.GP.r68 (`evidence/redlogs/P001-A.GP.r68.json`) covers `scripts/redlog.mjs`, `scripts/hardened-git.mjs` (the shared reader).
- [X] T012 [head] Fix `scripts/hardened-git.mjs`, `scripts/gate.mjs`, `scripts/summaries.mjs` and `scripts/redlog.mjs` (R67 to R71); every test above green.
- [X] T013 [head] R73: the five killing tests (p1, p2, p3, p5, p7) in `scripts/test/gate.test.mjs` and `scripts/test/mutate.test.mjs`, each seen to fail with its plant; R72's table text, row 17, and the shallow file in rows 3, 8 and 12, in `specs/P001-A.GP-tools/spec.md`.
- [X] T014 [head] Add the removal of each new check and the five plants to the defect lists (`specs/P001-A.GP-tools/defects/gate.json`, `specs/P001-A.GP-tools/defects/summaries.json`, `specs/P001-A.GP-tools/defects/pack.json`); rerun every touched list at the final code: 0 survivors; save the evidence (`evidence/P001-A.GP.mut-gate/mutations.json`, `evidence/P001-A.GP.mut-summaries/mutations.json`, `evidence/P001-A.GP.mut-pack/mutations.json`).
- [x] T015 [overview] `node --test scripts/test/` shows no new failure against the base list; `node scripts/gate.mjs check` green; `node scripts/summaries.mjs check` and `stale` exit 0; card's Open line updated.
- [X] T016 [head-band] The R68 setting's test in `scripts/test/pack.test.mjs`, written with T009 and split from its line on 12 Dec 2026, so that each task line names only listed paths or only ordinary ones (D-208; the pack tool is ordinary).
