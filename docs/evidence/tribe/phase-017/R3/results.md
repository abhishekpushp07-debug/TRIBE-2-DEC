# T17-R3: a new account can set its first photo (iteration 52, high)

## The bug
`set_avatar` and `remove_avatar` in `modules/profile/avatar.py` treated a missing profile record as a conflict
(`doc is None` → 409). A record is created only by the first write, so a brand-new account (GET `/profile/me` →
`profile_rev` 0) got `409 profile_conflict` on its first photo. Expo testing missed it because the name was always
saved first.

## The fix
- **`modules/profile/store.py`:** a new `commit(d, account_id, expected_rev, doc, fields)` is *the* profile write,
  taken out of `patch` unchanged:
  - the CAS on `profile_rev`, with `+1` on `profile_rev` and `policy_epoch`;
  - `profile.changed`, IDs only;
  - at rev 0, the first-write upsert (filter `profile_rev: {$exists: false}`, with `created_at` and a new `handle`);
  - `DuplicateKeyError` → `False`, which the caller answers with 409.
  - `patch` now calls it.
- **`modules/profile/avatar.py`:**
  - The `_cas` of both set and remove calls `store.commit`, so it uses the same first-write path as PATCH, with the
    defaults from `store._fields(None)`.
  - A missing record is no longer a conflict; only a rev mismatch is.
  - `prior` reads through `_fields` (it was `doc["fields"]`).
  - **Remove with no photo** (a new account, or no avatar set) is a clean no-op: 200 with the current view, nothing
    written, no record created, the rev unchanged. A stale rev is still 409.
- **Audit of the other profile write paths** for the same `doc is None` assumption:
  - `store.patch`: already handled it (rev 0 upsert); it is now the shared `commit`.
  - `store.ensure_handle`: no upsert, a no-op without a record. It is called only after a committed write. Fine.
  - The readers (`read_for`, `card`, `preview`, `view`, GET `/me`) already handle `None`.
  - There are no other writers of `profile_records`. `relay.SOURCES` only reads and clears `pending_events`.

## Also found and fixed: a race in `restrictions.settle`, found by the R2 suite run
- **Symptom:** in the first R2 run, `e1 test_unavailable_reasons_are_one_canonical_404` failed with
  `WriteError: The argument to $size must be an array, but was of type: null`. `test_card_p95_via_ingress` then
  got 404, because it shares the module fixture and the owner was left half-restricted.
- **Cause:** `settle` updates the outbox row without the `todo: CONSUMER` filter that `consumer._done` has. If the
  live consumer finishes the row between `settle`'s read and its update, the todo has already been removed, and the
  pipeline's `$size` fails.
- **Fix:** one line, the same filter as `_done`. A finished row is left alone; its receipt is still closed
  `skipped restricted`.
- **Regression test:** `test_restriction_settle_leaves_a_row_the_live_consumer_already_finished`. It fails with
  that `WriteError` without the fix (checked by stashing it) and passes with it.
- This is a product fix (events) inside R3, flagged for your ruling.

## Tests: `tests/test_t17_r3_first_write.py`
- `test_a_fresh_account_sets_its_first_photo`:
  - GET gives rev 0 and no handle;
  - the first avatar gives 200, rev 1, policy_epoch 1, a `pf_` handle and `created_at`;
  - avatar audience Campus; the served variant reads 200;
  - every other field equals the defaults;
  - one `profile.changed`.
- `test_concurrent_first_photo_and_first_patch_exactly_one_wins`, 6 rounds, each on a fresh account:
  - Rounds 0–2 race freely. In rounds 3–5, both requests are held until each has read "no record", so both reach
    the first-write upsert, and exactly one `commit` returns True.
  - Every round: one 200 and one `409 profile_conflict` with `profile_rev` 1; the record is at rev 1 with only the
    winner's change.
  - A losing photo's served variant is revoked (no live orphan).
- `test_remove_on_a_fresh_account_is_a_clean_no_op`: 200, rev 0, avatar `null`, no record created. A stale rev gives
  409 with `profile_rev` 0.
- The tester's `e1_tests/test_tscheck_t17w_fresh_avatar.py` (committed here) passes under the suite, against the
  live preview API.
  - It makes one real 64×64 PNG write per suite run, plus its served variant. The three R2 suites made those 3
    times.
- Targeted run: the R3, P1, P2 and P3 profile tests and the e1 T17 tests give 60 passed. The 15 restriction-using
  modules give 98 passed, 1 skipped.

## `aitools.link`: intended preview state and result (no change made)
- **Intended state: off.**
  - Registry: "off by default"; owner Tribe 68; provider `planned`; `destination_url` empty (T7 P6 root ruling,
    D-18).
  - T7 P6 evidence: set on for the visual check, "then set back off".
  - The T8 route-table meter assumes "aitools.link off".
  - There is no environment rule that turns it on in preview, unlike the sign-in flags.
- **Audit (12 rows, all 2026-12-03):** before the first row there was no rule (`old: None`, which is the registry
  default, off).
  - Every on was followed by an off within seconds: `t7-check` (P6 visual), `TEST` (iteration 11), `t7-fix`
    (new tab) and `e2e` (c1 and c2 tools checks).
  - The last is `e2e` "c2 tools check", True → False at 18:03:13.
- **Result:** preview's effective value, off, is the intended one. No test left it wrong, so no audited change was
  needed.
  - The one repo test that sets it (`modules/integrations/tests/test_aitools_link.py`) writes to its own
    per-worker integrations DB (the `integ` fixture), never to preview.
  - The toggles above were manual agent CLI runs. Their "restore" was a hard-coded off, which happened to equal the
    default, off. That isn't repo code, so there's nothing to fix. The CLI is append-only and has no "unset".
