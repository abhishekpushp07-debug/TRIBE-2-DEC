# Tribe 16 P4 (CS-178): cost attribution, caps and anomaly pause: results

Requirements REQ-76 and REQ-77; journey JRN-60. Measurements: `measure.json`. No new route; no real storage writes
(fake store only).

## What was built
- **Counters (`usage.py`):**
  - `storage_usage` has one document per purpose and UTC day: `bytes_put`, `objects_put`, `bytes_pinned` (the
    ciphertext pinned that day, i.e. the live stored bytes), `residue_bytes`, `bytes_served`, `reads`,
    `put_attempts`, `failures`. There is no user id in it (tested: no account id in any usage or hourly document).
  - `storage_usage_hourly` holds served bytes per purpose and hour, for the anomaly baseline.
  - `storage_usage_users` holds served bytes and reads per opaque account id, purpose and day, for the per-user cap
    only. It is deleted by a TTL index 2 days after its day (`platform_storage.0003_ttl_usage_users`, completed on
    preview) and never logged.
- **Writes:**
  - 1 upserted `$inc` per successful upload, and 1 per failed send (its put attempts and failures).
  - 3 per read: day, hour, user.
  - 1 per residue case, when it opens (P3).
  - Measured per-read counter cost: p50 **0.67 ms**, p95 **0.80 ms**, about 10% of the in-process read path
    (Q-7 p50 6.8 ms) and far below the provider get time.
- **Caps (`purposes.Purpose`; avatar values, interpreted):**
  - Per user per UTC day: 20 upload reservations (P1) and **200 MB served**, about 40 full-size 5 MB avatar views.
  - Global per purpose per UTC day: **2 GB put** and **20 GB served**.
  - Over a per-user cap: `429 storage_quota`. Over a global cap: `503 storage_paused`. Both carry `Retry-After`,
    the seconds to the next UTC day.
  - P1's upload quota answer is renamed from `quota_exceeded` to `storage_quota`, as specified.
  - Read caps are checked at the grant and again at each use, before any byte is fetched. A grant held past the
    cap is refused at its use (tested).
- **Anomaly pause:**
  - Trigger: served bytes in the last 60 minutes (this hour plus the unexpired share of the previous one) > **3x**
    the hourly 7-day baseline, where the baseline is never below **50 MB per hour** (`anomaly_floor_per_hour`), so a
    quiet preview does not trip it (tested: 100 MB in an hour with no history stays open).
  - Checked after a successful read, at most every 10 s per purpose and process.
  - A trip sets `storage_controls` `reads_paused`, writes one audit record (`reads_paused`) and logs one warning with
    the purpose and byte counts only.
  - While paused, every grant and read for that purpose is `503 storage_paused` (`Retry-After: 60`), so a surge
    cannot escalate.
  - `ops status` shows `alarm.reads_paused` and the trip numbers.
  - `ops resume --purpose avatar --operator --reason` is audited and refuses `@`. After a resume, the same surge
    does not re-pause for an hour (the operator has acknowledged it).
- **Cost:** `python -m modules.platform_storage.ops cost [--days 7]` gives, by purpose and stage (put, store, serve,
  residue), this period vs the previous one, with the change, `stored_at_provider_bytes` (pinned + residue, which
  only grows: the provider cannot delete), put attempts and failures, and the stage that explains the change. Bytes
  only, no user data.

## Measured
| Item | Result |
|---|---|
| Counters | 3 uploads (one after 2 failed tries) + 1 failed send + 3 reads gave `bytes_put` 15360, `objects_put` 3, `bytes_pinned` 15408 (+16-byte tag each), `put_attempts` 8, `failures` 5, `residue_bytes` 19536 (the failed send's 3 objects + the 2 orphans) |
| Caps | per user: 429 `storage_quota` at the grant and at the use of a held grant; global served: 503 `storage_paused`; global put (reserve): 503 `storage_paused` |
| JRN-60 surge | baseline 100 MB per hour for 7 days, then a sudden 5x hour (500 MB): the next read tripped the pause. **1** audit record, **1** warning, the next 50 grants and reads were refused, **0** bytes served while paused. Resumed by an operator, then served |
| Isolation | while reads were paused and puts capped: `/auth/me` p95 1.44 ms before, 1.44 ms during (**+0.00 ms**, Must +20 ms); sign-in still succeeded |
| Cost | 7 days at 400 MB served per day vs 100 MB before: the serve change is 2.1 GB and `explained_by: serve`; put, store and residue are unchanged |

## Preview DLQ triage (operator task, D-49 hygiene)
- `ops dlq list/show`: **1036 open entries**, all consumer `security_notice`, reason `missing_entity`, types
  `identity.account_locked` (502), `account_unlocked` (507), `method_added` (11), `method_removed` (16). They belong
  to 523 accounts that no longer exist and were created in bursts at every full-suite hour (13:00 to 22:00).
  Test residue, not real.
- Origin: e1 `test_tscheck_t13_jrn2_pause_resume` locks and unlocks 25 synthetic `tscheck` accounts on the shared
  preview (50 events). It deleted them right after the relay moved the events, before the `security_notice` consumer
  delivered them, so every run left 50 `missing_entity` rows. Other e1 tests that delete synthetic accounts the same
  way left the few method rows.
- Action: one `ops dlq discard <entry> --operator E1 --reason test_residue` through the CLI, then the other 1035
  through the same `dlq.discard` function (audited, the same operator and reason). Open DLQ: **0**; `dlq_age`:
  **false**.
- Fix (test-only, `e1_tests/devhelp.py`): `delete_account`/`delete_accounts` now wait, bounded at 30 s, until the
  accounts have no pending events and no outbox row still owes a consumer, then delete. A rerun of jrn2 left 0 DLQ
  entries. The full suite leaves none either (`full_suite.md`).

## Gates and hygiene
- `python -m modules.platform_api.contract check`: `"findings": []`. `python -m modules.platform_contracts.gate`:
  `"findings": []`. Direct access: `[]`.
- `routes_digest` is unchanged: `sha256:89f56c9ca8e2ba92e0cfcaec170c14e5a421ca7e8839db7cf33123e14b560ac4`.
- Harness `--profile read-only`: exit 0 (`docs/evidence/tribe/runs/run_20261204t233353z_8c1f62.json`).
- Hygiene: `clean: files_scanned=473 binary_skipped=200 hits=0`.
- Events `ops status`: `paused` all false, `scopes` `{}`, every alarm false (`dlq_age` cleared). Storage
  `ops status`: no reads paused, not overdue.
- Open DLQ on preview after both full-suite runs: 0.
