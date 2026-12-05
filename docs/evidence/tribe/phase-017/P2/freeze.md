# Tribe 17 P2 (CS-020): freeze: what changed

Scope: REQ-90 to REQ-94, JRN-69 to JRN-73, Q-2, Q-3, Q-6. Backend plus Expo.

## Backend (`backend/modules/profile/`)
- `store.py`:
  - **New:** the opaque handle (`new_handle`, `ensure_handle`); `card` (only the allowed fields, plus the ETag);
    `etag`; `preview` (a synthetic guest or same-campus viewer).
  - **Closed state:** a closed account is the T14 restriction watermark, read through
    `platform_events.restrictions.watermarks`.
  - **Handle on the profile:** a new profile gets its handle in the create write.
- `routes.py`:
  - **New routes:** `GET /api/v1/profiles/{handle}/card` (on a new router, `cards`) and
    `GET /api/v1/profile/me/preview?as=guest|campus`.
  - **`/me` answer:** now also carries `handle` and `public_eligible`.
  - **Budget:** `/api/v1/profiles` is registered in the `protected` class.
- `migrations.py`: `profile.0002_index_records_handle` (unique, sparse).
- `server.py`: includes the `cards` router.
- `docs/contracts/openapi.json` gains the two routes. `tests/harness/added_routes.py` gains them too.

## Expo (`mobile/`)
- **New `src/features/profile/`:**
  - `logic.ts`: pure; drafts, changes, the 409 and Reload rules, problem code to message key;
  - `api.ts`: `getMe`, `saveMe`, `getPreview` through the auth client;
  - `rows.tsx`: the Profile tab rows, shown while `profile.cards` is on;
  - `edit-screen.tsx` and `preview-screen.tsx`;
  - `__tests__/logic.test.mjs`.
- **New entry routes:** `app/profile-edit.tsx` and `app/profile-preview.tsx`.
- **`app/profile.tsx`:** + `<ProfileRows />`.
- **`src/i18n/strings.ts`:** + 38 `profile.*` keys in English and Hindi, all in `requiredHindi`.
- **`src/features/auth/api.ts`:** one line. A path that starts with `/api/` is used as is; auth paths are unchanged.
  This lets the profile calls reuse the T11 retry, the Idempotency-Key, the session refresh and the T12 client
  protocol instead of a second client.

## Platform fix
- `backend/modules/platform_events/relay.py`: an event with no subscriber gets no `todo` (see results).

## Tests updated
- `tests/test_t16_p1_uploads.py`: `"todo" not in ev`.
- `tests/test_t17_p1_policy_profile.py`: its app includes the `cards` router; `/me` carries `handle` and
  `public_eligible`.
- `e1_tests/test_tscheck_t10_ledger_registry.py`: 26 migrations.
- The two regression e1 files: the new digest; the base digest without storage and profile is unchanged.
