# P003 · Local database tools

- [x] T001 [head] Save failing runs of `db/test/spine.test.mjs` and `scripts/test/p003-local.test.mjs` before implementation.
- [x] T002 [head] Add `scripts/pg-local.sh` and adapt `db/rehearse.mjs` and `scripts/slow-query-report.sh`.
- [x] T003 [head] Run `specs/P003/defects/local.json` and the real database tests.
- [ ] T004 [overview] Save evidence, review and integrate with the rest of P003.
- [x] T005 [head] Verify configuration resolution in `scripts/test/p003-local.test.mjs` before changing `db/testdb.mjs`. Refresh `scripts/test/test-names.json`.
- [x] T006 [head] Record the restore failures from `db/test/restore.test.mjs` and `scripts/test/p003-local.test.mjs`.
- [x] T007 [head] Run `scripts/restore-smoke.sh` through `scripts/pg-local.sh`, enable lint for it in `scripts/lint/skip.txt`, and verify both database isolation runs.
- [x] T008 [head] Run `specs/P003/defects/local.json` and `specs/P003/defects/restore.json`. Save the local run in `evidence/P003/restore.txt`.
