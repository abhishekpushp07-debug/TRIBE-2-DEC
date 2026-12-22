# P003 · Local database tools

- [x] T001 [head] Save failing runs of `db/test/spine.test.mjs` and `scripts/test/p003-local.test.mjs` before implementation.
- [x] T002 [head] Add `scripts/pg-local.sh` and adapt `db/rehearse.mjs` and `scripts/slow-query-report.sh`.
- [x] T003 [head] Run `specs/P003/defects/local.json` and the real database tests.
- [ ] T004 [overview] Save evidence, review and integrate with the rest of P003.
- [x] T005 [head] Verify configuration resolution in `scripts/test/p003-local.test.mjs` before changing `db/testdb.mjs`. Refresh `scripts/test/test-names.json`.
- [x] T006 [head] Record the restore failures from `db/test/restore.test.mjs` and `scripts/test/p003-local.test.mjs`.
- [x] T007 [head] Run `scripts/restore-smoke.sh` through `scripts/pg-local.sh`, enable lint for it in `scripts/lint/skip.txt`, and verify both database isolation runs.
- [x] T008 [head] Run `specs/P003/defects/local.json` and `specs/P003/defects/restore.json`. Save the local run in `evidence/P003/restore.txt`.
- [x] T009 [head] Record the composite index regression in `db/test/spine.test.mjs` and its failure in `evidence/redlogs/P003-A.N.r1.log`.
- [x] T010 [head] Check search key count in `db/lint.mjs`. Verify the PostgreSQL lint cases in `evidence/P003/indexes.txt`.
- [x] T011 [head] Exercise the A.N defect list in `specs/P003/defects/indexes.json` when a mutation slot is available.
- [x] T012 [head] Record R9 in `db/test/spine.test.mjs` and `evidence/redlogs/P003-A.M.r1.log` with its `evidence/redlogs/P003-A.M.r1.json`.
- [x] T013 [head] Check timestamp identity in `db/lint.mjs`. Save the scoped run in `evidence/P003/types.txt`.
- [x] T014 [head] Add the A.M list to `plan/crucial-paths.txt` and `specs/P001-A.CRUCIAL/CARD.md`. Exercise `specs/P003/defects/types.json` into `evidence/P003.mut-types/mutations.json` and refresh `evidence/P003.mut-indexes/mutations.json` from `specs/P003/defects/indexes.json`.
- [x] T015 [head] Record R10 in `apps/api/test/isolation.test.ts` and `evidence/redlogs/P003-A.T.r1.log` with `evidence/redlogs/P003-A.T.r1.json`.
- [x] T016 [head] Move the helper from `apps/api/src/db.ts` to `apps/api/test/explain/api.ts` with `apps/api/test/explain/package.json`. Save the focused run in `evidence/P003/explain.txt`.
- [x] T017 [head] Register the A.T cases in `plan/crucial-paths.txt` and `specs/P001-A.CRUCIAL/CARD.md`. Run `specs/P003/defects/explain.json` into `evidence/P003.mut-explain/mutations.json`.
