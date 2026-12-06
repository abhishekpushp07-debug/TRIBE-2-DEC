# Tribe 19 · P3a-2: moderation actions (CS-135; REQ-137, REQ-142-REQ-147; JRN-105-JRN-108; Q-4, Q-7, Q-8; D-72, D-76)

Every claim here is labelled **measured** (run and seen), **inferred** (reasoned from code or results) or
**guessed**.

## Built
- **Route:** `POST /api/v1/safety/cases/{case_id}/actions` with `{action, reason_code, note?, expected_rev,
  expected_profile_rev, fields?, lane?}`.
  - It needs a T11 Idempotency-Key (`safety.action`). The claim routes stay key-free.
  - It sits behind the P3a-1 gates: `safety.console`, a live grant, the canonical 404.
  - Only the live claimant of an open case gets past it.
- **`safety/actions.py`**, in order:
  1. Checks: `expected_rev` (else `409 case_changed`), the live claim (else 404) and `expected_profile_rev` (else
     `409 subject_changed`). `unhide_profile` while the subject is erased, closing or under a T16 hold gives
     `409 restricted_by_policy`.
  2. An acting lock: one compare-and-set on the case (rev, claim, no live lock), for 30 s.
  3. The subject write:
     - `remove_avatar` goes through `profile.avatar.remove_avatar` (the T16 revoke).
     - `clear_fields` goes through one `profile.store.commit` (a profile rev bump). `display_name` becomes "Tribe
       member"; headline and pronouns are cleared.
     - `hide_profile` and `unhide_profile` set or remove the `safety_hidden` row and bump the profile
       `policy_epoch`.
     - `dismiss` and `escalate` make no subject write.
     - On a profile conflict, the lock is dropped and nothing is applied (`409 subject_changed`); the claim is kept.
  4. One compare-and-set on the case: rev + 1, the decision `{action, reason_code, by, at}`, the lock dropped, and,
     on close, `open: false` and the claim cleared.
     - The **IDs-only `moderation.action_applied` v1** event is written in the same update. It is registered
       `ids_only` with no consumers, and `safety_cases` is now a relay source.
     - `escalate` sets lane L or S0, with `due_at` the earlier of the current value and now + that lane's clock, and
       the case stays open.
  5. One **decision-log** row, `safety_decisions` `<case_id>#<rev>`: action, reason code, the staff note, staff,
     subject, profile revs before and after, and lane or fields. The note lives only here.
  6. On close, every linked report becomes `reviewed`, so `GET /reports/mine` shows Reviewed (REQ-147).
- **Reason codes** are a fixed list in `safety/policy.py`. `ACTIONS`, `LEAD_ONLY`, `CLOSING`, `CLEARABLE` and
  `ESCALATE_TO` are there too. The staff note uses the report note rules (0–500, NFC, no control or hidden
  characters), with codes `action_note_*`.
- **Migration `safety.0007`:** the `pending_events` index on `safety_cases`. The ledger goes 38 → 39, and
  `safety_decisions` and `safety_hidden` are declared.
- **Contracts:**
  - `/api/openapi.json` and `docs/contracts/openapi.json` (via `contract snapshot`), and `events.json` (via the gate
    `snapshot`).
  - The routes digest is now `sha256:424e3c54…3332`.
  - `added_routes`, the route list pins, and mobile `api-use.json` `unchecked` (+1 route).

## The policy change (shared contract, REQ-137)
- **Reason:** a moderator's hide must make a profile unavailable to everyone but its owner, through the same one
  policy every reader uses. It must not be a second check that a reader could forget.
- **Change:**
  - `providers.OwnerFacts.moderation_hidden` (default False).
  - A `Providers.moderation` slot (`NoModeration` by default; `safety.actions.install` sets the real one).
  - `providers.hidden_among` for lists.
  - `profile.store.subject`: an active subject that is hidden gets the state `hidden`. Closing and erased are applied
    after it, so they dominate it.
  - `decide`: a `hidden` subject is allowed to its owner and gives `unavailable` (the canonical 404) to everyone
    else.
  - `filter`: also drops hidden authors.
- **Impact list (every policy user), inferred from the code paths:**
  1. Cards: `profile.store.card` → `decide`, which gives the canonical 404.
  2. Preview cards, through the same `card`.
  3. Avatar read grants: `avatar_rule` → `decide`. The staff path also needs a live claim.
  4. Avatar media fetches: `reads.fetch` re-checks `media.allowed` at every use, so a grant issued before the action
     is refused.
  5. List filtering: `filter.visible` drops hidden authors.
  6. The owner's own My profile is unaffected, since it is not a `decide` read for others.
- **Regression run of every policy user (measured):** the t17 profile, card, avatar and first-write tests, t18
  blocks, mutes and deletion, t16 reads, e1 t17 matrix, cards and avatar, t19 P3a-1 and P3a-2, and t15 contracts:
  **102 passed, 1 skipped**. The policy (AST) gate gives `[]`.

