# Freeze · T11-P3

- **Baseline commit:** `53715a1c4e38f650a2796823bc4383f47456e300`
- **Frozen:** 2026-12-04T06:57:38Z

## Owned files
- `backend/modules/identity/routes.py`
- `backend/modules/platform_api/*`
- `backend/modules/platform_probe/routes.py`
- `backend/server.py`
- `backend/tests/*`
- `docs/*`

## Dependencies
- (none)

## Shared contracts touched
- `CS-159 REQ-12..16: route classes priority (sign-in, session, refresh, sign-out), protected (/me, devices, methods), public (rest); per class a body limit (413), a deadline (504), a concurrency cap with immediate shedding (503 + Retry-After, no queue; priority has its own reserved pool)`
- actor budgets (token hash) -> 429 + Retry-After; per-IP buckets are only a high ceiling (campus NAT)
- one trusted client-IP function platform_api.client_ip (right-most trusted hop) used by platform_probe and every identity IP limit (was first X-Forwarded-For)
- every answer in the canonical problem shape; no new HTTP routes: routes_digest unchanged

## Acceptance checks
- `tests/test_t11_p3_budgets.py`
- Q-4 Q-5 Q-6 Q-7
- JRN-7..10
- `Q-1/Q-2 per mutation route`
- `Tribe 8/9/10 suites + harness`

## Rulings
- (none)

```json freeze
{
 "baseline": "53715a1c4e38f650a2796823bc4383f47456e300",
 "checks": [
  "tests/test_t11_p3_budgets.py",
  "Q-4 Q-5 Q-6 Q-7",
  "JRN-7..10",
  "Q-1/Q-2 per mutation route",
  "Tribe 8/9/10 suites + harness"
 ],
 "contracts": [
  "CS-159 REQ-12..16: route classes priority (sign-in, session, refresh, sign-out), protected (/me, devices, methods), public (rest); per class a body limit (413), a deadline (504), a concurrency cap with immediate shedding (503 + Retry-After, no queue; priority has its own reserved pool)",
  "actor budgets (token hash) -> 429 + Retry-After; per-IP buckets are only a high ceiling (campus NAT)",
  "one trusted client-IP function platform_api.client_ip (right-most trusted hop) used by platform_probe and every identity IP limit (was first X-Forwarded-For)",
  "every answer in the canonical problem shape; no new HTTP routes: routes_digest unchanged"
 ],
 "created_utc": "2026-12-04T06:57:38Z",
 "depends": [],
 "owns": [
  "backend/modules/identity/routes.py",
  "backend/modules/platform_api/*",
  "backend/modules/platform_probe/routes.py",
  "backend/server.py",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T11-P3",
 "rulings": []
}
```
