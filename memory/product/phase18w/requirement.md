# Tribe 18w — Web mirror of block, mute and account deletion

- **Phase version:** phase-18w
- **Goal:** Bring the React web app (`/app/frontend`) level with the Tribe 18 Expo features:
  - P1: block
  - P2: mute
  - P3c: Delete account, plus R2 (the inline pending banner)

  The backend does not change.

## Functional requirements
- REQ-18w-1 [event] When a member opens `/u/:handle`, the system shall render the card endpoint.
  - It has a More menu with Block (confirm with the same explanation as Expo) and Mute (8 hours, 7 days, 30 days or until unmuted), or Unmute.
  - The whole page is gated on `relationships.blocks` and `relationships.mutes`.
- REQ-18w-2 [event] When a member opens Profile, the system shall show Blocked accounts and Muted accounts lists, with Unblock and Unmute, time left, and loading, empty and error states, plus "Show more" for the cursor.
- REQ-18w-3 [event] When a member opens Profile → Delete account (gated on `identity.erasure`), the system shall:
  - show the same explanation as Expo;
  - request without a code when the server allows it, otherwise show the code step;
  - show the pending date and Cancel (`DELETE ?rev=`), with a 409 giving "Deletion has already started".
- REQ-18w-4 [state] While a deletion is pending, the system shall show an inline top banner with Cancel that never covers content, stacked under the T12 banner when both apply. A sign-in never cancels.
- REQ-18w-5 [unwanted] If a 401 arrives after erasing starts, then the system shall sign out to Welcome and clear all state and images.
- REQ-18w-6 [always] The system shall support English and Hindi, follow the no-final-punctuation rule, give every control a data-testid, and reuse the web retry/idempotency client.
- REQ-18w-7 [always] The system shall change only `/app/frontend` and `docs/contracts/web-use.json`.
  - T18-C1 is now the Released N-1 contract, so the 10 Tribe 18 routes go straight into `uses` and must pass `python -m modules.platform_api.contract check` with `[]` (interpreted: replaces the earlier "under `unchecked`").

## Pockets (D-71), one commit each
- **18w-a:** REQ-18w-1, REQ-18w-2 (block and mute). Journeys JRN-18w-1, JRN-18w-2, JRN-18w-4.
- **18w-b:** REQ-18w-3 to REQ-18w-5 (Delete account and the inline banner). Journeys JRN-18w-3, JRN-18w-5, JRN-18w-4.
- REQ-18w-6 and REQ-18w-7 apply to both.

## Journeys
- **JRN-18w-1:** Block from `/u/:handle`.
  - The card becomes unavailable and the person shows in Blocked accounts.
  - Unblock removes them from the list.
- **JRN-18w-2:** Mute for 7 days.
  - Muted accounts shows the time left.
  - Unmute empties the list.
- **JRN-18w-3:** Delete account: request, then pending, then cancel.
  - The banner is inline and covers nothing.
  - A sign-in during grace sends no DELETE.
- **JRN-18w-4:** Regression. Web sign-in, profile, photo, devices, methods, banners and the Tools link are unchanged.
