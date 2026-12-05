# Tribe 18 · P3b-2: erase stages 3–6, scheduling and Q-6 across all 8 stages (CS-024; D-65)

Backend only. The tests use the fake store and the fake mail sink, so the counts are 0 real codes and 0 real
storage writes.

## Built
Each stage body lives in the module that owns the data; `identity/erasure.py` only orders the stages and records
the results.

- **Stage 3, storage:** `platform_storage.disposition.erase_owner(d, owner)`.
  - The owner's live assets (and any already marked `disposition: pending`) are marked for disposal with reason
    `erasure`, then `finish()` runs on each.
  - A held asset stays held: it is recorded in the case under `held.storage_assets` and in `storage_cases` as
    `hold_blocks_disposal:<id>`. It keeps its key and is never read.
  - The counts are read back from the data, not added up, so a resume never disposes twice.
- **Stage 4, profile:** `profile.store.erase(d, acc)`.
  - The handle goes into `profile_retired_handles`. That is the new migration `profile.0003`, with a unique index
    on `handle`.
  - Then one compare-and-set tombstones the row: `state: erased`, `fields: {}`, handle unset, rev and epoch
    bumped, and one IDs-only `profile.changed` event. The filter `state != erased` stops a second event.
  - `new_handle(d)` is now async and never returns a retired handle.
- **Stage 5, projection:** `projection.on_restricted` (sync, through `to_thread`) restricts the security_state
  row.
- **Stage 6, relationships:** `relationships.store.erase(d, acc)`.
  - The account's own block entries are removed through `_write` (the compare-and-set).
  - Blocks of the account by other members stay as IDs-only rows.
  - Every mute where the account is the viewer or the target is deleted.
- **Scheduling:** the events worker has a fourth loop, `erasure_step`.
  - It runs at most every 30 s, and only while `platform.events_workers` is on.
  - It calls `run_pass`, which checks the `identity.erasure` flag and `ops pause erasure`. An idle pass only
    reads.

## Tests: `tests/test_t18_p3b1_erasure.py` (6 tests; 2 are new, and Q-6 was extended)
- **Q-6:** each of the 8 stages, 3–6 included, was killed with a real SIGKILL (exit -9) after its work and before
  its compare-and-set, then resumed and run once more. Compared with the state before the erase, every run ends
  with:
  - +1 `profile.changed` and +1 relationship-pair event;
  - every asset disposed exactly once (one reconcile case per asset);
  - 1 watermark audit entry and 1 register row;
  - 0 mutes, 0 identities and 0 live sessions;
  - +1 retired handle;
  - an unchanged count of notice events.

  The details are in `measure.json`.
- **Stages 3–6:**
  - A held asset survives: it stays `ready` with its key, appears in the case and has an open hold case. The
    other assets are disposed and shredded.
  - The profile tombstone has no fields and no handle, and the old card returns 404.
  - The projection row is `restricted`.
  - Y's block of X stays, with only Y in `by`, and `blocked()` is still true. X's own block and all mutes are
    gone.
  - The case contains no email and no handle.
- **Retired-handle collision:** with forced random output, `new_handle` skips the retired handle, and retiring
  the same handle twice is a no-op.
- **From P3b-1, still green:** stage order, cancel refused once erasing, 401 for old sessions, the same email
  creates a new account, and an idle pass writes nothing.

## Pins moved
- The ledger, 31 → 32.
- `tests/test_t17_p2_card.py` (`new_handle` is now async).
- The T16 P5 storage-import `ALLOWED` list, with a reason: worker path only.
- No routes, flags or event types were added, so the digest, flags and registry pins are unchanged.

## Checks
- **Full suite:** `python -m pytest -q -p no:cacheprovider` from `backend/`, with nobody writing under `backend/`:
  **`915 passed, 6 skipped, 309 warnings in 938.69s`**, exit 0.
- **Discarded first full run:** `16 failed, 899 passed`.
  - All 16 failures came from one contract-gate finding, `direct_access:identity->storage_assets`. The first draft
    of stage 3 touched storage's collection from identity.
  - **Fix:** each stage body moved into the module that owns the data. The 16 tests then passed in a targeted
    run, and a second full run was clean.
- **Gates:** contract check `ok` with `[]`, events gate `[]`, policy gate `[]`.
- **Harness `--profile read-only`:** exit 0, hygiene clean. The summary is unchanged from P3a.
- **Preview:**
  - every kind unpaused, including `erasure`; `scopes` is `{}`;
  - the storage breaker is `closed` and not forced;
  - `profile.0003` is completed.

## Deviations
- **Ownership:** the stage bodies live in their owning modules rather than in `identity/erasure.py`, because the
  contract gate's ownership rule requires it.
- **Stage 5 record:** it does not read the projection row back, so identity never touches that collection. The
  test reads the row instead.
- **Erased state:** the lifecycle provider still reports `closing` for `erasing` and `erased`. A distinct `erased`
  fact and the dominance drills are P3b-3.
