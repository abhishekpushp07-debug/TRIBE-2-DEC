# Tribe 16 P6 (CS-180): freeze: what changed

Scope: REQ-80, REQ-81, REQ-82, JRN-62, JRN-63, Q-5, Q-10. No new route; no UI; no real storage writes.

## `backend/modules/platform_storage/`
- New `disposition.py`: retention due-list, legal holds (`hold`, `release`, `held`, `holds_for`), the disposition
  steps (mark → hold re-check → shred → tombstone → confirm case), `hold_blocks_disposal` evidence cases,
  `has_work` (reads only) and `run_pass`.
- `purposes.py`: `revoked_retention_days=30`, `restricted_retention_days=7` (avatar values interpreted).
- `reads.py`: `readable` also refuses an asset covered by an active `storage_holds` hold.
- `reconcile.py`: `has_work` and `run_pass` include the disposition pass (same `storage_sweeper` lease, no new kind).
- `ops.py`: new `assets [--state]`, `holds`, `cases`, `hold`, `release` (the last two audited, `@` refused).
- `migrations.py`: collections `storage_holds`, `storage_cases`.

## Docs
- New `docs/storage/lifecycle.md` (retention table, disposition steps, holds, ops, rollback residual).

## Tests
- New `tests/test_t16_p6_lifecycle.py` (7 tests: Q-5, Q-10, crash resume, hold-before-shred, shred tripwire, ops
  output, rollback against the P5 build).
- `tests/test_t16_p3_reconcile.py`: the pass result now also carries `disposition` (asserted all zero there).
