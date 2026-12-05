# Tribe 17 P2 (CS-020): the student card, preview, and the Expo Edit and Preview screens: results

REQ-90 to REQ-94 · JRN-69 to JRN-73 · Q-2, Q-3, Q-6.

## Backend

**`GET /api/v1/profiles/{handle}/card`** (`profile.cards`, signed in, the `protected` budget)
- **Handle:** no account handle existed before this pocket, so the profile owns one. It is an opaque random
  `pf_<20 hex>` with a unique index (`profile.0002`). It never contains the email or the account id. A new profile
  gets it in its create write; an older profile gets it on its next `/me` read.
- **Body:** `{handle, fields}` with only the fields `policy.decide` allows now.
- **Headers:** `ETag` = sha256(profile_rev | policy_epoch | viewer class)[:32], where the viewer class is the
  allowed fields and the reason for each. Also `Cache-Control: private, no-cache` and `Vary: Authorization, Cookie`.
- **Revalidation:** an `If-None-Match` that equals the current tag gets a 304 with no body. Any other tag gets a
  fresh 200.
- **Signed in only:** Public is never eligible before Tribe 23, so a guest could see nothing anyway, and an open
  guest route would only be a handle-existence surface.
- **Preview ingress:** it rewrites `Cache-Control` to `no-store, no-cache, must-revalidate`, which is stricter.
  `:8001` sends `private, no-cache`.

**Unavailable answers (REQ-91, Q-3)**
- An unknown handle, all fields denied, blocked, muted, and a closed account (the T14 restriction watermark,
  fixture) all give the canonical T12 404 for that path.
- For one handle the bytes are identical across all five reasons. The unknown handle matches once the path is
  substituted.
- There is no ETag and no metadata (`cache-control: no-store`, as every 404).

**`GET /api/v1/profile/me/preview?as=guest|campus`** (REQ-94)
- The owner's card as the policy decides it for a synthetic guest, or for a synthetic active, verified member of
  the owner's campus. It is never decided in the app.
- Today, with the real providers, both answers are empty: there is no campus and no Public.
- With fixture providers: the guest sees the Public fields, and the campus member sees the Campus and Public fields.

**`/me`** now also carries `handle` and `public_eligible`. The app uses the latter to show Public as unavailable.

## Measurements (`measure.json`)

| | Must | Result |
|---|---|---|
| Q-2: 200 narrow-then-revalidate races (100 concurrent, 100 after the narrowing), viewer revalidates with the old ETag | the hidden field is never served | 0 served, every revalidation a 200 with a new ETag, no 304 of the old card |
| Q-3: five unavailable reasons | 0 byte differences | 1 distinct body, 0 differences, identical to the unknown-route 404 |
| Q-6: card read p95 | ≤ 150 ms | in-process 1.93 ms (200 reads); `:8001` 45.1 ms; live preview ingress 107 ms (`/auth/me` baseline through the same ingress 95 ms) |

A current ETag gets 304 with an empty body. A campus mate and a stranger get different ETags and different fields.

## Expo (`mobile/src/features/profile/`, plus the Profile tab rows)

**Edit profile**
- Three fields, each with an audience picker: Only me, Your campus (after verification), Public.
- Public shows as unavailable, with "Public opens after campus verification", while `public_eligible` is false.
  The confirm step ("Make this public", then "Yes, make it public" or "Keep it as it is") is built and runs once
  the account is eligible.
- Save sends the `profile_rev` last seen and only the changed fields. A field that ends up Public carries
  `public_assent`.
- Messages come from the problem codes (`messageKey`) and never echo a value.
- **On a 409:** a prompt next to Save says "This profile changed on another device. Reload to get the latest
  version, your typed text stays here".
- **Reload** takes the newer rev. A field this device changed keeps exactly what was typed. A field it did not touch
  takes the newer value, so the other device's edit is not overwritten either.

**Preview my card:** a Guest / Campus member toggle, rendered from the preview endpoint, with loading, empty and
error states.

**Shared behaviour**
- English and Hindi strings with no final punctuation.
- `Page` keeps the safe area and the T12 banner.
- Every control has a testID.
- Query keys carry the account id, and sign-out runs `queryClient.clear()` (T9-R1), so no stale profile data
  survives sign-out or an account switch.
