# Results · T10-P1 · CS-151 ledger, registry, expand-only, flag gate, mixed versions

## Impact list (files, all inside REQ-24 plus the approved `platform_flags/cli.py` hook)
- New `backend/modules/platform_schema/`:
  - `spec`: declarations and the `upgrade` read-adapter core
  - `registry`: discovery and the expand-only checks
  - `static`: the REQ-5 scanner
  - `ledger`: `schema_migrations`, with fenced attempts
  - `runner`, `gate` (REQ-6), `startup` (lease, behind the flag), `cli`
  - `migrations` (the `status_checks` baselines)
- New `backend/modules/identity/migrations.py`: the T9-C1 `FIELDS`, one read adapter per identity collection (8), and 9 baseline index records.
- `platform_flags/registry.py`: `Feature.requires_migrations` (ID format checked), `platform.schema_runner` (default off), registry v6.
- `platform_flags/cli.py`: `set_rule` refuses ON while required migrations are not completed in that database.
  - Every flag-on write path goes through `set_rule`: the CLI, `platform_release/canary.py`, `rehearsal.py` and `platform_flags/emergency_timing.py`. Nothing else writes `flags_rules`.
  - Turning off, emergency-off and emergency-clear are never gated.
- `server.py`: one startup hook (`schema_runner`) that starts the runner task.
- `backend/tests/test_t10_p1_schema.py`; `docs/evidence/tribe/phase-010/` (tools `mixed.py`, `regress.sh`).
- Data, not code: preview environment rule `platform.schema_runner` = on (operator e1-builder). Production has no rule, so it stays off.

## Measured
| check | result |
|---|---|
| `tests/test_t10_p1_schema.py` | 15 passed |
| JRN-1 on preview (`status` → `plan` → `run` → `verify`) | 11 declared and unrecorded → plan of 11 "adopt existing index (never built)" → 11 completed and adopted → verify 11/11. Index specs before and after are byte-identical (`jrn1_*.json`) |
| JRN-1 on a fresh database | adoption leaves `planned` ("never built here") and creates no index |
| JRN-2 | expand remove, rename, retype and type change by add are each refused with their reason. A migrations file using `replace_one` is refused at registry check time. Bad ID, owner, order, adapter or index declarations are refused |
| REQ-5 static scan of `modules/**` (non-test) | 1 hit: `identity/email_otp.py` `replace_one` on `identity_otp`, exempt with its written reason. 0 unexempted |
| JRN-4 (in-process, real Mongo, the real `set_rule`) | ON refused at environment and campus scope, naming `platform_schema.9001_t10_gate_probe`. Off, emergency-off and emergency-clear are allowed. After the record is `completed`, ON is accepted |
| REQ-1 fence | claim → 1; a second claim while running → none; after a pause → 2. A stale attempt's `advance` and `finish` are refused, and the checkpoint stays the fresh attempt's |
| REQ-23 startup | flag off → idle (also in the preview log after reload). Flag on → runs and adopts 11. Another live lease holder → idle |
| **JRN-3 / Q-4** mixed versions | T9-C1 worktree (`1dd00be`) on :8002 and the current binary on :8001, same preview database. 6 accounts concurrently, every step crossing binaries (`mixed.json`): **102 steps, 0 errors, 0 lost fields**, 1.88 s |
| Regressions (`/tmp/t10/p1`) | harness read-only exit 0 (hygiene clean); identity 37; platform_flags 41; platform_release 47; C2 and C3x 26 (Q-6 route probe 0); Tribe 9 P0–P3 25 — all passed |

## n/a on the standalone preview MongoDB
- Replication lag, oplog bytes and WAL: not available on a standalone server.
- Index builds: none in P1, so there is no lock time to measure.

## Notes
- The old binary needs the served process's `APP_URL` (environment = preview). Without it every identity flag is off. The proof passes it at run time and never writes it to a file.
- `routes_digest` is unchanged: no HTTP routes were added.
