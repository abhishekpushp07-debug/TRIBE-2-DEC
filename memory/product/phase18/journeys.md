# Tribe 18 — Journeys

## P1 · Block
- **JRN-79** (P1)
  - steps: A blocks B by handle.
  - expected:
    - A and B each get the canonical unavailable answer for the other's card and preview.
    - Each one's avatar grant for the other is a 404.
    - Both profile epochs bump.
    - `policy.relationship_changed` (IDs only) reaches the outbox.
- **JRN-80** (P1, race)
  - steps: B holds an avatar read grant and a card ETag for A. A blocks B, then B uses both.
  - expected: Both are refused, with 0 bytes or fields served.
- **JRN-81** (P1)
  - steps: B tries to find out whether they are blocked.
  - expected: Every answer is byte-identical to an unknown handle's.
- **JRN-82** (P1)
  - steps:
    1. A unblocks B.
    2. B tries to unblock A.
    3. A lists their blocked accounts.
  - expected:
    1. Normal policy is restored.
    2. B is refused.
    3. The list shows only the people A blocked.
- **JRN-83** (P1, Expo)
  - steps: A opens B's card (through a link to `/u/<handle>`), taps Block and confirms. A then opens Settings → Blocked accounts and taps Unblock.
  - expected:
    - The card becomes unavailable.
    - The list shows B, and Unblock restores the card.

## P2 · Mute
- **JRN-84** (P2)
  - steps: A mutes B for 8 h.
  - expected:
    - A's fixture feed and the final list filtering leave B out, even with an old cursor.
    - B's view of everything is unchanged.
    - B is never notified.
- **JRN-85** (P2, race)
  - steps: The mute expires, and the expiry evaluation runs repeatedly. Separately, A mutes B again.
  - expected:
    - After the expiry, B's items return.
    - Nothing re-applies the old mute.
    - The new mute replaces the old one.
- **JRN-86** (P2, Expo)
  - steps: From B's card, A mutes B for 7 days. A then opens Settings → Muted accounts and taps Unmute.
  - expected:
    - The list shows the time left.
    - Unmute works.

## P3 · Close and erase
- **JRN-87** (P3, Expo)
  - steps: Settings → Delete account → confirm by email code.
  - expected:
    - The grace period is shown.
    - Other sessions end.
    - The profile is hidden.
    - The member can cancel and their account is restored.
- **JRN-88** (P3)
  - steps: The grace period ends and the erase runs.
  - expected:
    - Sessions and identities are gone.
    - Assets are disposed (they can't be decrypted).
    - The profile is tombstoned.
    - The handle is retired (never reissued).
    - Sign-in with the old email creates a brand-new account with no old data.
- **JRN-89** (P3, race)
  - steps: After the erase, replay the old events, inject a delayed event, and restore an old profile document.
  - expected:
    - No pre-erasure field or byte is served.
    - The erasure register wins (Q-5).
- **JRN-90** (P3)
  - steps: Kill the erase at each stage, then resume.
  - expected:
    - It completes.
    - No stage repeats a side effect.
    - The case lists what was purged, retained-restricted and held.

## Regression
- **JRN-91** (regression)
  - steps: Run all suites, the gates, the harness and the Expo smoke tests.
  - expected: All pass, and the Tribe 17 profile and avatar flows are unchanged.
