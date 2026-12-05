# Tribe 17 P3 (CS-021): freeze: what changed

Scope: REQ-95 to REQ-98, JRN-74 to JRN-77, Q-4, Q-5. Backend plus Expo.

## Backend
- **New `modules/profile/avatar.py`:**
  - `sanitise` (Pillow: bomb limits, type check, EXIF orientation, sRGB, pixels-only copy, WebP at most 1024 px);
  - `set_avatar` (fetch, sanitise, store the variant, compare-and-set swap, revoke the original and then the
    prior avatar);
  - `remove_avatar`;
  - `avatar_rule`, registered as the policy's media rule for `avatar`;
  - `CHECKPOINT` (tests only).
- **New `modules/policy/media.py`:** the T16 purpose audience hook moved into the policy (`register`, `allowed`).
  A purpose with no rule is denied.
- **`modules/profile/store.py`:**
  - `avatar` is a fourth field, default Campus. Its value is the served asset id, and the API shows it as
    `{asset_id}`.
  - PATCH may change the avatar's audience; a value is refused with `avatar_via_upload`.
  - The card omits unset fields.
- **`modules/profile/routes.py`:**
  - `POST /api/v1/profile/me/avatar {upload_id, profile_rev}` and `DELETE /api/v1/profile/me/avatar?profile_rev=`.
  - Both use T11 idempotency.
  - Both use the `upload` budget class (registered before the profile prefix, so first match wins) and the storage
    breaker gate.
- **`modules/platform_storage/`:**
  - `purposes.py`: `AUDIENCE` and `owner_only` removed.
  - `reads.py`: uses `policy.media.allowed`; new `plaintext` (the server's own read, with the breaker, GCM and the
    digest).
  - `uploads.py`: new `store_variant` (a fresh asset, `variant: served`, `source`) and `original`.
- **`docs/contracts/policy_allowlist.json`:** the `platform_storage/purposes.py` and `platform_storage/reads.py`
  entries removed.
- **Contracts:** `docs/contracts/openapi.json` gains the avatar routes, and so does `tests/harness/added_routes.py`.

## Dependencies
- `backend/requirements.txt`: + `pillow==13.0.0`. It was already installed in the environment but not listed,
  so production would not have had it.

## Expo
- **New:**
  - `src/features/profile/photo-row.tsx` (the picker with the permission flow, the upload steps, the result,
    Remove);
  - `avatar-image.tsx` (memory-only: grant header, then bytes, then a data URI, `cachePolicy="none"`);
  - `api-keys.mjs`.
- **`api.ts`:** `uploadAvatar`, `removeAvatar`, `avatarBytes`.
- **`logic.ts`:**
  - `avatar` is in `FIELDS` for its audience; `TEXT_FIELDS` for the inputs;
  - `avatarId`, `dataUri`, `photoMessageKey`, `PhotoStep`.
- **The screens:** the edit screen gets the photo row, the preview gets the photo, and the Profile tab rows get the
  photo and name.
- **`src/features/auth/api.ts` and `session.ts`:** `call` and `authed` take an optional `raw` (a byte body or a
  byte answer, plus extra headers) and the `PUT` method. Nothing else changes.
- **Strings and config:**
  - `src/i18n/strings.ts`: + 21 keys (English and Hindi).
  - `app.json`: the `expo-image-picker` plugin (photos permission text; camera and microphone off).
  - `package.json`: `expo-image-picker@58.0.10` (`yarn expo install`).

## Tests
- **New:** `tests/test_t17_p3_avatar.py`, plus 4 mobile tests.
- **`tests/test_t16_p2_reads.py`:** its `rd` fixture installs the T16 owner-only rule for the T16 contract tests.
- **`tests/test_t16_p5_breaker.py`:** `ALLOWED` gains `profile/avatar.py` and `profile/routes.py`, with a runtime
  tripwire test in P3.
- **`tests/test_t17_p1_policy_profile.py`:** `/me` now has `avatar`.
- **The two regression e1 files:** the new digest.
