# Tribe 2 · Phase summary (evidence harness, fixtures, decision ledger)

Date (UTC): 2026-12-03. Branch `main`. Boundary base: `79e1e4df3cc0fa6622574095e5088aeb69b624f5`.
Labels: **[observed]** seen in this run · **[reported]** from a document · **[inferred]** concluded.

## Commits
| Pocket | Commit | Label |
|---|---|---|
| P0 · OpenAPI at `/api/openapi.json` | `3fcda8252f15b11488b493c1d60e790c4c5a8eaf` | [observed] |
| P1 · Harness runner | `cc773a997533330987dc0425c9c353216755153b` | [observed] |
| P2 · Fixture generator | `1ab2062fb6c2d5614b577e7f35d6422f9edacf40` | [observed] |
| P3 · Hygiene scan and ledger writer | `9675d856345207c9a8e195ced303e0eed7e15a34` | [observed] |
| P4 · Decision ledger | `ced1cc82f742cadf46607ac9c394de43efa139c5` | [observed] |
| P1 repair (tester finding 1: clearer write-detection message) | `c8650b28e0aa575f06098694e75f5ff5c01b6250` | [observed] |
| P3 repair (tester finding 2: US phones, spaced 12-digit IDs, bearer tokens; 15 plants) | `5ad1baf9d7ed75163c4635fb1a0b0be88a01d8ab` | [observed] |
| Phase evidence (this file, final runs, ledger updates) | the commit that adds this file | [observed] |

No platform auto-commit was mixed into these commits. Every commit was made with an explicit path list [observed].

## Commands
- Harness: `cd /app/backend && python tests/harness/run.py --profile read-only` (or `--profile synthetic-write`; add `--self-test-break-control` for JRN-5)
- Fixtures: `python -m modules.platform_evidence.fixtures --seed 42 [--out FILE]`
- Hygiene: `python -m modules.platform_evidence.hygiene [--self-test] [PATH...]`
- Ledger row: `python -m modules.platform_evidence.ledger <ID> [--set "Field=value"]... [--force]`
- Unit and self-tests: `pytest` from `backend/` (22 passed) [observed]

## Ten consecutive read-only runs on the final code commit `5ad1baf` (Q-2, Q-5) [observed]
| # | Run file | Exit | Control | Self-test | Writes confined | Hygiene | Run ms | Wall ms |
|---|---|---|---|---|---|---|---|---|
| 1 | `run_20261203t074228z_7987da.json` | 0 | test failure | passed | passed | clean | 546.8 | 1370 |
| 2 | `run_20261203t074229z_c58d36.json` | 0 | test failure | passed | passed | clean | 519.8 | 1349 |
| 3 | `run_20261203t074230z_888782.json` | 0 | test failure | passed | passed | clean | 511.4 | 1354 |
| 4 | `run_20261203t074232z_6da536.json` | 0 | test failure | passed | passed | clean | 514.0 | 1359 |
| 5 | `run_20261203t074233z_c45c6d.json` | 0 | test failure | passed | passed | clean | 520.4 | 1345 |
| 6 | `run_20261203t074235z_1f1ae3.json` | 0 | test failure | passed | passed | clean | 501.5 | 1345 |
| 7 | `run_20261203t074236z_cb9f85.json` | 0 | test failure | passed | passed | clean | 524.4 | 1353 |
| 8 | `run_20261203t074237z_8aab46.json` | 0 | test failure | passed | passed | clean | 512.0 | 1348 |
| 9 | `run_20261203t074239z_c951d5.json` | 0 | test failure | passed | passed | clean | 534.3 | 1367 |
| 10 | `run_20261203t074240z_9d8f86.json` | 0 | test failure | passed | passed | clean | 500.1 | 1330 |

- The control was detected in **10/10** runs.
- Median duration is **516.9 ms** measured inside the run, and **1351 ms** wall clock including Python start-up. The ceiling is 60 s and the plan is 15 s.
- Every run reports: passed 14, test failure 1 (the control), expected denial 2, missing access 3 (the write-only checks), unknown behaviour 0.

An earlier set of 10 runs on the P4 commit `ced1cc8` gave the same result: 10/10 detected, median 507.3 ms inside the run.

## Other journeys [observed]
| Journey | Proof | Result |
|---|---|---|
| JRN-1 OpenAPI public | check `api.openapi_public` in every run | 200 JSON, paths `/api/` and `/api/status` |
| JRN-2 baseline parity | `api.baseline_route_table_preserved`, `api.baseline_schema_unchanged`, `api.root_parity`, `api.status_list_parity`, `synthetic.status_post_parity` | 11 baseline route/method pairs kept; only `/api/openapi.json` and `/api/docs` added; schema identical; bodies identical; POST shape identical; 422 on an invalid body on both |
| JRN-4 synthetic-write | `run_20261203t074241z_267d11.json` | exit 0; `tribe_harness_*` database created, then dropped; none left afterwards |
| JRN-5 broken control | `run_20261203t074243z_94c6e5.json` | exit 2, "harness self-test failed: control not detected" |
| JRN-6 fixtures | CLI, 5 runs with seed 42, 1 with seed 7 | seed 42 sha256 `f1cde815aaef7c23d10160307318f00a105270f94ae56256328bded5d01e6eb2` (5/5 identical); seed 7 sha256 `6f5646200c5fb4e2b15c6b49d764dcbedd4472f4f40d811083730f463b13668b` |
| JRN-7 content neutral | `fixtures.content_neutral`, plus a scan of seeds 0–1999 | 0 hygiene hits, 0 invalid fixtures |
| JRN-8 hygiene | `--self-test` → 15/15, 0 values echoed; harness with a scratch fake token → `run_20261203t073511z_e2e9f1.json` exit 3, names `docs/evidence/tribe/scratch-jrn8.md:2 long_token` (scratch file then removed) | passed |
| JRN-9 ledger | `docs/evidence/tribe/pockets/CS-001/ledger.md` | 18 fields, 17 Pending |
| JRN-10 decisions | `docs/decisions/README.md`, `0001`, `0002` | present |
| JRN-11 boundary | `git diff --name-only 79e1e4d HEAD` | every path inside the REQ-26 boundary |

The independent tester (`/app/test_reports/iteration_1.json`) passed all 11 journeys and reported 3 minor findings. Findings 1 and 2 were fixed by the repair commits above. Finding 3 (uncommitted run files) is closed by the phase evidence commit [observed].

## Deviations and notes
- **P0 is additive routes, not a moved `openapi_url`.** Moving it would have removed the existing local routes `/openapi.json`, `/docs` and `/redoc`, breaking REQ-2. See decision `0002` [observed].
- **Read-only proof limits.** It counts insert/update/remove operations from **all** clients via MongoDB `top`. A read-only run therefore fails honestly, never passes falsely, if anything else writes during the run; the tester reproduced this with 9 public POSTs. Index builds are not counted [observed].
- **Two repair commits and one evidence commit** come in addition to the five pocket commits [observed].
- **The independent tester wrote and then deleted 10 synthetic `status_checks` records** in the application database, through the public `POST` route (JRN-2) [reported by tester].
- **Outside the boundary:** `/app/test_reports/` (tester report) and `/app/memory/PRD.md` (allowed by owner ruling 4) are not part of these commits [observed].
