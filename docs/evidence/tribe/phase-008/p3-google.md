# Tribe 8 P3 · Google sign-in (REQ-11, REQ-12) [observed 2026-12-03 UTC]

- **Integration: Emergent-managed Google Auth.**
  - **Status:** the server exchange is WORKING against the real endpoint.
  - **Blocked for automation:** a complete sign-in needs a person with a real Google account, so the testing agent cannot drive it.
- **Checks on preview:**
  - **Bogus session:** `POST /api/v1/auth/google/exchange` with a bogus `session_id` → 400 "Google sign-in didn't finish. Try again." Emergent's session-data endpoint answered 404 for it, and nothing was written.
  - **Auth page:** it answers 302, the hand-off to Google.
- **Server-only exchange:**
  - The app sends only the one-time `session_id`. `modules/identity/google.py` calls Emergent's session-data endpoint through the Tribe 7 outbound client, as provider `google.signin`, with kill switch `integrations.google_signin`.
  - Emergent's own session token in the reply is discarded: never stored, returned or logged.
  - The identity is bound as `google:<id>` with the Google-verified email, and links to an existing account by that email (REQ-3).
- **Route:** `POST /api/v1/auth/google/exchange` is product API, in the schema, built with `CanaryRoute`, guarded by `identity.google`, and declared in `added_routes.py`.
- **Flags:** in preview, `identity.google` and `integrations.google_signin` are on with environment rules. `google.signin` is now `active` (Emergent-managed, holder Emergent).
- **Tests:** `modules/identity/tests/test_google.py`, with a fake Google injected only in tests.
  - A ticket is issued and only its digest is stored; Emergent's token is discarded.
  - An existing email account is recognised (no 18+ step).
  - Cancelled, failed, no-email and no-subject flows → 400, with 0 tickets and 0 accounts.
  - Kill switch → 400; flag off → 404.
- **Suite:** 287 passed. Harness read-only 0, break-control 2.
