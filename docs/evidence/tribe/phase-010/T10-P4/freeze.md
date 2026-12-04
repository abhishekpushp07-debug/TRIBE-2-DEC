# Freeze · T10-P4

- **Baseline commit:** `a7cc980e9cbe7253d516c406cf21261d2b6a5ca8`
- **Frozen:** 2026-12-04T06:03:51Z

## Owned files
- `backend/modules/identity/accounts.py`
- `backend/modules/identity/actor.py`
- `backend/modules/identity/devices.py`
- `backend/modules/identity/security.py`
- `backend/modules/identity/sessions.py`
- `backend/modules/platform_schema/*`
- `backend/tests/*`
- `docs/*`

## Dependencies
- (none)

## Shared contracts touched
- one enum registry: security_state, age_state, device, provider, token_kind
- unknown values read as the most restrictive meaning (locked; 18+ not confirmed; provider can't sign in; device unknown) and are logged by field and value name only
- writers refuse values outside the registry
- OpenAPI additive against T9-C1

## Acceptance checks
- `tests/test_t10_p4_enums.py`
- `JRN-9 / Q-5 fixtures per enum`
- JRN-10 OpenAPI diff + differential reads old vs new incl. restored dump
- JRN-3 mixed again
- regressions + harness

## Rulings
- (none)

```json freeze
{
 "baseline": "a7cc980e9cbe7253d516c406cf21261d2b6a5ca8",
 "checks": [
  "tests/test_t10_p4_enums.py",
  "JRN-9 / Q-5 fixtures per enum",
  "JRN-10 OpenAPI diff + differential reads old vs new incl. restored dump",
  "JRN-3 mixed again",
  "regressions + harness"
 ],
 "contracts": [
  "one enum registry: security_state, age_state, device, provider, token_kind",
  "unknown values read as the most restrictive meaning (locked; 18+ not confirmed; provider can't sign in; device unknown) and are logged by field and value name only",
  "writers refuse values outside the registry",
  "OpenAPI additive against T9-C1"
 ],
 "created_utc": "2026-12-04T06:03:51Z",
 "depends": [],
 "owns": [
  "backend/modules/identity/accounts.py",
  "backend/modules/identity/actor.py",
  "backend/modules/identity/devices.py",
  "backend/modules/identity/security.py",
  "backend/modules/identity/sessions.py",
  "backend/modules/platform_schema/*",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T10-P4",
 "rulings": []
}
```
