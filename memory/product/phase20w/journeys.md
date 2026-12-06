# Tribe 20w — Journeys (desktop web, 1440×900)

Setup commands are in `/app/memory/test_credentials.md`: sign-in, staff, the legal grant, intake and release. Synthetic accounts only.

- **JRN-20w-1** (20w-a)
  - steps: Subject B's profile is hidden by a moderator. B opens Profile, then Account notices, appeals with a statement, and watches the status.
  - expected:
    - The inline notice links to Account notices.
    - The notice shows "Appeal by" in IST.
    - The counter works.
    - The status moves Submitted → In review → Reversed or Upheld.
    - Hindi works.
- **JRN-20w-2** (20w-a)
  - steps: Mock a timeout followed by a retry. Mock `409 appeal_window_closed`.
  - expected: The retry reuses the Idempotency-Key, and only one appeal exists. The 409 shows the Expo copy and keeps the typed statement.
- **JRN-20w-3** (20w-b)
  - steps: The claimant opens a report case and taps "Show reporter notes". A different moderator then claims the appeal from lane A and taps Reverse with a reason, then confirms.
  - expected:
    - The notes appear only after the tap.
    - The appeal page shows the decision, snapshot and statement.
    - After the reversal, B's notices show Reversed.
- **JRN-20w-4** (20w-b)
  - steps: A legal lead opens an L case received 150 minutes ago (via `legal intake`), opens the queues, and taps "Show the legal reference". Afterwards, run `legal release`.
  - expected:
    - The instruction, authority, IST times, countdown and 80% banner show.
    - The queues banner shows.
    - The reference appears only after the tap and is gone after a reload.
- **JRN-20w-5** (regression)
  - steps: Go through all existing web flows: sign-in, profile, block, mute, deletion, report, My reports, and the T19 console.
  - expected: Everything is unchanged and there are no console errors. `contract check` gives `[]`.
