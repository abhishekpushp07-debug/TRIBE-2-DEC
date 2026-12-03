# Tribe 8 P2 · Email one-time code (REQ-7..10, REQ-21) [observed 2026-12-03 UTC]

- **Integration: Emergent-managed email (Resend). Status: WORKING from preview.**
  - **Direct check:** a template send to the playbook's test inbox (`d…@resend.dev`, masked) returned 202.
  - **Through the product API:** `POST /api/v1/auth/email/request` for the same test inbox returned `200 {"status":"sent","expires_in":600}` on the public preview URL.
  - **Logs:** the backend logs contain 0 occurrences of the address or the code.
  - **Configuration:** `EMERGENT_EMAIL_KEY`, `EMAIL_FROM_NAME=Tribe` and the generated `IDENTITY_OTP_PEPPER` were added to the gitignored backend `.env`. Their values are not recorded.
- **Routes:** `POST /api/v1/auth/email/request` and `POST /api/v1/auth/email/verify` are product API, in the schema, built with `CanaryRoute`, guarded by `identity.email_otp`, and declared in `added_routes.py`.
- **Flags:** `identity.email_otp`, `identity.google` (registry v4). In preview, `identity.email_otp` and `integrations.emergent_email` are set on with environment rules by the flag tool. `emergent.email` is now `active`.
- **Tests:** `modules/identity/tests/test_email_otp.py`, using a fake mail sink injected only in the test.
  - The code reaches the sink and appears in no database document, response or log.
  - Wrong code → 400. The right code → `verified` with an opaque ticket, of which only the digest is stored. Reuse → 400.
  - Known and unknown emails get identical answers.
  - Limits: 5 per email gives a 429 with `Retry-After`; 20 per address gives a 429; 5 wrong codes lock it, even against the right code.
  - A send failure → 503 "We couldn't send the code. Try again in a minute.", with no code kept.
  - Flag off → 404.
- **Suite:** 283 passed. Harness read-only 0, break-control 2.
