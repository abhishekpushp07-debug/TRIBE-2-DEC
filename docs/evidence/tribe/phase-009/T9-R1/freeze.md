# Freeze · T9-R1

- **Baseline commit:** `cfdba2b6852e7fbbe99a63335af10ed4414e5753`
- **Frozen:** 2026-12-03T23:30:03Z

## Owned files
- `docs/evidence/tribe/phase-009/T9-R1/*`
- `mobile/src/features/auth/account-section.tsx`
- `mobile/src/features/auth/gate.tsx`
- `mobile/src/features/auth/screens.tsx`
- `mobile/src/features/auth/session.ts`

## Dependencies
- (none)

## Shared contracts touched
- auth.resetTo(href): dismiss the whole root stack, then replace; used on sign-in, sign-out, session lost and locked
- session.set: leaving signed_in clears the in-memory query cache; a definitive refresh refusal (session lost or locked) signs the device out

## Acceptance checks
- `R1 Playwright DOM check (Expo web): Welcome after sign-out holds no tab bar/Profile/Devices/Methods/masked email; B sees exactly 1 tab bar and nothing of A`
- mobile tests
- npx tsc --noEmit
- five-tab shell smoke

## Rulings
- (none)

```json freeze
{
 "baseline": "cfdba2b6852e7fbbe99a63335af10ed4414e5753",
 "checks": [
  "R1 Playwright DOM check (Expo web): Welcome after sign-out holds no tab bar/Profile/Devices/Methods/masked email; B sees exactly 1 tab bar and nothing of A",
  "mobile tests",
  "npx tsc --noEmit",
  "five-tab shell smoke"
 ],
 "contracts": [
  "auth.resetTo(href): dismiss the whole root stack, then replace; used on sign-in, sign-out, session lost and locked",
  "session.set: leaving signed_in clears the in-memory query cache; a definitive refresh refusal (session lost or locked) signs the device out"
 ],
 "created_utc": "2026-12-03T23:30:03Z",
 "depends": [],
 "owns": [
  "docs/evidence/tribe/phase-009/T9-R1/*",
  "mobile/src/features/auth/account-section.tsx",
  "mobile/src/features/auth/gate.tsx",
  "mobile/src/features/auth/screens.tsx",
  "mobile/src/features/auth/session.ts"
 ],
 "pocket": "T9-R1",
 "rulings": []
}
```