## Proofs (measured, `measure.json`; `backend/tests/test_t19_p3a2_actions.py`, 4 tests, one loop and one client each)
- **JRN-105:**
  - A moderator's `hide_profile` is `403 action_not_allowed`; the lead's applies and closes the case.
  - A replay with the same Idempotency-Key returns the same body.
  - Another member's card is then the canonical 404, the same body as an unknown handle apart from `instance`.
  - The owner's `GET /profile/me` is still 200.
  - The reporter's `/reports/mine` shows `reviewed`.
  - An `unhide_profile` under a T16 owner hold is `409 restricted_by_policy`, with rev unchanged and the claim kept.
  - Exactly one decision row (with the note) and one IDs-only event, which does not contain the note.
- **JRN-106 / JRN-107:**
  - A stale `expected_rev` gives `409 case_changed`, and a stale `expected_profile_rev` gives
    `409 subject_changed`. In both cases nothing is applied, the claim and rev are kept and no lock is left.
  - `remove_avatar` on a held asset applies, and a read grant issued before it then fetches 404. The asset record is
    kept, so the hold keeps the ciphertext (inferred from T16).
  - `clear_fields` bumps the profile rev by 1 and sets `display_name` to "Tribe member".
  - `escalate` to S0 stays open with severity S0, and `dismiss` closes.
  - An unknown action, an unknown reason code and a note with a hidden character each give 422.
  - **4 applied actions give 4 decision rows**, one per action.
- **Q-7:** 200 races, each with two requests from the claimant (clear_fields and dismiss), one from a second
  moderator, and an author edit at staggered times.
  - **0 applied twice, 0 applied to a changed subject** (Must 0).
  - 109 actions applied, at most one per case.
- **Q-8:** 200 races of `hide_profile` against a pre-action avatar grant fetch and a card request with
  `If-None-Match`.
  - Afterwards, 600 uses of the pre-action grant, ETag and card gave **0 served** (Must 0): every one was 404 with
    no fields or bytes.
  - 200 racing uses were served before the commit, which is allowed.
- **Q-4** (JRN-105 window: action, relay and logs at INFO):
  - Reporter account ID and handle in the action response, the events and the logs: **0**.
  - Staff note text in events and logs: **0** (Must 0).

## Preview recovery (measured)
The backend dev server reloaded while I was editing `migrations.py`, during the `safety.0007` index build. The
ledger was left at `running`, and the startup runner reported "not claimable".
- The schema CLI has no recovery path for an interrupted index migration: `rerun` is only for backfills.
- I set the attempt to `failed` with `ledger.finish(..., "failed", error=…)`, using a `/tmp/lean` script, and ran
  `schema cli run`. The migration completed, and 0 ledger rows are not completed.
- This is a gap in the existing T10 tooling, not changed here.

## Testing agent (measured: iteration_20, 21, 22)
- **iteration_20:** everything passed except one minor oracle. The rev was compared before the claim, so staff
  without the claim could tell an existing case (409) from an unknown one (404).
  - **Fixed:** the open and live-claim check (404) now runs first.
  - **Added:** a missing Idempotency-Key now gives `428 idempotency_key_required` (until then, no key meant no
    idempotency).
  - **Added:** the acting lock is released if the subject write raises.
  - **Tests:** a closed case with a stale rev gives 404; no key gives 428.
- **iteration_21:** all three fixes verified. One more minor oracle: a malformed key from a non-staff caller gave a T11
  `400 invalid_idempotency_key`, which revealed the route.
  - **Fixed:** T11 `idempotency.register(..., gate=)` is a new optional check run before any key handling. The action
    route passes `_key_gate` (flag on and a live grant). Everyone else gets the canonical 404.
  - **Test:** a non-staff or signed-out caller with key `""` or `short` gets the canonical 404.
- **iteration_22:** the fix is verified. 47/47 live checks and the T11 + P3a-2 regression (15/15) passed.
- **Known gap, not addressed (inferred):** the decision-log insert follows the case update, and they are not one
  atomic write. A crash between them leaves a closed case with no row.
- **Accepted as designed:** `escalate` keeps the claim; `clear_fields` with no profile record gives
  `409 subject_changed`.

## Checks on the final tree (measured)
- **Full suite:** `956 passed, 6 skipped` (1026 s).
  - One earlier full run (run 4) had 1 failure: `t14_jrn28` matched `csrf` in a preview `events_outbox._id`. That was
    a chance substring in a random event id, from a synthetic account a live check had created and then deleted.
  - I deleted that one delivered outbox row. My script's "account no longer exists" check read the wrong collection,
    so the account being synthetic is **inferred**, not measured.
- **Gates:** contract `[]`; events `True []`; policy `[]`.
- **Read-only harness:** exit 0, hygiene clean (565 files). The 1 "test failure" in its summary is the deliberate
  control.
- **Preview:**
  - No worker paused, scopes `{}`, outbox open 0, open DLQ 0.
  - Storage breaker closed, not forced (auto).
  - `staff list` is `[]`.
  - `safety_cases`, `safety_hidden`, `safety_decisions` and `safety_reports` are all 0.
