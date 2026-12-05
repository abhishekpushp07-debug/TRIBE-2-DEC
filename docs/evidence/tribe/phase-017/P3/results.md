# Tribe 17 P3 (CS-021): the avatar: results

REQ-95 to REQ-98 · JRN-74 to JRN-77 · Q-4, Q-5. Design notes are in `freeze.md` and in `modules/profile/avatar.py`.

## The flow
1. The client uploads the original through the T16 contract (purpose `avatar`: reserve, then PUT).
2. `POST /api/v1/profile/me/avatar {upload_id, profile_rev}` runs the sanitise step on the server:
   - `reads.plaintext` (breaker, GCM, digest);
   - Pillow `open`, then refusal above 4096 px a side or 25 MP **before** the pixels are decoded, with
     `DecompressionBombWarning` raised as an error;
   - the real format must match the declared type;
   - `exif_transpose`;
   - the ICC profile is converted to sRGB;
   - the pixels are copied into a fresh image, so no info, EXIF, XMP, ICC or comment travels;
   - WebP at most 1024 px;
   - `uploads.store_variant` (a fresh asset: path, data key, `variant: served`).
3. The original is revoked in a `finally`, whatever the outcome, so it is never served. P6 retention disposes of it.
4. One compare-and-set on `profile_rev` sets `fields.avatar.value`, bumps the epoch and emits `profile.changed`.
   The prior avatar is revoked only after that write commits.

**Problem codes:**

| Code | Status | When |
|---|---|---|
| `avatar_corrupt` | 422 | the file can't be decoded |
| `avatar_too_large_image` | 422 | a decompression bomb, or over the size limits |
| `avatar_type_mismatch` | 422 | the real format isn't the declared type |
| `avatar_upload_invalid` | 422 | not the owner's ready original |
| `storage_unavailable` | 503 | storage failed |
| `profile_conflict` | 409 | a stale `profile_rev` |

A failed variant is revoked.

**`DELETE /api/v1/profile/me/avatar?profile_rev=`** is a compare-and-set to `null`, then a revoke of the asset.

## Audience (REQ-98)
- The T16 hook moved into `modules/policy/media.py`. Storage asks `media.allowed` at every grant and every read.
- The `avatar` rule is the profile's: the asset must be the owner's **current** avatar, and `policy.decide` must
  allow the profile's `avatar` field. That field is Campus by default, and the owner can change its audience with
  PATCH.
- The policy-gate allowlist entries for `platform_storage/purposes.py` and `reads.py` are removed. The gate
  reports `{"findings": []}`.
- The card and `/me` return `avatar: {asset_id}`.

## Measurements (`measure.json`)

| | Must | Result |
|---|---|---|
| Q-4: 50 fixture images (JPEG, PNG, WebP; 64×4000 to 3000×2000; EXIF Make and Orientation, GPS IFD, XMP, ICC, JPEG comment) | 0 metadata in served | **0** (parser: the RIFF chunks are only `VP8 `/`VP8L`/`VP8X`/`ALPH`; Pillow `info` and `getexif()` are empty; a raw byte scan finds no `Exif`, `GPS`, `xmpmeta`, `ICCP`, `META_`) |
| Q-5: 100 swaps, 20 succeeding and 20 failing at each of fetch (storage), sanitise, store (storage) and swap (a concurrent rev bump) | 0 moments without a readable avatar, 0 invalid served | 420 checkpoints, **0** with no readable avatar, **0** where the current avatar wasn't a sanitised variant; afterwards exactly 1 ready avatar asset (every original and every failed or replaced variant revoked) |
| A 5 MB original (4.63 MB noise JPEG): upload, sanitise, variant, swap | measure | p50 387 ms, **p95 428 ms**, 12 runs, fake store, `upload` pool |

- `budgets.classify("/api/v1/profile/me/avatar") == "upload"`; the profile text routes stay `protected`.
- With a tripwire provider and the breaker forced open:
  - `PATCH /me`, `GET /me`, the preview and the card all return 200 without touching storage;
  - the avatar route fails fast with 503.

