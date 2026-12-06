# Tribe 19w — Journeys (desktop web, 1440×900)

Sign-in and the staff grant and revoke commands are in `/app/memory/test_credentials.md`. Preview has no campus (D-64), so another member's card is already unavailable. Reporting works by handle.

- **JRN-19w-1** (19w-a)
  - steps: A opens `/u/<B's handle>` → More → Report, picks `harassment`, types a note and submits. A also reports from a row in Blocked accounts, then opens Profile → My reports.
  - expected:
    - The form shows the categories and the counter.
    - The thanks message shows the receipt reference.
    - My reports lists both receipts as Received with the date.
    - Hindi works.
- **JRN-19w-2** (19w-a)
  - steps: A reports themselves (via a crafted request in a unit test) and sends 21 reports in an hour (mocked 429).
  - expected: The Expo copy shows for `report_self` and `report_limit`, and nothing is lost from the form.
- **JRN-19w-3** (19w-b)
  - steps: A non-staff member opens Profile. A staff member opens Profile → Moderation, taps Claim next, reads the case, picks `hide_profile` with a reason and confirms.
  - expected:
    - The non-staff member sees no Moderation row.
    - The queues show the five lanes.
    - The case page shows a live countdown and server-sent reasons only.
    - After confirming, the case leaves the queue. The reporter's My reports shows Reviewed.
- **JRN-19w-4** (19w-b)
  - steps: Trigger `409 subject_changed` (B edits their profile while the case is open). Then revoke the staff grant while the case page is open. Then empty the queues and tap Claim next.
  - expected:
    - The conflict message shows and the reason is kept.
    - After the revoke: "This case is no longer yours", back on the queues.
    - "Nothing waiting in your queues" shows.
- **JRN-19w-5** (regression)
  - steps: Sign in, Profile edit, photo, Devices, methods, block, mute, Delete account and its banner, the T12 banners, Tools.
  - expected: Everything is unchanged, with no console errors. `contract check` gives `[]`.
