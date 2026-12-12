# Tasks (one line per pocket; tags as in plan/crucial-test.md)
- [X] T001 [head] Tests for R1-R4 and R6 in `scripts/test/crucial.test.mjs`, red log P001-A.CRUCIAL.r1, then `scripts/crucial.mjs`
- [X] T002 [head] `plan/crucial-paths.txt` with the first list of the spec and `evidence/P001-A.CRUCIAL/list-derivation.txt`; the check passes on the real history
- [X] T003 [head] Tests for R5 in `scripts/test/gate.test.mjs`, red log P001-A.CRUCIAL.r2, then the call in `scripts/gate.mjs`
- [X] T004 [head] Test for R7 in `scripts/test/budget.test.mjs`, red log P001-A.CRUCIAL.r3, then `scripts/budget.py`
- [ ] T005 [head] Defect list `specs/P001-A.CRUCIAL/defects/crucial.json` for `scripts/crucial.mjs`, the gate call and the budget change; mutate.mjs run to 0 survivors; evidence saved
- [ ] T006 [overview] Card `specs/P001-A.CRUCIAL/CARD.md`, the row in `plan/MAP.md` and `plan/decisions-index.md`; gate green
- [ ] T007 [overview] Review (Rule 70, crucial; D-213: one reviewer per lens on the build, then one new reviewer per lens on the fixed code as the fix check, a third only on a new blocker or major), fixes test-first, merge into tribe; the reviews summed up in `evidence/P001-A.CRUCIAL/review.md`
