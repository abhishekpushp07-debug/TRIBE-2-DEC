# Freeze · T11-R1

- **Baseline commit:** `d0dd38ecb96dc0c6a9854056ef025dfb0391662a`
- **Frozen:** 2026-12-04T07:15:23Z

## Owned files
- `backend/modules/identity/email_otp.py`
- `backend/tests/*`
- `docs/*`
- `memory/test_credentials.md`

## Dependencies
- (none)

## Shared contracts touched
- `Ruling 2 (REQ-15): per-IP email code-request ceiling 20 -> 300 per hour, keyed by the right-most trusted hop; per-address 5/h and wrong-code limits unchanged`
- Ruling 1: Tribe 9 cursor sunset stays 2027-01-31 (Tribe 9 cursors exist only on preview), recorded in T11-P2 evidence

## Acceptance checks
- `tests/test_t11_r1_campus_ceiling.py`
- identity + T9 + T11 suites

## Rulings
- `backend/modules/identity/tests/test_email_otp.py` · root (Ruling 2: scope is email_otp.py and the tests) · 2026-12-04T07:17:00Z · the Tribe 8 limit test hard-codes 20 per IP; it now reads MAX_PER_IP

```json freeze
{
 "baseline": "d0dd38ecb96dc0c6a9854056ef025dfb0391662a",
 "checks": [
  "tests/test_t11_r1_campus_ceiling.py",
  "identity + T9 + T11 suites"
 ],
 "contracts": [
  "Ruling 2 (REQ-15): per-IP email code-request ceiling 20 -> 300 per hour, keyed by the right-most trusted hop; per-address 5/h and wrong-code limits unchanged",
  "Ruling 1: Tribe 9 cursor sunset stays 2027-01-31 (Tribe 9 cursors exist only on preview), recorded in T11-P2 evidence"
 ],
 "created_utc": "2026-12-04T07:15:23Z",
 "depends": [],
 "owns": [
  "backend/modules/identity/email_otp.py",
  "backend/tests/*",
  "docs/*",
  "memory/test_credentials.md"
 ],
 "pocket": "T11-R1",
 "rulings": [
  {
   "at": "2026-12-04T07:17:00Z",
   "by": "root (Ruling 2: scope is email_otp.py and the tests)",
   "file": "backend/modules/identity/tests/test_email_otp.py",
   "reason": "the Tribe 8 limit test hard-codes 20 per IP; it now reads MAX_PER_IP"
  }
 ]
}
```
