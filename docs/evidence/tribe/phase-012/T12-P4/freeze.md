# Freeze · T12-P4

- **Baseline commit:** `e02d2c680ef86c83d480ab5e9c4095139f1fa11e`
- **Frozen:** 2026-12-04T08:10:46Z

## Owned files
- `docs/*`
- `mobile/app/_layout.tsx`
- `mobile/src/features/auth/*`
- `mobile/src/features/auth/__tests__/*`
- `mobile/src/i18n/strings.ts`

## Dependencies
- (none)

## Shared contracts touched
- REQ-14: on 426 upgrade_required a plain full-screen upgrade notice, sign-out reachable (the server never blocks sign-out); endpoint_fenced joins the Tribe 11 retry (Retry-After + jitter, max 2, then 'Try again in a moment'); a Deprecation header shows one dismissible notice per session (memory only)
- `the client sends x-tribe-platform (ios, android or web); strings en + hi, no final period; plain UI (D-35); _layout.tsx icon prewarm logic preserved; no frontend/ change`

## Acceptance checks
- node --test (with ts-resolve)
- tsc --noEmit
- eslint on changed files
- JRN-9

## Rulings
- (none)

```json freeze
{
 "baseline": "e02d2c680ef86c83d480ab5e9c4095139f1fa11e",
 "checks": [
  "node --test (with ts-resolve)",
  "tsc --noEmit",
  "eslint on changed files",
  "JRN-9"
 ],
 "contracts": [
  "REQ-14: on 426 upgrade_required a plain full-screen upgrade notice, sign-out reachable (the server never blocks sign-out); endpoint_fenced joins the Tribe 11 retry (Retry-After + jitter, max 2, then 'Try again in a moment'); a Deprecation header shows one dismissible notice per session (memory only)",
  "the client sends x-tribe-platform (ios, android or web); strings en + hi, no final period; plain UI (D-35); _layout.tsx icon prewarm logic preserved; no frontend/ change"
 ],
 "created_utc": "2026-12-04T08:10:46Z",
 "depends": [],
 "owns": [
  "docs/*",
  "mobile/app/_layout.tsx",
  "mobile/src/features/auth/*",
  "mobile/src/features/auth/__tests__/*",
  "mobile/src/i18n/strings.ts"
 ],
 "pocket": "T12-P4",
 "rulings": []
}
```
