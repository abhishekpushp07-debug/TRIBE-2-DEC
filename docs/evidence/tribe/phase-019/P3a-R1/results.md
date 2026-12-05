# Tribe 19 · P3a-R1: crash-safe moderation actions (D-77; REQ-146, REQ-147)

Every claim here is labelled **measured** (run and seen), **inferred** (reasoned from code or results) or
**guessed**.

## The gap (from P3a-2)
One action wrote three things in sequence: the case, then the decision row, then (before both) the subject effect. A
crash between them could leave:
- a closed case with no decision row, or
- a closed case whose effect never happened.

## The fix (`backend/modules/safety/actions.py`)
1. **Intent first.** After the request-time checks (claim, `expected_rev`, `expected_profile_rev`, restore
   restriction), the decision row is inserted as `prepared`.
   - Its ID is deterministic: `dec_` plus a hash of the case ID, case rev, staff ID and Idempotency-Key.
   - The key itself is stored only as a separate `key_hash`.
   - The row holds everything a resume needs: action, reason code, note, expected profile rev, lane or fields, the
     avatar `asset_id` for `remove_avatar`, and `was_hidden` for `unhide_profile`.
2. **Lock under the claim.** One compare-and-set on the case (rev, open, live claim by this staff, no lock) sets
   `acting.decision`.
   - A loser marks its intent `aborted` (`case_changed`).
   - The lock has no timer; P3a-2's 30 s lock is gone. Only a commit or an abort releases it.
3. **Effect, idempotent and guarded.**
   - **Profile writes** (`clear_fields`; the profile half of `remove_avatar`) go through `profile.store.commit(...,
     writer=<decision id>)`. In the same write, this adds the ID to `moderation_writes` (the last 20). That list
     appears in no view and no event.
     - A resume checks `profile.store.written_by(doc, id)`.
     - Its own write already in: done.
     - Otherwise, if the profile rev is still the expected one: write.
     - Else: stale, so abort.
   - **Avatar revoke:** `profile.avatar.remove_avatar(..., writer=, revoke=False)` then `platform_storage.reads.revoke`
     on the recorded asset. That revoke is a no-op once the asset is revoked (its T16 state guard).
   - **Hide:** an `upsert` of the `safety_hidden` row, tagged with the decision. **Unhide:** a delete, a no-op when
     already gone.
4. **Commit.** One compare-and-set on the case (only if `acting.decision` is this decision). In the same pipeline
   update it:
   - bumps `rev`;
   - closes the case or escalates it;
   - sets `decision_id` and `decision`;
   - releases the lock;
   - appends the IDs-only `moderation.action_applied` v1 event (`producer.with_event`, the T13 manner).
5. **Settle.** On close, the linked reports become `reviewed`. Then the decision becomes `applied` with
   `{state: "prepared"}` in the filter, so an `aborted` intent can never become `applied` (no retroactive edit).
6. **Same-key retry.** A retry finds its intent by the computed ID, the case's `acting.decision` or its
   `decision_id`, matching staff and key hash. It resumes instead of starting a second action.
   - An `applied` intent returns its stored result.
   - An `aborted` intent returns its 409.
7. **Reconciler:** `actions.reconcile_once`, the new worker kind `safety_actions`.
   - **Lease and gating:** it has its own lease slot. In the worker it runs every 30 s, only while the workers flag
     and `safety.triage` are on (the triage gating). It is paused with `ops pause safety_actions`.
   - **What it handles:** `prepared` intents older than the claim TTL (15 min).
     - **Committed** (`case.decision_id` is it): settle.
     - **Still locked by it:** re-check the restore restriction for `unhide_profile`, then effect, commit and settle.
       A subject that changed when its own write is not in gives `aborted` (`subject_changed`).
     - **Not locked** (killed before the lock): `aborted` (`not_locked`).
   - **Abort order:** an abort first undoes a hide (only the row tagged with this decision) or an unhide (only if it
     had been hidden). Then it releases the lock, then marks the intent. Profile actions abort only when their own
     write is not in, so there is nothing of theirs to undo.
   - **Reasons** are IDs-only codes.
   - **Idle** (nothing old enough, or paused): it only reads, and takes no lease.
8. **Migration `safety.0008_index_decisions_prepared`:** a partial index on `(state, at)` for `state: "prepared"`.
   The ledger goes 39 → 40. On preview all 40 are `completed` (measured); nothing got stuck and the ledger was not
   edited.
