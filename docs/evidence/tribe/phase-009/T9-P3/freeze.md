# Freeze · T9-P3

- **Baseline commit:** `078bd6f870ffc9ee5d38d70d2300415ff65320c8`
- **Frozen:** 2026-12-03T22:21:07Z

## Owned files
- `backend/modules/identity/*`
- `backend/tests/*`
- `docs/*`

## Dependencies
- (none)

## Shared contracts touched
- `email_otp.request_code/verify gain an optional scope (add:<session_id>); sign-in codes unchanged`
- accounts.resolve_or_create: a verified email matching any email_otp identity links to that account (REQ-22)
- `new API under /api/v1/auth/methods (flag identity.backup_email)`
- account field identities_version (missing = 0; CAS-fenced adds and removes)
- `tests/identity_sink.py gains add-code (preview + test addresses only)`

## Acceptance checks
- JRN-10, JRN-11, JRN-12 (Q-5, 50 rounds), JRN-13
- saved checks

## Rulings
- (none)

```json freeze
{
 "baseline": "078bd6f870ffc9ee5d38d70d2300415ff65320c8",
 "checks": [
  "JRN-10, JRN-11, JRN-12 (Q-5, 50 rounds), JRN-13",
  "saved checks"
 ],
 "contracts": [
  "email_otp.request_code/verify gain an optional scope (add:<session_id>); sign-in codes unchanged",
  "accounts.resolve_or_create: a verified email matching any email_otp identity links to that account (REQ-22)",
  "new API under /api/v1/auth/methods (flag identity.backup_email)",
  "account field identities_version (missing = 0; CAS-fenced adds and removes)",
  "tests/identity_sink.py gains add-code (preview + test addresses only)"
 ],
 "created_utc": "2026-12-03T22:21:07Z",
 "depends": [],
 "owns": [
  "backend/modules/identity/*",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T9-P3",
 "rulings": []
}
```
