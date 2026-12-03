# Freeze · T9-P4

- **Baseline commit:** `96e75233ee2558063044e6e99056267812ed968a`
- **Frozen:** 2026-12-03T22:35:49Z

## Owned files
- `docs/*`
- `mobile/app/devices.tsx`
- `mobile/app/sign-in-methods.tsx`
- `mobile/src/features/auth/*`
- `mobile/src/i18n/*`

## Dependencies
- (none)

## Shared contracts touched
- `Profile rows Devices and Sign-in methods, each shown only while identity.devices / identity.backup_email is on`
- `new routes /devices and /sign-in-methods (mobile only; frontend untouched)`
- `auth api/authed accept PATCH and DELETE; Problem gains locked; flow maps locked to auth.locked`

## Acceptance checks
- JRN-15 via Expo web UI
- mobile tests
- npx tsc --noEmit
- lint

## Rulings
- (none)

```json freeze
{
 "baseline": "96e75233ee2558063044e6e99056267812ed968a",
 "checks": [
  "JRN-15 via Expo web UI",
  "mobile tests",
  "npx tsc --noEmit",
  "lint"
 ],
 "contracts": [
  "Profile rows Devices and Sign-in methods, each shown only while identity.devices / identity.backup_email is on",
  "new routes /devices and /sign-in-methods (mobile only; frontend untouched)",
  "auth api/authed accept PATCH and DELETE; Problem gains locked; flow maps locked to auth.locked"
 ],
 "created_utc": "2026-12-03T22:35:49Z",
 "depends": [],
 "owns": [
  "docs/*",
  "mobile/app/devices.tsx",
  "mobile/app/sign-in-methods.tsx",
  "mobile/src/features/auth/*",
  "mobile/src/i18n/*"
 ],
 "pocket": "T9-P4",
 "rulings": []
}
```
