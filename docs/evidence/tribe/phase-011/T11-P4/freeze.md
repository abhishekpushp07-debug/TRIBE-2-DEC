# Freeze · T11-P4

- **Baseline commit:** `e3a59c4d62fa1c5524bc65561cc95a896f94f1b1`
- **Frozen:** 2026-12-04T07:05:36Z

## Owned files
- `docs/*`
- `mobile/src/features/auth/__tests__/*`
- `mobile/src/features/auth/api.ts`
- `mobile/src/features/auth/flow.ts`
- `mobile/src/features/auth/manage.tsx`
- `mobile/src/features/auth/retry.ts`
- `mobile/src/features/auth/session.ts`
- `mobile/src/i18n/strings.ts`

## Dependencies
- (none)

## Shared contracts touched
- REQ-17: one Idempotency-Key per user action on every state-changing call, reused on automatic retries and on the 401-refresh replay
- `REQ-18: 429/503 (rate_limited, overloaded) and 409 idempotency_in_progress with Retry-After: wait at least Retry-After with jitter, at most 2 retries, then 'Try again in a moment' (en + hi, no final period); a network failure is retried only where the key makes it safe (not the two code requests); long Retry-After (code limits) is not auto-retried`
- `plain UI (D-35): message only; no frontend/ changes (11w mirrors)`

## Acceptance checks
- `node --test src/**/__tests__/*.test.mjs`
- tsc --noEmit
- expo lint on changed files
- JRN-11

## Rulings
- (none)

```json freeze
{
 "baseline": "e3a59c4d62fa1c5524bc65561cc95a896f94f1b1",
 "checks": [
  "node --test src/**/__tests__/*.test.mjs",
  "tsc --noEmit",
  "expo lint on changed files",
  "JRN-11"
 ],
 "contracts": [
  "REQ-17: one Idempotency-Key per user action on every state-changing call, reused on automatic retries and on the 401-refresh replay",
  "REQ-18: 429/503 (rate_limited, overloaded) and 409 idempotency_in_progress with Retry-After: wait at least Retry-After with jitter, at most 2 retries, then 'Try again in a moment' (en + hi, no final period); a network failure is retried only where the key makes it safe (not the two code requests); long Retry-After (code limits) is not auto-retried",
  "plain UI (D-35): message only; no frontend/ changes (11w mirrors)"
 ],
 "created_utc": "2026-12-04T07:05:36Z",
 "depends": [],
 "owns": [
  "docs/*",
  "mobile/src/features/auth/__tests__/*",
  "mobile/src/features/auth/api.ts",
  "mobile/src/features/auth/flow.ts",
  "mobile/src/features/auth/manage.tsx",
  "mobile/src/features/auth/retry.ts",
  "mobile/src/features/auth/session.ts",
  "mobile/src/i18n/strings.ts"
 ],
 "pocket": "T11-P4",
 "rulings": []
}
```