## Journeys, backend (`tests/test_t17_p3_avatar.py`)
- **JRN-74:** an EXIF orientation-6 JPEG with GPS, XMP, ICC and a comment is served as a 480×640 WebP (rotated)
  with no metadata. The original is revoked, and a grant for it is a 404.
- **JRN-75:** covered by the problem codes above. The prior avatar is untouched (Q-5).
- **JRN-76:**
  - A stranger's grant is a 404. A campus mate's (fixture) is 201, and the card shows `{asset_id}`.
  - After narrowing to Only me, the campus mate gets a 404 and the owner gets 201.
  - The denied 404 is byte-identical to an unknown asset's, after the path is substituted.
- **Remove:** a stale rev is a 409. Then 200, the asset is revoked, and its grant is a 404.

## Expo web journeys (the Expo preview app, not :3000)
Sign-in uses the real email-code screens, with the code planted as in P2.

| Screenshot | Shows |
|---|---|
| `jrn74-1-no-photo.jpeg` | Edit profile: the photo row with "No photo yet", the privacy note and Choose photo |
| `jrn74-2-photo-set.jpeg` | after choosing a JPEG with EXIF and GPS: "Photo updated" and the sanitised photo, rendered from an in-memory `data:image/webp;base64` URI |
| `jrn75-1-corrupt-keeps-photo.jpeg` | a corrupt file: "This image couldn't be read. Try another photo", and the current photo stays |
| `jrn74-3-profile-tab.jpeg` | the photo and name on the Profile tab |
| `jrn76-1-preview-guest-no-photo.jpeg` | Preview my card as a guest: the Campus photo is not shown, decided by the policy on the server |
| `jrn77-1-other-account-no-flash.jpeg` | sign out, then sign in as another account: ten samples over the first second show 0 images from the previous account, only the placeholder |

- **Permissions:** on web the picker is a file input and needs no permission. The native flow is built and untested
  on a device:
  - check the current permission;
  - give a short reason, then Continue, then the system prompt;
  - if blocked, offer Open Settings (`Linking.openSettings`);
  - the rest of the screen keeps working after a denial.
- **Upload progress:** shown as steps, "Uploading your photo" then "Checking and cleaning your photo", because
  fetch has no upload-progress events.

## Real storage writes: 3, each 1 MB or less
The original JPEG (11,596 B), its served variant (1,224 B) and the corrupt original (4,404 B). Everything bulk runs
on the fake store.

## Mobile checks
- `node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"`: 49 out of 49 pass.
  The new tests cover: the data URI against `Buffer` base64; avatar audience-only changes; photo problem codes;
  and the account-scoped avatar cache keys.
- `npx tsc --noEmit`: clean. `npx eslint`: 0 errors.

## Full suite (the supported way)
`861 passed, 6 skipped, 260 warnings in 872.71s (0:14:32)`, exit 0. The extra warnings are Pillow's
`DecompressionBombWarning` in the bomb tests.

## Preview and gates
- API contract `"findings": []`. Events gate `"findings": []`. Policy gate `{"findings": []}`, with the storage
  hook entries removed.
- `routes_digest` (live): `sha256:899895d9ab566845c4aaf74142f9aced5e26f7283a4c3e7dcd2a2d8b532c8b42`.
  - The change is exactly `POST` and `DELETE /api/v1/profile/me/avatar`.
  - The base without storage and profile is unchanged (`640c1631…7fed`).
  - P2 was `ca2dcfba…0f7a`.
- Harness `--profile read-only`: exit 0 (`run_20261205t031330z_fd70fb.json`).
- Events `ops status`: `paused` all false, `scopes` `{}`, every alarm false; open DLQ 0.
- Storage breaker: `closed`, not forced; every storage alarm false.
- Every migration is `completed`.
