# Freeze · T12-P3

- **Baseline commit:** `17ada02a00404857e95aba379093f07df147f75b`
- **Frozen:** 2026-12-04T08:01:48Z

## Owned files
- `backend/modules/identity/routes.py`
- `backend/modules/platform_api/*`
- `backend/modules/platform_flags/registry.py`
- `backend/modules/platform_flags/tests/*`
- `backend/modules/platform_release/tests/*`
- `backend/tests/*`
- `docs/*`

## Dependencies
- (none)

## Shared contracts touched
- `CS-162 REQ-10..13: fences ride the signed flags store: registry keys fence.<target>_disabled / fence.<target>_throttle (risk ops, audience fence, default off, server-only); on = fenced; set with reason + expiry through flags set_rule (audit + epoch, <=1 s reload); clear with one command; emergency-off --key lifts a fence; no second channel`
- disabled -> 503 problem endpoint_fenced + Retry-After; throttle -> a low route cap, excess 503 endpoint_fenced; every other route unchanged
- emergency callers (account security: sign-out, end a device, sign out others, remove a method; operator checks with a valid probe token) pass a fence under their own quota (429 past it)
- registry_version 7; no new HTTP routes

## Acceptance checks
- `tests/test_t12_p3_fences.py`
- Q-4 Q-5
- JRN-6 JRN-7
- Tribe 8-11 suites

## Rulings
- (none)

```json freeze
{
 "baseline": "17ada02a00404857e95aba379093f07df147f75b",
 "checks": [
  "tests/test_t12_p3_fences.py",
  "Q-4 Q-5",
  "JRN-6 JRN-7",
  "Tribe 8-11 suites"
 ],
 "contracts": [
  "CS-162 REQ-10..13: fences ride the signed flags store: registry keys fence.<target>_disabled / fence.<target>_throttle (risk ops, audience fence, default off, server-only); on = fenced; set with reason + expiry through flags set_rule (audit + epoch, <=1 s reload); clear with one command; emergency-off --key lifts a fence; no second channel",
  "disabled -> 503 problem endpoint_fenced + Retry-After; throttle -> a low route cap, excess 503 endpoint_fenced; every other route unchanged",
  "emergency callers (account security: sign-out, end a device, sign out others, remove a method; operator checks with a valid probe token) pass a fence under their own quota (429 past it)",
  "registry_version 7; no new HTTP routes"
 ],
 "created_utc": "2026-12-04T08:01:48Z",
 "depends": [],
 "owns": [
  "backend/modules/identity/routes.py",
  "backend/modules/platform_api/*",
  "backend/modules/platform_flags/registry.py",
  "backend/modules/platform_flags/tests/*",
  "backend/modules/platform_release/tests/*",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T12-P3",
 "rulings": []
}
```