9. **CLI for the crash proofs:** `python -m modules.safety.actions --db <test db> ... --crash-at <point>`, refused
   unless `DB_NAME` is that test database. Write points: `prepared`, `locked`, `effect_profile`, `effect`,
   `committed`, `reviewed`.

## Proofs (measured; `backend/tests/test_t19_p3ar1_crash.py`, 3 tests, one loop and one client each; `measure.json`)
- **In-process kills: 20 at each of the 6 write points, 120 in all.**
  - **Mix:** each point cycles the actions that reach it: hide, unhide, clear_fields, remove_avatar on a fresh member
    with a photo, dismiss, escalate.
  - **Recovery:** half the rounds resume by retrying with the same key, half by `reconcile_once`.
  - **Checks after each round:**
    - the decision state and the case `decision_id` agree;
    - the lock is released;
    - there is exactly 1 event if applied, 0 if aborted;
    - the effect is present if applied (hidden row, unhide, cleared headline, avatar cleared and asset revoked,
      escalation, receipts reviewed);
    - nothing is left if aborted (no profile write, no hide row of its own);
    - a second reconciler pass finds nothing.
  - **Results:**
    - **0** closed cases without an `applied` decision;
    - **0** `applied` decisions without their effect;
    - **0** duplicate effects (every applied profile action is exactly +1 profile rev) or events;
    - **0** locks left and **0** `prepared` left.
  - **Outcomes:** 100 applied, 20 aborted. The aborted ones are the kills at `prepared`, before the lock, which are
    aborted as `not_locked` by design.
- **Real SIGKILL** at each of the 6 write points: the CLI applying `remove_avatar` on a fresh member, then the
  reconciler.
  - Every process exited with -9 and left the intent `prepared`.
  - At `prepared`, the reconciler aborted it.
  - At `locked`, `effect_profile`, `effect`, `committed` and `reviewed`, it completed it to `applied`.
  - The same invariants held, with 0 violations.
- **No retroactive edit:**
  - A clear killed after the lock, followed by an author edit, is aborted (`subject_changed`).
  - A same-key retry returns 409 `subject_changed`.
  - A late `_settle` call leaves it `aborted`.
  - The case stays open and unlocked, with no `decision_id`.
- **Idle reads only:** with nothing prepared, the pass is `{}` and the lease table is unchanged. Intents younger than
  the claim TTL are left alone.
- **Paused:** the pass returns `{paused: 1}`.

## Q-7 / Q-8 rerun (measured, `test_t19_p3a2_actions.py` on this tree; copied into `measure.json`)
- **Q-7:** 200 races. **0 applied twice, 0 applied to a changed subject**; 136 applied.
- **Q-8:** 600 uses after the action, **0 served**.
- **Q-4:** 0 reporter IDs found; 0 note text in events and logs.
- **One test change (deviation):** the first full run had 0/0 on Q-7 but only 12 applied, below the test's liveness
  floor of at least 20.
  - **Cause:** every action, dismiss included, now re-checks the subject rev at the effect step (D-77: stale subject
    means abort), and the action path has 2 more writes.
  - **Fix:** I widened the author-edit stagger in `edit()` from 0–14 ms to 0–42 ms, so the edit still lands before,
    between and after the steps. The floor and the Must are unchanged.

## Checks on the final tree (measured)
- **Full suite:** `959 passed, 6 skipped` (1041 s), which is 956 plus the 3 new tests. I restored the phase-018 and
  phase-019 `measure.json` files the suite rewrote.
- **Gates:** contract `[]`; events `True []`; policy `[]`. One events-gate finding during development was fixed before
  the suite: `actions.py` read `events_control` directly, and now uses `platform_events.ops.paused`.
- **Read-only harness:** exit 0, hygiene clean (567 files). The 1 "test failure" in its summary is the deliberate
  control.
- **Preview:**
  - Ledger: 40 migrations, all `completed`; nothing stuck and no hand edits.
  - No worker paused (`safety_actions` is listed and unpaused), scopes `{}`, outbox open 0, open DLQ 0.
  - Breaker closed, not forced.
  - `staff list` is `[]`.
  - The safety collections are all 0.
- **Pins updated:** lease slots and the known-kind list (`test_t13_p3_leases`, `t13_jrn2`, `t13_jrn8`); ledger count
  39 → 40 (`t10_ledger_registry`).
