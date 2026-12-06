# Tribe 20w — Web mirror of evidence, appeals and the legal view

- **Starts from:** T20-C1 Released (`85d7569`). The backend is done and must not change.
- **Source of truth:** the Expo screens from P1 (`00b15ed`, Show reporter notes), P2b (`f285ad2`, appeals) and P3b (`7fdf5ff`, the legal view), plus `/api/openapi.json`.
- **Pockets, one commit each:**
  - **20w-a:** member notices and appeals (REQ-20w-1, REQ-20w-2).
  - **20w-b:** console updates (REQ-20w-3 to REQ-20w-5).

## Functional requirements
- REQ-20w-1 [event] When a member opens Profile → Account notices, the system shall list each notice as Expo does: action, reason label, date, and "Appeal by" in IST.
  - Each notice has an Appeal form: a statement with a 1,000-character counter and an Idempotency-Key. A retry after a timeout or a 5xx reuses the same key.
  - It shows the status (Submitted, In review, Upheld, Reversed) with dates.
  - `409 appeal_window_closed` shows the Expo copy.
- REQ-20w-2 [event] When the member has a restrictive decision whose appeal window is open, or that is under appeal, the system shall show an inline notice on their own Profile that links to Account notices. It never overlays and stacks under the existing notices.
- REQ-20w-3 [event] When a claimant taps "Show reporter notes", the system shall make the purpose-`review` evidence read and keep the notes in memory only.
- REQ-20w-4 [event] When staff claim from lane A, the system shall show the appeal case page: the original decision, the snapshot, the statement, and Uphold or Reverse with a reason from the server vocab, an optional note and a confirm step.
  - Each 409 and 404 is handled as on the other case pages.
- REQ-20w-5 [event] When a legal lead opens a lane L case, the system shall show:
  - the instruction, the authority, the IST received and due times, and a live countdown;
  - inline 50% and 80% banners;
  - only the instructed action;
  - "Show the legal reference", which reads with purpose `legal` and keeps the result in memory only.
  - The queues page shows a top banner while any L or S0 case is past 80% (the server flag).
- REQ-20w-6 [always] The system shall use the Expo English and Hindi strings with no final `.` or `।`, put a `data-testid` on every control, and reuse the existing web client and helpers.
- REQ-20w-7 [always] The system shall change only `/app/frontend/**` and `docs/contracts/web-use.json`. The 5 T20 operations go into `uses`, and `contract check` must give `[]`.
