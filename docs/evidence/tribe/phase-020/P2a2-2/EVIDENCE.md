# T20 P2a2-2 · independent appeal review and the appeal decision (CS-137; REQ-170-REQ-173; JRN-120, JRN-121; Q-5, Q-7 legal; D-90)

Labels: **measured**, **inferred**, **guessed**. Numbers come from `measure.json`, written by the one suite run.

## Built
- **Independence (REQ-170):** `access.decide` refuses every purpose to a staff ID in the case's `excluded_staff`.
  Claim next and renew skip them too. So the original decider and anyone who decided, read or claimed the original
  case can't claim, renew, read, read evidence on or decide the appeal. Every refusal is the canonical 404.
- **Read:** `GET /api/v1/safety/appeals/{case_id}` (purpose `appeal_review`, live claimant) returns:
  - the original decision: action, reason code, date and the fields it cleared;
  - the evidence snapshot and the statement;
  - whether the profile changed since the decision;
  - the vocab from `policy.appeal_vocab()`.

  An access row is written before the answer.
- **Decide:** `POST /api/v1/safety/appeals/{case_id}/decisions` takes `uphold` or `reverse`, `reason_code`,
  `expected_rev` and an Idempotency-Key. It runs in `appeal_decisions.py`, intent first:
  - **Order:** intent (`kind: appeal` in `safety_decisions`, the decision log) → lock → idempotent effect → commit
    (closes the appeal with outcome, date and effect) → settle (unlocks the original case, decision `applied`).
  - **Write points:** `prepared`, `locked`, `effect`, `committed`, `unlocked`.
  - **Recovery:** `actions.reconcile_once` dispatches aged appeal intents to `appeal_decisions.complete`.
- **Effects:**
  - **`hide_profile`:** reversing it unhides. It deletes only the hidden row the original decision made, so a
    later hide stays in place.
  - **`clear_fields`:** a reversal restores the cleared values in one `profile.store.commit` (`writer=` the
    decision ID), but only while `profile_rev` is still the one the decision left. Otherwise it is recorded only.
    New clear decisions now keep the stored values they cleared (`cleared`); older ones fall back to the
    snapshot.
  - **`remove_avatar`:** recorded only.
- **REQ-172:** a reversal is refused with `409 restricted_by_policy` when:
  - the subject is under a legal hold (owner, avatar or evidence asset);
  - the original decision was a legal instruction (reason `legal`, or lane L);
  - the T19 unhide precedence applies (erased or closing).

  The appeal stays open and becomes `lead_only`. A moderator's claim is released, so only leads can claim, read or
  decide it.
- **No event** (D-90): no consumer needs one.

## Proofs (measured)
- **Q-5:** 200 attempts, 40 each of claim, renew, read, evidence and decide. They were made by the decider, a
  moderator who read the case and a lead who decided on it, half of them with a live claim forced onto the appeal.
  0 succeeded, and 0 answers differed from the canonical 404 bytes. The appeal stayed open with 0 access rows and
  0 decisions.
- **Crash:** 20 in-process kills at each of the 5 write points, recovered by a same-key retry or the reconciler,
  plus one real SIGKILL per point through the CLI.
  - 0 closed appeals without an applied decision, 0 applied without the effect and 0 duplicate effects.
  - Every SIGKILL exited with -9 and was reconciled to `applied` or `aborted`.
- **JRN-120:**
  - The decider gets nothing from claim next; another moderator claims, reads and reverses.
  - B is unhidden and the card is served again; B's notice shows Reversed with dates.
  - The decision log has the one reversal, and the original case is unlocked.
- **JRN-121:** reversing `clear_fields` before B's edit restores the headline (one profile revision). After B's
  edit it is recorded only, with no revision. Reversing `remove_avatar` is recorded only: the avatar stays empty and
  the asset stays revoked. An uphold shows Upheld.
- **Q-7 (legal):** a reversal under a legal hold is refused for a moderator and then for a lead, and the appeal goes
  to a lead. A reversal of a decision with reason `legal` is refused too. 0 legal restrictions were lifted.
