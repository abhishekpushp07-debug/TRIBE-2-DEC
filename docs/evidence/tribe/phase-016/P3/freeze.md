# Tribe 16 P3 (CS-177): freeze: what changed

Scope: REQ-73 to REQ-75, JRN-58 and JRN-59. No new route; command line only. No UI. No real storage writes.

## `backend/modules/platform_storage/`
- New `reconcile.py`:
  - `due` (`reserved`, past its deadline, claim missing or expired), `abandon` (one compare-and-set).
  - `ORPHANS` (a `ready` asset whose recorded attempts include paths other than the pinned one).
  - `settle` (open or resume the case, shred, confirm from Mongo, close).
  - `run_pass`, `plan` (reads only), `status` (counts only, plus the overdue alarm), and `tick`/`run_forever` (the
    sweeper: reads only while idle; the `storage_sweeper` lease only when there is work; gated by
    `platform.storage_uploads`; honours `ops pause --kind storage_sweeper`).
- New `ops.py`: `status`, `reconcile --dry-run`, and `reconcile --apply --operator --reason`. Apply is audited
  (`storage_audit` kind `ops_reconcile`), refuses `@`, and runs under the sweeper lease.
- `uploads.py` (REQ-74, Q-9):
  - A send takes a claim `{id, until: now + CLAIM_LEASE (120 s)}` on its `reserved` asset before the first put. If
    the asset is no longer `reserved`, it is refused (`409 upload_closed`) and the grant is released.
  - The pin compare-and-set requires `reserved`, rev 0, this claim's id and `claim.until > now`, and unsets the claim.
  - A failed send releases both the grant claim and the asset claim.

## Outside the module
- `platform_events/leases.py`: `KINDS["storage_sweeper"] = 1`.
- `platform_events/ops.py` `_alarms`: adds `storage_reconcile_oldest_s` and `storage_reconcile_overdue` (more than
  1 h past the deadline) to `ops status`, through `platform_storage.reconcile.status`.
- `server.py`: the startup hook that runs the sweeper.

## Tests
- New `tests/test_t16_p3_reconcile.py` (7 tests).
- Expectations updated where they pin the lease kinds or the alarm keys (see `full_suite.md`).
