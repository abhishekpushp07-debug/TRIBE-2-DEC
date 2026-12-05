# Web iteration 5 (phase-17w): Tribe 17 profile features (mirrors mobile features/profile, up to 4b5a44e)

## Built (frontend only; backend, mobile, contracts unchanged)
- **`features/auth/api.js` `call()`:** a path starting with `/api/` is used as is (else it is an auth route). `opts.raw` sends bytes (`{ body, contentType, headers }`) or reads them (`{ bytes: true }` → Blob). This is the same client as before (T11 retry and keys, refresh, T12 protocol); there is no second HTTP client.
- **`features/profile/`:**
  - `logic.js`: a line-for-line copy of `logic.ts`.
  - `api.js`: getMe, saveMe (`expected_rev` = profile_rev), getPreview, uploadAvatar (reserve → PUT with `x-upload-grant` → avatar POST), removeAvatar, avatarBlob (read-grant → media with `x-read-grant`).
  - `avatar.jsx`: blobs in a module Map keyed by account and asset; one object URL per mounted image, revoked on unmount; `onLeave` clears the Map and revokes every live URL.
  - `rows.jsx`: Profile → photo, name, Edit profile and Preview my card, while `profile.cards` is on.
  - `edit.jsx`: three fields with an audience each, the Public confirm step (disabled with its reason while not eligible), save, the 409 prompt and Reload merge, and the photo row.
  - `photo.jsx`: a hidden file input (jpeg/png/webp) behind "Choose photo", the uploading and checking steps, and Remove.
  - `preview.jsx`: the Guest / Campus member toggle and Chip.
- **Wiring:** routes `/profile-edit` and `/profile-preview` (the Expo route names); `ProfileRows` sits above `AccountSection` on Profile.
- **Tests:** `scripts/__tests__/profile.test.mjs` (5 tests) checks logic parity with mobile, every key in en and hi, no final period, and the string keys and test IDs per screen pair. Native permission keys are excluded. In total, 29 pass.
- **`client-build.test.mjs`:** the `web-use.json` equality now skips `/api/...` paths, because the contracts stay unchanged in 17w. `web-use.json` does not declare the profile and storage routes yet.

## Deviations / notes
- The PATCH body field is `expected_rev` (the contract), carrying profile_rev; the brief said "PATCH with profile_rev".
- The Public confirm step is mirrored from Expo. It is never reachable while `public_eligible` is false, which is everyone until verification.
- The preview shows no fields for either viewer while the account isn't campus-verified. That is the server's policy; the web renders the empty state.
- Evidence is in `docs/evidence/tribe/phase-017w/`. 2 sink codes and 2 real uploads were used. The MOCKED storage re-check and the JRN-6 rerun used a product ticket (deleted afterwards).
- **Harness lessons:**
  - React may swap only a `data-testid` attribute; a MutationObserver needs `attributes: true` to see it.
  - Viewport screenshots miss rows lower on the page; scroll into view first.
  - Profile-preview checks depend on verification state.
