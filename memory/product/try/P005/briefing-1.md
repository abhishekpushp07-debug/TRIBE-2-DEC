# Tester briefing: P005, run 1 of 2

## Criteria
1. JRN-1401: `make verify` in /app runs every layer (harness, api-unit, mobile-unit, worker, api-integration), then gate, suite, numbers, scans and contract; it ends `verify: OK`; record its wall time with `node scripts/cpu-quota.mjs`.
2. JRN-1402: a planted concurrency test whose intervals never overlap fails (`assertOverlap` from packages/fixtures/dist/concurrency.js throws "no overlap"); `node scripts/planted.mjs` row "overlap missing" caught.
3. JRN-1403: in a throwaway git repo, a production file created before its pocket's red log makes `scripts/gate.mjs check` exit 1 and name the file; also create an untracked `apps/api/src/planted-gate.ts` in /app, confirm `make gate` fails naming it, then delete it (never commit it).
4. JRN-1404: a red log that is only an import error is rejected by `scripts/redlog.mjs record` ("rejected").
5. JRN-1405: a planted `test.skip` (or a `{ skip: true }` option) in any test file makes `make suite` fail; remove it afterwards.
6. JRN-1406: an unlabelled number, an email and a token planted into a copy of a P005+ report are flagged by `scripts/numbers-lint.mjs` and `scripts/scan-logs.mjs`.
7. JRN-1407: `node --test packages/validators/dist/latest.test.js` prints two Q-1403 lines, 200 trials each, 0 stale accepted in reducer and cache.
8. JRN-1408: `node scripts/ui-runner.mjs --url http://localhost:3001 --feature P005 --state tester-proof --expect "Nothing from your campus yet" --out /tmp/ui` exits 0 and writes `/tmp/ui/P005/screens/tester-proof.png` (an Android phone profile picture of a real Expo screen).

## Seed facts
- Repo /app; base of the phase `2e02d2a`; gate config `/app/gate.config.json`; ledger `memory/product/try/P005/evidence/redlogs/`.
- Database: local PostgreSQL 15; tests clone a template; never touch the preview database `tribe` except read-only.
- All fixtures are synthetic (`@example.invalid`, `+91 99999…`). No real provider keys exist.
- Legacy app (frozen): Mongo counts real_accounts 2, tombstones 26; only `backend/server.py` differs in legacy paths.
- CPU: cgroup quota 4 CPUs (`/sys/fs/cgroup/cpu.max` 400000 100000) although 16 are visible.

## Deviations
- D-145: P004 was not test-first; P005 builds the gate first and uses it on its own later pockets.
- The Android runner is Expo web in Chromium with an Android profile, not an emulator (arm64 pod without /dev/kvm). See V-37.
