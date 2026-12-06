# Results · T10-P3 · CS-153 online index: explain, build, verify, clean up

## Impact list
- `platform_schema/spec.py`: `probe`, the target query (with `$hot`, the busiest value of a key).
- `platform_schema/registry.py`: an index build names its index and its probe.
- `platform_schema/runner.py`: the `_index` handler:
  1. explain(`executionStats`) before (plan stages, docs and keys examined, returned, examined per returned, selectivity);
  2. MongoDB's online build (`createIndexes`; on 4.2+ only brief exclusive locks at the start and end);
  3. verify: listed with its keys, and 0 builds in progress (`currentOp` on that namespace);
  4. explain after, including plan use. If the planner keeps an older index on a tiny collection, a hinted explain must show the new index serves the query.
  - On cancel or failure, any partial index is dropped, the record is `failed` with the cleanup recorded, and the plan after the failure is recorded too.
- `identity/migrations.py`: `identity.0012_index_sessions_devices_list` with keys `(account_id, revoked_at, last_used_at desc, _id desc)`, named `devices_list`.
  - REQ-16: no code hints it, and the Devices query is correct with or without it. Its use depends only on the planner after the migration is `completed`.
- `backend/tests/test_t10_p3_index.py`; P1 tests ignore built (non-baseline) indexes in the "never rebuilt" comparison.
- `docs/evidence/tribe/phase-010/tools/index_load.py`.

## Measured
| check | result |
|---|---|
| `tests/test_t10_p3_index.py` (+ P1, P2) | 24 passed |
| **Q-7** (`index_load.json`, 1,001,000 synthetic sessions, one account with 1,000) | examined per returned **19.61 → 1.0** (Must ≤ 2). Plan `IXSCAN(account_id_1)` + in-memory `SORT` → `IXSCAN(devices_list)` + `SORT_MERGE` + `LIMIT` |
| **JRN-8** (killOp at 0.69 s into the build) | `failed`, error code 11601 (Interrupted). MongoDB left no partial index (`partial_index_listed: false`), so the indexes are `_id_` and `account_id_1`. The plan after the failure is still `IXSCAN(account_id_1)`, and the query still answers 51. The rerun is `completed` on attempt 2 |
| **JRN-7**, Devices p95 on the served backend during the 1.99 s build | 46.04 ms before (200 calls) → 47.02 ms during (60 calls, the whole build) = **+0.98 ms** |
| JRN-7 verify | listed; 0 builds in progress; the plan uses the index; the index serves the query |
| **Real target on preview** (`real_*.json`) | `identity_sessions`, 662 documents, busiest account: 1.08 → 1.0 examined per returned, `IXSCAN(devices_list)`. Built in 0.036 s; verify passes |
| Test cancel (simulated abort after listing) | the partial index is dropped (`listed_after_cleanup: false`), error 276 is recorded, the rerun completes |
| Regressions (`/tmp/t10/p3`) | harness read-only exit 0; identity 37; flags 41; release 47; C2 and C3x 26; T9 25 — all passed |

## n/a on the standalone preview MongoDB
- Replication lag, oplog bytes and WAL: `n/a (standalone)`.
- Lock time: not exposed per build on a standalone server. The online build takes only brief exclusive locks at its start and end, and Devices p95 moved by +0.98 ms during the build.

## Notes
- The runner flag was off in preview during the build and is back on afterwards (audited).
- `t10_synth_sessions` was dropped and its ledger record deleted. There was never more than 1 extra collection.
