# P001-A.S4 · Current tasks

The old task numbers in d4ed0ff belong to the December 8 draft. This list
supersedes its retired runner and keeps the move separate from the comparator.

- [x] T001 [overview] Restate R5 in `specs/P001-A.S4-legacy-move/spec.md` and `specs/P001-A.S4-legacy-move/plan.md`.
- [x] T002 [head] Pin the comparison with `scripts/test/s4/compare-layers.test.mjs` and `scripts/test/s4/known-red.json`.
- [x] T003 [head] Compare the five reports in `scripts/p001/compare-layers.ts`.
- [x] T004 [head] Record the targeted inventory in `scripts/test/s4/test-names.json` and results in `evidence/P001-A.S4/`.
- [x] T005 [overview] Plan the full capture, move and review in `specs/P001-A.S4-legacy-move/plan.md` before moving the first folder.
- [x] T005a [head] Specify capture with `scripts/test/s4/capture-layer.test.mjs` and `scripts/test/s4/test-names.json`.
- [x] T005b [head] Capture `scripts/p001/capture-layer.ts` receipts and check them with `scripts/p001/compare-layers.ts`.
- [x] T005c [head] Save the targeted report in `evidence/P001-A.S4/capture.log`.
- [x] T005d [head] Test the selected files and missing or changed inputs in `scripts/test/s4/revisions.test.mjs`.
- [x] T005e [head] Read the tracked tests and bind their runtime bytes in `scripts/p001/layer-inputs.ts`.
- [x] T005f [head] Bind an automatic capture in `scripts/p001/capture-layer.ts` and verify both revisions in `scripts/p001/compare-layers.ts`.
- [x] T005g [head] Add fixture names to `scripts/test/s4/test-names.json` and results to `evidence/P001-A.S4/revisions.log`.
- [x] T005h [head] Specify the archived tree in `scripts/test/s4/archive.test.mjs` before moving any files.
- [x] T005i [head] Check the move from Git objects in `scripts/p001/archive.ts` using `scripts/p001/layer-inputs.ts`.
- [x] T005j [head] Record `scripts/test/s4/test-names.json` and `evidence/P001-A.S4/archive.log` from the focused fixture run.

T006–T008 can proceed without touching the legacy tree. Expand the file and
red-log lists for each later task before work. T010–T011 share one move commit.

- [x] T006 [head] Test both mobile commands in `scripts/test/s4/revisions.test.mjs` and record `evidence/redlogs/P001-A.S4.inputs.r2.log` and `evidence/redlogs/P001-A.S4.inputs.r2.json`.
- [x] T006a [head] Select the mobile command by tracked layout in `scripts/p001/layer-inputs.ts` and update `scripts/test/s4/test-names.json` and `evidence/P001-A.S4/mobile-inputs.log`.
- [x] T007 [head] Pin R2 and R3 active paths and scanner coverage with `scripts/test/s4/plumbing.test.mjs` and fixtures under `scripts/test/s4/`.
- [x] T007a [head] Register `scripts/p001/plumbing.ts` and `evidence/redlogs/P001-A.S4.plumbing.r1.json` and its log in `plan/crucial-paths.txt` and `specs/P001-A.CRUCIAL/CARD.md`.
- [x] T007b [head] Check the seven T011 inputs in `scripts/p001/plumbing.ts`, update `scripts/test/s4/test-names.json` and save `evidence/P001-A.S4/plumbing.log`.
- [ ] T008 [overview] Map the surviving tag test, cards, mutation lists and removal causes in `specs/P001-A.S4-legacy-move/plan.md` against the integrated parent candidate.
- [ ] T009 [head] Capture the clean parent with `scripts/p001/capture-layer.ts` and reserve the checked result for `evidence/P001-A.S4/before.log`.
- [ ] T010 [head] Apply R1, R4 and R7 to `backend/`, `frontend/`, `mobile/`, `test_reports/`, `.gitconfig` and the exact script list in `scripts/p001/archive.ts`.
- [ ] T011 [head] Update `Makefile`, `package.json`, `gate.config.json`, `.gitignore`, `scripts/lint/skip.txt`, `scripts/secret-scan.sh`, `scripts/summaries.mjs` and the inventories and bindings from T008.
- [ ] T012 [head] Capture the child and verify both revisions with `scripts/p001/archive.ts` and `scripts/p001/compare-layers.ts`. Save scanned results in `evidence/P001-A.S4/`.
- [ ] T013 [overview] Reconcile each name and inherited failure in `evidence/P001-A.S4/compare.md` and record independent review and closure in `evidence/P001-A.S4/review.md`.
