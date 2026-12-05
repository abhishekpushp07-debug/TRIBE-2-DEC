# Tribe 18 · P3b-1: the erase runner skeleton, with stages 1, 2, 7 and 8 (CS-024, Q-6; D-65)

Backend only. The tests use the fake store and the fake mail sink, so the counts are 0 real codes and 0 real
storage writes.

## Built
- **Lease kind `erasure`** (1 slot), added to `platform_events/leases.KINDS`. It can be paused like every other
  kind (`ops pause --kind erasure`). `"erasure"` was already in `restrictions.REASONS`.
- **`modules/identity/erasure.py`:**
  - `run_pass(d, now=None)` takes an injectable clock.
  - The order inside a pass:
    1. Gate on flag `identity.erasure`.
    2. Check whether the kind is paused.
    3. Look for due work, a read only. An idle pass stops here and writes nothing.
    4. Take the `erasure` lease.
    5. `claim()` moves each due row from `pending` to `erasing`, with one compare-and-set (on `rev`) per row.
    6. `erase()` runs or resumes from the stage recorded in `identity_erasure_cases`.
- **Stage contract:** the work happens first. Then a compare-and-set moves the stage from n-1 to n and writes
  `stages.<n>` (IDs and counts only), so every stage is idempotent and resumable.
- **Stage 1:**
  - Every session and refresh family is revoked through `devices.end_others(d, acc, "")`.
  - The account's `identity_identities` rows are deleted.
  - The account's email is unset, and `primary_identity` becomes an ID-only tombstone.
  - The account record is marked `status: erased`.
- **Stage 2:**
  - The T14 watermark is set with reason `erasure` (sync, through `asyncio.to_thread`). It settles the account's
    work and marks the projection restricted.
  - On a resume it only settles again, so no second audit entry is written.
- **Stages 3–6:** numbered no-op hooks, recorded as `deferred` (storage, profile, projection, relationships).
  They are left for P3b-2.
- **Stage 7:** `identity_erasures` stores `{_id, account_id, erased_at}` only.
- **Stage 8:**
  - The case is closed (`closed_at`). It holds the per-stage `purged` and `retained_restricted` entries.
    `retained_restricted` covers audit rows, IDs only, with 400-day retention.
  - The deletion row then moves from `erasing` to `erased`.
- **Closing state:** `deletion.HIDDEN` (`pending`, `erasing`, `erased`) keeps the account closing from the request
  onwards.
- **No notices after erasing begins:** the only event for the account is P3a's request notice.

## Tests: `tests/test_t18_p3b1_erasure.py` (4 tests)
- **Order and lifecycle:**
  - Stage times are in order 1–8, and stages 3–6 are recorded as `deferred`.
  - A second pass is idle (an idempotent re-run).
  - After the run, both old sessions return 401.
  - The same email signs up as a brand-new account id.
  - Neither the register nor the case contains personal data.
- **Cancel:** once the row is `erasing`, cancel returns 409.
- **Idle pass:** all collections are byte-identical before and after it. With the flag off, the pass returns
  `flag_off`.
- **Q-6:** each of the 8 stages was killed with a real `SIGKILL` (exit -9) after its work and before its
  compare-and-set, then resumed. Every run finishes at stage 8 with:
  - 1 watermark audit entry;
  - 1 register row;
  - 1 deletion event (P3a's);
  - 0 identities;
  - 0 live sessions.

  The per-stage results are in `measure.json`.

## Pins moved
The lease kind lists in `tests/test_t13_p3_leases.py`, `e1_tests/test_tscheck_t13_jrn8_ops_cli.py` and
`e1_tests/test_tscheck_t13_jrn2_pause_resume.py`. This pocket adds no routes, migrations, flags or event types, so
the digest, ledger, flags and registry pins are unchanged.

## Checks
- **Full suite:** `python -m pytest -q -p no:cacheprovider` from `backend/`, with nobody writing under `backend/`:
  **`913 passed, 6 skipped, 291 warnings in 929.84s`**, exit 0.
- **Gates:** contract check `ok: true` with no findings, events gate `[]`, policy gate `[]`.
- **Harness `--profile read-only`:**
  - exit 0, hygiene clean;
  - the summary is identical to P3a's (`run_20261205t081821z_d160e4.json`).
- **Preview:** every kind unpaused, including `erasure`; `scopes` is `{}`.

## Deviations
- **Not scheduled:** the runner is not yet called from the worker loop. Scheduling is noted for P3b-2, together
  with the `ops identity erasure status|list|case` commands. That brief listed them under P3b; this pocket's brief
  did not.
- **`primary_identity`:** stage 1 rewrites it as `erased:<id>` instead of unsetting it, because the index is
  unique and not sparse. Unsetting it made the second erased account collide on a null key.
