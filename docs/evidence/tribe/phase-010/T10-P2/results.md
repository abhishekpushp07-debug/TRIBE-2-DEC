# Results · T10-P2 · CS-152 batched, checkpointed, pausable backfill

## Impact list
- `platform_schema/spec.py`: backfill fields `compute` (pipeline stages), `window` (500) and `budget_ms` (100).
- `platform_schema/registry.py`: a backfill, and only a backfill, computes stages to a higher `v_to`.
- `platform_schema/ledger.py`: `request_pause`.
- `platform_schema/runner.py`:
  - `_backfill`: `_id` keyset windows; one conditional pipeline update per window; checkpoint and counts under the fenced attempt; pause at the window boundary; probe-latency and replication-lag signals.
  - `resume` claims paused, failed or a dead worker's running record.
  - `run` and the startup runner never resume a paused run.
- `platform_schema/cli.py`: `pause`, `resume`, `--budget-ms`.
- `identity/migrations.py`:
  - `identity.0010_accounts_explicit_versions` (expand, v0→1) and `identity.0011_backfill_accounts_v1`;
  - the accounts read adapter lifts v0 → v1 in memory;
  - one shared `ACCOUNT_V1_DEFAULTS`.
- `identity/accounts.py`: new accounts are written in v1 (REQ-13); `Account.from_mongo` reads through the adapter.
- `identity/security.py`: `is_locked` and `show` read through the adapter.
- `backend/tests/test_t10_p2_backfill.py`; P1 tests made count-agnostic (11 baselines, all declared).
- `docs/evidence/tribe/phase-010/tools/backfill_load.py`.

## Measured
| check | result |
|---|---|
| `tests/test_t10_p2_backfill.py` (+ P1) | 22 passed |
| **Q-3 / JRN-5** (`backfill_load.json`, 200,000 synthetic documents, 179,876 v0) | 3 interrupted runs compared with 1 uninterrupted run. Run 1 and run 2 pause at checkpoint 100,999. Run 3 kills the worker process with `kill -9` at checkpoint 100,499. Each run then writes 400 live changes and resumes. Every run: state `completed`, 2 attempts, **missed 0, overwrites 0, duplicates 0**, offered exactly 200,000. The kill run shows 458 documents applied by the dead attempt but never recorded (at most one window); resume re-offered them and counted them as rejected, not reapplied. The checkpoint survives the process restart |
| **Q-2** (200 calls each, before vs during, on the served backend with a product session) | `/api/v1/auth/me` p95 45.01 → 44.99 ms; Devices p95 45.05 → 45.04 ms. **Added p95 ≈ 0 ms** (Must +50). The backfill ran 17.6 s of the ~18 s measured window |
| JRN-6 (test) | a 0 ms budget pauses by itself after the first window, with `paused_by.signal = probe_latency_ms`. `run` does not resume it; `resume` completes it |
| Live writes win (test and load) | an old-writer lock, a new-shape write and an increment on a processed document all survive the backfill |
| Stale attempt (test) | a dead worker's late `_backfill` returns `stale`: the checkpoint and state stay with attempt 2 |
| **Real target on preview** (`real_*.json`) | before: 268 accounts, 264 v0, 23 locked. `run` completed `identity.0010` and `identity.0011` (offered 268, accepted 264, completed 264, rejected 4; the 4 were already written v1 by the new writer). After: 0 v0, 0 missing explicit values, still 23 locked |
| **JRN-3 again**, after the writer change (`mixed.json`) | T9-C1 on :8002 and current on :8001: 102 steps, **0 errors, 0 lost fields** |
| Regressions (`/tmp/t10/p2`) | harness read-only exit 0; identity 37; flags 41; release 47; C2 and C3x 26; T9 25 — all passed |

## n/a on the standalone preview MongoDB
- Replication lag: `n/a (standalone)`, recorded in the ledger's health note and in the load results.
- Lock time, oplog bytes and WAL are not exposed on a standalone server. The protected-path latency (Q-2) is the measured health signal.

## Notes
- The runner flag was set off in preview while the code was written, so no reload could auto-run a half-written migration, and set back on afterwards. Both changes are audited in `flags_audit`.
- Synthetic data: `t10_synth_accounts` dropped and its ledger record deleted (`cleanup` in the JSON). There was never more than 1 extra collection.
- An old binary can still create v0 accounts after the backfill. They read correctly through the adapter, and readers keep missing = default until a contract (REQ-13). Before any contract, the backfill must be re-run and checked to show 0 v0 documents.
