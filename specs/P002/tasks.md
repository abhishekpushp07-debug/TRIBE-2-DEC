# P002 · A.E readiness

- [x] T001 [head] Test R1–R3 in `scripts/test/p002-health.test.mjs` and record the red run.
- [x] T002 [head] Fix `apps/api/src/health.controller.ts` with the existing response contract.
- [x] T003 [head] Exercise `specs/P002/defects/health.json` and regenerate `scripts/test/test-names.json`.
- [ ] T004 [overview] Update `specs/P001-A.SUITE/CARD.md`, verify the unit and save results in `evidence/P002-A.E/`. Review before integration.
- [x] T005 [head] Record R4–R6 red in `apps/api/test/api.test.ts`.
- [x] T006 [head] Configure trust in `packages/policy/src/config.ts` and `apps/api/src/main.ts`. Refuse test identities in `apps/api/src/http.ts`.
- [x] T007 [head] Record the R7–R9 failures in `apps/api/test/api.test.ts` and configure the isolated pool in `scripts/test/p002-health.test.mjs`.
- [x] T008 [head] Enforce the API database guard in `apps/api/src/db.ts` and pass the CA from `packages/policy/src/config.ts` through `apps/api/src/main.ts`.
- [x] T009 [head] Check the binding and transport rules with `specs/P002/defects/database.json` and rerun `specs/P002/defects/health.json`.
- [x] T010 [head] Record migration failures in `db/test/binding.test.mjs` with `db/test/postgres-probe.ts`.
- [x] T011 [head] Share `apps/api/src/postgres/api.ts` and `apps/api/src/postgres/package.json` across `apps/api/src/db.ts` and `db/migrate.mjs`.
- [x] T012 [head] Exercise `specs/P002/defects/database.json` and `specs/P002/defects/migration.json` and verify migration on disposable PostgreSQL.
- [x] T013 [head] Cover R13–R15 in `db/test/preview.test.mjs` before adding any deployment configuration.
- [x] T014 [head] Wire `.do/app.yaml`, `apps/web/public/index.html`, `apps/api/package.json` and `package-lock.json` for the offline preview check.
- [x] T015 [head] Build only the preview API and exercise `specs/P002/defects/preview.json`.
- [x] T016 [head] Check Kotlin generation and drift in `packages/contracts/test/kotlin.test.mjs` and replies in `packages/contracts/test/HealthClientTest.kt`.
- [x] T017 [head] Generate `packages/contracts/src/kotlin/HealthClient.kt` via `scripts/contracts/kotlin.ts` and `packages/contracts/scripts/gen.mjs`.
- [x] T018 [head] Integrate the drift guard in `packages/contracts/scripts/check.mjs` and store the local evidence under `evidence/P002-A.I/`.