- Calls go through the auth client: T11 retry, one Idempotency-Key per action, session refresh, T12 protocol.

## Expo web journeys
All screenshots below were taken on the Expo preview app (the Expo web preview URL root gave for this pocket), not
the :3000 web.

To sign in, the flow uses the real email-code screens. The code for a synthetic `delivered+…@resend.dev` address
is planted exactly as `request_code` stores it, through the preview database.

| Screenshot | Shows |
|---|---|
| `jrn71-1-edit-empty.jpeg` | the defaults: name Campus, the others Only me, Public unavailable with its reason |
| `jrn71-2-saved.jpeg` | name and headline saved, headline set to Campus; "Saved" |
| `jrn71-3-edit-hindi.jpeg`, `profile-tab-rows-hindi.jpeg` | the Hindi screen (a `hi-IN` browser) |
| `jrn71-4-validation-hindi.jpeg` | an email in the name gives "यहां लिंक और ईमेल पते नहीं डाल सकते"; the value is never echoed |
| `jrn72-1-preview-guest.jpeg`, `jrn72-2-preview-campus.jpeg` | the toggle; both empty with today's real providers (no campus, no Public) |
| `jrn73-1-conflict-prompt.jpeg` | device B saved pronouns; device A, which had typed a headline, gets the 409 prompt with its text still in the field |
| `jrn73-2-saved-after-reload.jpeg` | after Reload and Save: A's headline "Typed on device A, keep me too" **and** B's pronouns "they/them" are both kept |

The first JRN-73 run found that Reload kept A's untouched empty pronouns, which overwrote B's edit on the next
Save. `onReload` now takes the newer value for untouched fields. The rerun above, and the unit test, prove the fix.

## Mobile checks
- `node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"`: 45 out of 45 pass.
  That includes 5 new tests in `profile/__tests__/logic.test.mjs`: the changed fields, the 409 and Reload flow,
  problem codes to keys without values, Public availability, and the profile copy rule.
- `npx tsc --noEmit`: clean.
- `npx eslint app src`: 0 errors. The 2 warnings are the existing ones in the vendored `noble-ed25519.ts`.

## A platform fix found on preview: events with no subscriber left an empty `todo`
- **What happened:** after the first full suite, the preview events `ops status` showed `pending_age: true`
  (`pending_oldest_s` about 1,256).
- **Cause:** the relay wrote `todo: []` for `profile.changed`, which has no consumer. `dlq.check` alarms on any
  `todo`, and the consumer's own invariant is that `todo` exists only while it is non-empty (it removes the field
  when the last consumer finishes). `storage.asset_ready` has the same shape, but it never reached preview, because
  storage tests use the fake store.
- **Fix:** `platform_events/relay.py` writes no `todo` when there is no subscriber. `test_t16_p1_uploads` now
  asserts `"todo" not in ev`, and `test_t17_p1…jrn65` asserts no `todo` and `pending_oldest_s is None`.
- **Preview repair:** the 7 existing rows got `$unset todo` (`update_many({"todo": {"$size": 0}})`). After the
  repair and a backend restart every alarm is false.

## Full suite (the supported way)
- Before the relay fix: `850 passed, 6 skipped, 114 warnings in 798.89s (0:13:18)`, exit 0.
- After the fix: `850 passed, 6 skipped, 114 warnings in 802.77s (0:13:22)`, exit 0.

## Preview and gates
- API contract `"findings": []`. Events gate `"findings": []`. Policy gate `{"findings": []}`.
- `routes_digest` (live): `sha256:ca2dcfba3a28065cfa7cbf6bcaa0ce093de01fe6ec15a63a844e303d38cd0f7a`.
  - The change is exactly `GET /api/v1/profile/me/preview` and `GET /api/v1/profiles/{handle}/card`.
  - The base without storage and profile is still `640c1631…7fed`.
  - P1 was `f7ba757…5ce9`.
- **Schema ledger:**
  - **What happened:** the first backend restart ran `profile.0002` with a probe that lacked `sort`. That left the
    preview ledger row `running`.
  - **Recovery:** after the probe was fixed, the documented REQ-11 `schema resume profile.0002_index_records_handle`
    fenced the dead attempt and completed it.
  - **Now:** every migration is `completed`.
- Harness `--profile read-only`: exit 0 (`run_20261205t024445z_8717fd.json`, after the relay fix).
