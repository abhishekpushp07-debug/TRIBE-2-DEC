# Tribe 17w — Web mirror of the profile screens

- **Phase version:** phase-17w
- **Goal:** Bring the React web app (`/app/frontend/`) level with the Expo profile features from Tribe 17 (P2, P3 and R1), against the same backend. No backend change.
- **Starts from:** the web state after 12w, plus the T17 backend (commits `3c8bee2`, `12e1f01`, `af9158d`, `4b5a44e`).
- **Decisions:** D-57 (memory-only images), D-59, D-60 and D-61.

## Functional requirements
- REQ-17w-1 [event] When a signed-in user opens Profile, the system shall show the rows **Edit profile** and **Preview my card**, gated on the `profile.cards` flag exactly as the Expo app does.
- REQ-17w-2 [event] When the user opens **Edit profile**, the system shall offer:
  - display name, headline and pronouns;
  - an audience picker for each field (Only me / Your campus (after verification) / Public);
  - Public shown as unavailable with its reason while the user is not eligible, plus a confirm step for when they are.

  Save sends `profile_rev` and only the changed fields. Problem codes map to messages that never echo the value.
- REQ-17w-3 [unwanted] If a save gets 409 `profile_conflict`, then the system shall show a Reload prompt. After Reload, fields edited on this device keep the typed text and untouched fields take the server value.
- REQ-17w-4 [event] When the user opens **Preview my card**, the system shall offer a Guest / Campus member toggle and render the server's `GET /api/v1/profile/me/preview?as=…`.
- REQ-17w-5 [event] When the user picks a photo, the system shall:
  - upload it through `POST /api/v1/storage/uploads` and then `PUT /api/v1/storage/uploads/{id}` (purpose avatar);
  - call `POST /api/v1/profile/me/avatar {upload_id, profile_rev}`;
  - show stepped progress.

  Remove calls `DELETE /api/v1/profile/me/avatar?profile_rev=`. On any error the message says the current photo stays.
- REQ-17w-6 [always] The system shall fetch the avatar with a read grant in the `X-Read-Grant` header and show it from memory only (a blob or object URL that is revoked on unmount and on sign-out). No grant ever appears in a URL, and no image bytes go into localStorage, IndexedDB or the Cache API.
- REQ-17w-7 [always] The system shall support English and Hindi with the existing web i18n and the no-final-punctuation rule, give every control a `data-testid`, show loading, empty and error states, and reuse the existing web retry and idempotency client.
- REQ-17w-8 [event] When the user signs out or switches account, the system shall clear all profile data and avatar images.

## Boundaries
- REQ-17w-9 [always] The system shall change only `/app/frontend/`. The backend, `/app/mobile/` and the contracts stay unchanged. The existing web auth, devices, sign-in methods, T12 banners and the Tools link are unchanged.

## Quality
```
Q-1  Tag: Privacy.WebImageCache
     Scale: avatar bytes found in persistent browser storage, or grants found in URLs
     Meter: inspect storage plus network after the flows
     Must: 0
     Plan: 0
Q-2  Tag: Correctness.Conflict
     Scale: edits lost silently in the two-tab conflict
     Meter: 5 runs
     Must: 0
     Plan: 0
```
