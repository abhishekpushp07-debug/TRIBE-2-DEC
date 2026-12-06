# Tribe 16 P4 (CS-178): freeze: what changed

Scope: REQ-76, REQ-77, JRN-60, plus the preview DLQ triage fix (test-only). No new route; no UI.

## `backend/modules/platform_storage/`
- New `usage.py`:
  - counters: `count`, `served`;
  - caps: `check_put`, `check_read`, `Capped`;
  - the anomaly pause: `window`, `watch` (one record and one warning per episode, no re-pause for an hour after a
    resume), and `resume`;
  - `cost`.
- `purposes.py`: `Purpose` gains `user_served_per_day` (200 MB), `global_put_per_day` (2 GB),
  `global_served_per_day` (20 GB) and `anomaly_floor_per_hour` (50 MB).
- `uploads.py`:
  - the per-user upload quota answers `429 storage_quota` with `Retry-After`;
  - the global put cap is checked at reserve;
  - one `$inc` per finished or failed send (bytes, objects, pinned ciphertext, put attempts, failures).
- `reads.py`: caps and the pause are checked at the grant and at each use, before the fetch; `usage.served` and
  `usage.watch` run after a successful read.
- `reconcile.py`: residue bytes are counted once, when the case opens.
- `ops.py`:
  - `status` gains `reads` and `alarm.reads_paused`;
  - new `cost [--days N]`;
  - new `resume --purpose --operator --reason` (audited, refuses `@`).
- `migrations.py`: `platform_storage.0003_ttl_usage_users` (TTL on `storage_usage_users.expires_at`, completed on
  preview); the declared collections now include the P3 and P4 ones.

## Tests
- New `tests/test_t16_p4_usage.py` (6 tests).
- `tests/test_t16_p1_uploads.py`: the quota code is now `storage_quota`.
- `e1_tests/test_tscheck_t10_ledger_registry.py`: migration count 23 -> 24.
- `e1_tests/devhelp.py` (DLQ triage): synthetic accounts are deleted only after their events have settled (bounded
  wait).
