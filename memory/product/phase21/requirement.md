# Tribe 21 — Abuse controls and revocation

- **Goal:**
  - Staff can apply **temporary, scoped friction** that has a review and an expiry, and is distinct from a ban.
  - Every publication path asks **one entitlement gate**.
  - Privacy revocations **deny at once** at the source, and spread to derived stores with **measured, observable lag**.
- **Cards:** `plan/tribe/pockets/tribe-021.md` (CS-139, CS-140, CS-141).
- **Owns:** a new `backend/modules/trust/`. `policy` changes go through the shared-contract rule.
- **Starts from:** T20-C1 (`85d7569`) plus 20w (`abe8f21`, `0b5b41f`).
- **Decisions:** D-16 (no AI), REQ-135 (counts never decide), D-98.
- **Pockets, one commit each:** H1 → H2 → P1 → P2 → P3 → P4, then the T21-C1 cut, then 21w.

## H1 · Housekeeping (D-97)
- REQ-186 [always] The system shall:
  - list the 5 T20 operations in mobile `uses`;
  - let the cut's tracked-tree drift check ignore only `.emergent/`. A test proves that any other drift still refuses;
  - trace the 68 storage residue objects, and record their origin and counts;
  - replace guessed synthetic-data filters with measured counts.

## H2 · Legal follow-ups (D-98)
- REQ-187 [always] The system shall send a legal case's allowed actions in the server vocab: only the action for the instruction. Expo removes its client-side mapping; web follows in 21w.
- REQ-188 [event] When `legal release` runs, the system shall close the legal case (one decision-log row), stop its escalations and remove it from the queues.

## P1 · Temporary restrictions (CS-139)
- REQ-189 [always] The system shall keep a capability registry, in which every write path declares a key: today `profile.edit`, `profile.avatar`, `safety.appeal`, `relationships.block_mute`; later posts, comments and chat.
  - One function, `trust.check(actor, capability)`, decides every write path.
  - `safety.report` is never restrictable, so reporting keeps its priority floor.
- REQ-190 [event] When a moderator applies `restrict_account` (capabilities, duration 24 h / 7 d / 30 d, reason, `expected_rev`), the system shall record a restriction with its expiry.
  - It uses the intent-first, crash-safe action flow.
  - It is reviewable, it can be lifted by a lead, and it ends by itself at expiry.
  - It never means a ban, a sign-out or erasure.
- REQ-191 [unwanted] If a restricted actor calls a restricted write path, then the system shall answer `403 restricted` with the capability and `until`, and change nothing. Reads are unaffected.
- REQ-192 [always] The system shall record abuse signals (report-limit hits, many blocks received in 24 h, rejected uploads) as `abuse_signals`, IDs only.
  - A sustained signal opens an S2 review case. It never restricts automatically.
  - An IP address is only a weak signal with a high ceiling, so a campus sharing one network address is never locked out.
- REQ-193 [event] When a restriction applies, ends or is lifted, the member shall see it in Account notices: capability, until, and reason. The member can appeal it the T20 way.

## P2 · Publication entitlement (CS-140)
- REQ-194 [always] The system shall decide every publication through `trust.entitlement(actor, action, audience, expected_rev)`. It checks identity state, campus or tribe scope, revision, block, moderation state and restrictions, and it fails closed.
  - Today the callers are profile field audience changes and the avatar publish. Future content registers here.
- REQ-195 [unwanted] If intent is unsafe or missing (for example an old client without audience fields), then the system shall default to least privilege (Owner) or answer a portable `403 publication_not_allowed` with a reason code.

## P3 · Revocation propagation (CS-141)
- REQ-196 [event] When an audience narrows, a block applies, a profile is hidden or a member is erased, the system shall append one entry to the revocation ledger and emit an IDs-only `trust.revoked` v1 event.
  - A `revocation_fanout` consumer invalidates registered derived stores: the projection, outstanding storage read grants, and cached card variants.
  - Canonical reads deny at once, whatever the consumer is doing.
- REQ-197 [always] The system shall measure revocation lag per consumer, from ledger to applied. It shows it in `ops status` and raises one scrubbed alarm when lag goes over 5 minutes. Authoritative routes stay safe while it lags.

## P4 · Expo
- REQ-198 [event] When staff open a case, the console shall offer `restrict_account` with a capability picker, a duration and a reason from the vocab. A lead can lift it.
- REQ-199 [event] When a restricted member opens a blocked write screen, the system shall show an inline notice with the capability and until, and a link to Account notices.

## Quality
```
Q-1 Correctness.RestrictionHonoured
    Scale: restricted writes that succeed across every write path
    Meter: 200 attempts
    Must: 0
Q-2 Fairness.SharedAddress
    Scale: genuine sign-ins refused when 200 accounts share one IP within 10 min
    Meter: one run
    Must: 0
Q-3 Privacy.RevocationDeny
    Scale: content served after a revocation commits, cold, warm, stale grant and ETag
    Meter: 200 races
    Must: 0
Q-4 Ops.RevocationLag
    Scale: p95 seconds from ledger to applied; whether the alarm fires with the consumer stalled for 6 min
    Meter: one run
    Must: under 10 s p95, and the alarm fires
Q-5 Speed.Check
    Scale: p95 ms added to a write by trust.check plus entitlement
    Meter: warm
    Must: under 20 ms
Q-6 Correctness.Replay
    Scale: duplicates after kill -9 between write and acknowledgement
    Meter: every point, 20 times
    Must: 0
```
