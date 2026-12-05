# Tribe 19 — Journeys

Sign-in: `/app/memory/test_credentials.md`. Preview has no campus (D-64), so another member's card is already unavailable before any block; reports still work by handle. Staff are made only with `python -m modules.safety.ops staff grant` (the builder documents the exact command in `test_credentials.md`).

## H1 · Contract housekeeping
- **JRN-92** (H1)
  - steps: Run `python -m modules.platform_api.contract check`.
  - expected: No findings, and the 10 Tribe 18 operations are in mobile `uses`, not `unchecked`.

## P1 · Accept a safety report
- **JRN-93** (P1)
  - steps: A reports B's handle as `harassment` with a short note.
  - expected:
    - `201` with `receipt_id` starting `rpt_`, status `received` and a UTC `received_at`.
    - One report row exists. An IDs-only `moderation.report_received` event reaches the outbox, with no note text in it.
- **JRN-94** (P1, oracle)
  - steps: A reports an unknown handle, an erased member's handle, a closing member's handle and a member who blocked A.
  - expected:
    - Every answer is byte-identical in shape, status and headers to JRN-93's (apart from `receipt_id` and `received_at`), and the time difference is within Q-2.
    - None of them opens a case.
- **JRN-112** (P1-R1, oracle and resolution)
  - superseded: [JRN-94]
  - steps: A reports an unknown handle, an erased member's retired handle (synthetic erasure fixture), a closing member, a member hidden from A by audience, a member who blocked A, and a member A blocked.
  - expected:
    - Every answer is byte-identical in shape, status and headers to JRN-93's (apart from `receipt_id` and `received_at`), and the timing difference is within Q-2, with erased measured as its own class.
    - The unknown and erased reports are stored unresolved and never open a case.
    - The closing, hidden and both blocked reports are resolved to their subject (and open a case once P2 triage runs) (interpreted).
- **JRN-95** (P1, race)
  - steps: A sends the same report twice with the same Idempotency-Key, then once more with a new key, then the same key with a different body, then two overlapping identical requests. Meanwhile B blocks A.
  - expected:
    - Exactly one report is stored, and every repeat returns the same receipt.
    - The different body gets the T11 conflict problem.
    - Reporting still works after the block.
- **JRN-96** (P1, refusals)
  - steps: A reports themselves; reports kind `post`; sends a 501-character note; sends a note with a hidden character; sends 21 reports within an hour.
  - expected: `422 report_self`, `422 report_kind_unavailable`, `422` for both notes, and `429 report_limit` with `Retry-After` on the 21st.
- **JRN-97** (P1, Expo)
  - steps: A opens `/u/<B's handle>`, taps More → Report, picks a category, types a note and submits. A then opens Profile → My reports. A also reports from a row in Blocked accounts.
  - expected:
    - The sheet shows the categories and a character counter.
    - "Thanks. We got your report" shows with the receipt reference, in English and in Hindi.
    - My reports lists both receipts with status "Received" and the date, and nothing about the outcome.

## P2 · Triage
- **JRN-98** (P2)
  - steps: Three members report B (`spam`, then `harassment`, then `intimate_imagery`).
  - expected:
    - Exactly one open case for B.
    - Its severity ends at S0, and `due_at` equals the NCII report's `received_at` + 2 h (UTC).
    - Three version rows and `rev` 3.
- **JRN-99** (P2, flood)
  - steps: 500 reporters file 5,000 `spam` reports across many subjects, then 3 `intimate_imagery` reports arrive.
  - expected:
    - The queue view shows S3 with its open count and oldest age, and S0 with 3.
    - Report counts never changed any severity, and no case was closed or actioned automatically.
- **JRN-100** (P2, replay)
  - steps: Kill the triage worker after its durable write and before acknowledgement, at each write point. Resume.
  - expected: The same links, versions and counts as an uninterrupted run, with 0 duplicates.
- **JRN-101** (P2, clocks)
  - steps: Report one subject per category.
  - expected: Every `due_at` equals `received_at` + the table clock (2 h, 24 h, 36 h, 7 d). `ops safety queues` shows each queue with open count, oldest age, due-soon and past-due counts.

## P3a · Staff and actions
- **JRN-102** (P3a)
  - steps: A non-staff member calls every staff route. Then a moderator is granted, uses a route, is revoked, and calls again.
  - expected:
    - Every non-staff answer is byte-identical to an unknown route's canonical 404.
    - After revocation the very next call is a 404.
    - Grant and revoke each leave one IDs-only audit row.
- **JRN-103** (P3a, capacity)
  - steps: With JRN-99's flood queued, a moderator with all lanes taps Claim next four times.
  - expected: The first three claims are the S0 cases, earliest `due_at` first. Only then does an S3 case come.
- **JRN-104** (P3a)
  - steps: The claimant opens B's case.
  - expected:
    - It shows severity, categories with counts, due times, the notes and B's fields shared beyond Owner.
    - No reporter ID, handle or email appears. B's Owner-only fields are absent.
    - One access row is written.
- **JRN-105** (P3a)
  - steps: The claimant applies `hide_profile` with a reason. Then B's card, preview and avatar are requested by another member with a cached ETag and a pre-action read grant.
  - expected:
    - Each answer is the canonical unavailable 404, with 0 fields or bytes served.
    - B still sees their own profile.
    - The decision log has one row, `moderation.action_applied` (IDs only) is in the outbox, and every linked receipt now says "Reviewed".
- **JRN-106** (P3a, race)
  - steps: Two moderators act on one case at once, while B changes their avatar.
  - expected:
    - At most one action applies. The other gets `409 case_changed`.
    - An action prepared before B's edit gets `409 subject_changed` and applies nothing.
- **JRN-107** (P3a, precedence)
  - steps: A lead tries `unhide_profile` on a closing member's profile, and on a profile whose avatar is under a legal hold. A moderator applies `remove_avatar` on the held one.
  - expected:
    - The restore is refused with `409 restricted_by_policy`.
    - `remove_avatar` applies: reads stop at once, and the held ciphertext is kept by the T16 hold.
- **JRN-108** (P3a)
  - steps: Apply `dismiss`, `clear_fields` (reset the display name) and `escalate` on three cases.
  - expected:
    - Dismiss closes the case with no change to the profile.
    - The display name becomes "Tribe member", the profile rev increases, and the card shows it.
    - Escalate moves the case to the stricter lane, keeps it open and records the reason.

## P3b · Expo console
- **JRN-109** (P3b, Expo)
  - steps: A staff member opens Profile → Moderation, taps Claim next, reads the case, picks `hide_profile` with a reason and confirms.
  - expected:
    - Five queues show the open count and oldest age.
    - The case screen shows a live countdown to `due_at`.
    - After confirming, the case leaves the queue.
    - A non-staff member never sees the Moderation row.
- **JRN-110** (P3b, Expo, errors)
  - steps: Trigger `409 subject_changed` from the console. Then empty the queues and tap Claim next.
  - expected:
    - The message for the conflict shows, the case reloads and the chosen reason is kept.
    - "Nothing waiting in your queues" shows.

## Regression
- **JRN-111** (regression)
  - steps: Run all default suites, the perf profile at the cut, the gates, the harness and the Expo smoke tests.
  - expected: All pass. Block, mute, deletion and profile flows are unchanged on Expo and on web. Sign-in priority timings are unchanged.
