# T13-R1 freeze (written before any edit)

Base: P3 `59b7b4f`, accepted under D-47. One commit.

## Scope
- `backend/modules/identity/email_otp.py:117`: the provider-failure warning logs `mask_email(email)` (for example
  "d…@resend.dev"). It becomes the opaque attempt ID (the `identity_otp_requests` ObjectId) and the error class only.
- Sweep of every log call in `modules/identity`, `modules/integrations` and `modules/platform_events`. One more hit
  is fixed the same way: `google.py:72` logs `mask_email(email)` when an exchange finishes. It becomes the ticket's
  opaque record ID prefix.
- New test: `backend/tests/test_t13_r1_no_address_in_logs.py`. It fails if a log line contains `@`.

## Not touched
- Every answer, `mask_email` itself, and the `display` / `email_masked` API fields. Those are the account holder's
  own view, not logs.
- No routes, no UI. `routes_digest` is unchanged.
