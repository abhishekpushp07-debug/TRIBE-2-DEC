# Tribe 19w — Web mirror of reporting and the moderator console

- **Phase version:** phase-19w
- **Overall goal:** web reaches parity with Expo for Tribe 19. Members can report and see My reports, and staff can work the moderator console on desktop.
- **Starts from:** T19-C1 Released (`152d85c`). The backend is done and must not change.
- **Source of truth:** the Expo screens in `mobile/src/features/safety/`, from P1b and P3b, and the `/api/v1/reports*` and `/api/v1/safety/*` routes in `/api/openapi.json`.
- **Pockets, one commit each:**
  - **19w-a:** report and My reports (REQ-19w-1, REQ-19w-2).
  - **19w-b:** moderator console (REQ-19w-3 to REQ-19w-5).

## Functional requirements
- REQ-19w-1 [event] When a member opens More on `/u/:handle`, or on a Blocked accounts row, and taps Report, the system shall show the same report form as Expo: the categories, an optional note with a 500-character counter, and Submit with an Idempotency-Key.
  - After Submit it shows "Thanks. We got your report" with the receipt reference.
  - Any 422 or 429 shows the Expo copy for it.
- REQ-19w-2 [event] When a member opens Profile → My reports, the system shall list their receipts as Received, In review or Reviewed, with the date. It has loading, empty, error-with-Retry and Show more states, and never shows an outcome.
- REQ-19w-3 [event] When `GET /api/v1/safety/staff/me` answers 200, the system shall show Profile → Moderation. For a 404 it shows nothing and no error.
- REQ-19w-4 [event] When staff open Moderation, the system shall show:
  - the five queues with open count, oldest age, due-soon and past-due, plus Claim next and "Nothing waiting in your queues";
  - the case page: severity, a live countdown, categories with counts, notes, and the subject snapshot with the avatar held in memory only;
  - the actions, reasons, fields and lanes, taken only from the server's `vocab`. There are no mirrored constants (D-79).
  - Each action needs a reason, an optional note with a counter, and a confirm step. Release and automatic renewal behave as on Expo, and leaving the page releases the claim.
- REQ-19w-5 [unwanted] If an action answers `409 case_changed`, `409 subject_changed` or `409 restricted_by_policy`, then the system shall show the Expo message, reload the case and keep the chosen action, reason and note.
  - Any 404 shows "This case is no longer yours" and returns to the queues.
- REQ-19w-6 [always] The system shall use the Expo English and Hindi strings with no final `.` or `।`, put a `data-testid` on every control, and reuse the existing web API client and retry and idempotency helpers.
- REQ-19w-7 [always] The system shall change only `/app/frontend/**` and `docs/contracts/web-use.json`. The 9 T19 operations go into `uses`, because T19-C1 is Released, and `contract check` must give `[]`.
