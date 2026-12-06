# Tribe 20 — Journeys

Sign-in and staff grants: `/app/memory/test_credentials.md`. There are no campuses yet (D-64), so the campus and tribe scopes are proven with test fixtures. Legal cases are always synthetic.

## H1 and H2
- **JRN-113** (H1)
  - steps: Run `contract check`, then open a case as a `moderator`.
  - expected: Findings are `[]`, with T19 ops in mobile `uses`. The moderator's vocab offers `hide_profile`, and only a lead's offers `unhide_profile`.
- **JRN-114** (H2)
  - steps: Leave a test migration at `running` with an expired lease and run `recover`. Then try with a live lease, and on a completed migration.
  - expected: The first is recovered and resumes to `completed`, with one audit row. The other two are refused with no change.

## P1 · Evidence
- **JRN-115** (P1)
  - steps: The claimant opens a case, then taps "Show reporter notes" (purpose `review`).
  - expected: The case read has the note count but no text. The evidence read returns the notes and writes one access row with the purpose and kinds.
- **JRN-116** (P1, scope)
  - steps: A campus-scoped fixture staff member calls the case and evidence routes for a case from another campus, using its known ID. Then an unclaimed staff member, a wrong purpose, and a revoked grant with a cached answer.
  - expected: Each gets the canonical 404, with 0 content and identical bytes.
- **JRN-117** (P1)
  - steps: Apply `hide_profile` to a subject with a photo.
  - expected: The decision holds an evidence snapshot. The avatar revision has a `case_evidence` hold that expires at the appeal window end + 30 days.

## P2 · Appeals
- **JRN-118** (P2a)
  - steps: Subject B opens their notices after `hide_profile`.
  - expected: B sees the action, the reason label, the date and the window end. No reporter, count or note appears.
- **JRN-119** (P2a, race)
  - steps: B appeals twice with the same key, then with a different body, then with two overlapping requests, then retries the same key after the window closes, then sends a new appeal after the window closes.
  - expected:
    - Exactly 1 appeal is stored, and every repeat returns it.
    - The mismatched body gets the T11 conflict.
    - The new appeal after the close gets `409 appeal_window_closed`.
- **JRN-120** (P2a, independence)
  - steps: The original decider presses Claim next with only the appeal queued. Then a different moderator claims it and decides `reverse`.
  - expected:
    - The decider gets nothing.
    - The other moderator gets the appeal, B's profile is unhidden, and B sees Reversed.
    - The decision log has the reversal.
- **JRN-121** (P2a)
  - steps: Reverse a `clear_fields` decision before and after B edits their profile. Reverse a `remove_avatar` decision.
  - expected:
    - Before B's edit, the snapshot values come back.
    - After B's edit, the reversal is only recorded.
    - For the avatar, the reversal is recorded and no revision is revived.
- **JRN-122** (P2b, Expo)
  - steps: B opens Profile and sees the notice, opens Account notices, appeals with a statement, and sees the status. A second moderator opens the appeal case in the console and decides.
  - expected:
    - English and Hindi screens.
    - B sees Submitted, then In review, then Upheld or Reversed.
    - The appeal page shows the decision, the snapshot and the statement.

## P3 · Legal and emergency
- **JRN-123** (P3a)
  - steps: A legal lead runs `legal intake` for a court instruction, `restrict`, received 10:00 UTC. A member and a non-legal lead try the same.
  - expected:
    - The case is lane L with `due_at` 13:00 UTC, shown as 18:30 IST.
    - The member and the non-legal lead are refused.
    - One audit row.
- **JRN-124** (P3a, failover)
  - steps: On a short test clock, kill the active watcher before the 50% mark.
  - expected: The second watcher fires 50% and 80% within 60 s each. Each fires exactly once, and the alarm is scrubbed.
- **JRN-125** (P3a, no reopen)
  - steps: Apply the legal `restrict`. Then try appeal reversal, `unhide_profile`, a release rollback and an event replay. Then a legal lead runs `legal release`.
  - expected:
    - Every attempt before the release is refused, or has no effect.
    - Fresh card, avatar and evidence access are refused at once.
    - After `legal release`, unhide is allowed.
- **JRN-126** (P3b, Expo)
  - steps: A staff member opens the L case, and the queues while an S0 case is past 80%.
  - expected: The instruction, the received time and the countdown show, with the 80% banner. The instruction actions show only for a legal lead.

## Regression
- **JRN-127**
  - steps: Run all suites, the gates, the harness, the perf gate at the cut and the Expo smoke tests.
  - expected: All pass. T19 reporting, triage, claims and actions are unchanged on Expo and on web.
