# `make verify`, step by step

Checkout /tmp/claude-0/s/395911118669/scratchpad/b-baseline at commit dc64176502e75e50b2a187ba83b969a6d0623381; working tree clean before the first step: yes.
Node v24.22.3. Each step is stopped after 900 s.

| # | Step | Command | Result | Exit | Seconds | Tests | Log |
|---|---|---|---|---|---|---|---|
| 01 | install | `make -s install` | failed | 2 | 5.7 |  | `01-install.log` |
| 02 | build | `make -s build` | failed | 2 | 5.4 |  | `02-build.log` |
| 03 | lint | `make -s lint` | failed | 2 | 3.0 |  | `03-lint.log` |
| 04 | gate | `make -s gate` | passed | 0 | 0.1 |  | `04-gate.log` |
| 05 | testdb | `make -s testdb` | not run: needs root: sudo, apt-get install postgresql-15 and /app paths (scripts/pg-bootstrap.sh); PostgreSQL comes in P001-A.D |  |  |  |  |
| 06 | migrations | `make -s migrations` | failed | 2 | 0.1 |  | `06-migrations.log` |
| 07 | dblint | `make -s dblint` | failed | 2 | 0.1 |  | `07-dblint.log` |
| 08 | test | `make -s test` | failed | 2 | 19.5 | 76 tests: 71 pass, 5 fail, 0 skipped, 0 todo, 0 cancelled | `08-test.log` |
| 09 | suite | `make -s suite` | failed | 2 | 0.0 |  | `09-suite.log` |
| 10 | numbers | `make -s numbers` | passed | 0 | 0.1 |  | `10-numbers.log` |
| 11 | scans | `make -s scans` | failed | 2 | 0.7 |  | `11-scans.log` |
| 12 | contract | `make -s contract` | passed | 0 | 0.3 |  | `12-contract.log` |
| 13 | test:harness | `npm run -s test:harness` | failed | 1 | 16.8 | 76 tests: 71 pass, 5 fail, 0 skipped, 0 todo, 0 cancelled | `13-test-harness.log` |
| 14 | test:api-unit | `npm run -s test:api-unit` | passed | 0 | 0.6 | 8 tests: 8 pass, 0 fail, 0 skipped, 0 todo, 0 cancelled | `14-test-api-unit.log` |
| 15 | test:mobile-unit | `npm run -s test:mobile-unit` | failed | 1 | 0.5 | 23 tests: 22 pass, 1 fail, 0 skipped, 0 todo, 0 cancelled | `15-test-mobile-unit.log` |
| 16 | test:worker | `npm run -s test:worker` | failed | 1 | 0.5 | 26 tests: 0 pass, 26 fail, 0 skipped, 0 todo, 0 cancelled | `16-test-worker.log` |
| 17 | test:api-integration | `npm run -s test:api-integration` | failed | 1 | 0.8 | 57 tests: 0 pass, 57 fail, 0 skipped, 0 todo, 0 cancelled | `17-test-api-integration.log` |
