# Freeze · T8-P6

- **Baseline commit:** `35f05be56e2c823825e01436b622e2bc91f2594c`
- **Frozen:** 2026-12-03T14:35:11Z

## Owned files
- `backend/tests/*`
- `docs/*`
- `memory/test_credentials.md`
- `mobile/app/_layout.tsx`
- `mobile/app/auth-callback.tsx`
- `mobile/app/profile.tsx`
- `mobile/app/sign-in/*`
- `mobile/app/welcome.tsx`
- `mobile/src/features/auth/*`
- `mobile/src/i18n/*`

## Dependencies
- Tribe 8 P2-P5 auth API
- `signed client flags (identity.* gate)`
- `expo-secure-store via @/src/utils/storage`

## Shared contracts touched
- mobile auth gate (Welcome when signed out and identity flags on)

## Acceptance checks
- JRN-1..3, JRN-6 UI on Expo web 390px
- tsc 0, lint 0 errors, mobile tests
- `harness 0/2`

## Rulings
- (none)

```json freeze
{
 "baseline": "35f05be56e2c823825e01436b622e2bc91f2594c",
 "checks": [
  "JRN-1..3, JRN-6 UI on Expo web 390px",
  "tsc 0, lint 0 errors, mobile tests",
  "harness 0/2"
 ],
 "contracts": [
  "mobile auth gate (Welcome when signed out and identity flags on)"
 ],
 "created_utc": "2026-12-03T14:35:11Z",
 "depends": [
  "Tribe 8 P2-P5 auth API",
  "signed client flags (identity.* gate)",
  "expo-secure-store via @/src/utils/storage"
 ],
 "owns": [
  "backend/tests/*",
  "docs/*",
  "memory/test_credentials.md",
  "mobile/app/_layout.tsx",
  "mobile/app/auth-callback.tsx",
  "mobile/app/profile.tsx",
  "mobile/app/sign-in/*",
  "mobile/app/welcome.tsx",
  "mobile/src/features/auth/*",
  "mobile/src/i18n/*"
 ],
 "pocket": "T8-P6",
 "rulings": []
}
```
