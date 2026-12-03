# Freeze · T7

- **Baseline commit:** `2e202dc4cfee0a1ce502fe6276ce71c1c3eaaa7b`
- **Frozen:** 2026-12-03T12:02:06Z

## Owned files
- `backend/RELEASE_COMMIT`
- `backend/modules/integrations/*`
- `backend/modules/platform_flags/registry.py`
- `backend/modules/platform_release/*`
- `backend/server.py`
- `backend/tests/*`
- `docs/*`
- `mobile/app/profile.tsx`
- `mobile/src/features/aitools-link/*`

## Dependencies
- Tribe 5 flags
- Tribe 6 release tools (CanaryRoute, freeze, candidate, close-out)
- Tribe 3 single-document outbox pattern

## Shared contracts touched
- `POST /api/v1/integrations/webhooks/{provider} (hidden)`
- `GET /api/v1/integrations/aitools-link (hidden)`
- `GET /api/v1/integrations/status (hidden)`

## Acceptance checks
- `harness 0/2`
- `Q-2 500 webhooks 0 double/backwards`
- Q-3 p99 fallback <= deadline+20ms
- Q-4 single-flight 1
- freeze check T7
- testing agent JRN-1..9

## Rulings
- (none)

```json freeze
{
 "baseline": "2e202dc4cfee0a1ce502fe6276ce71c1c3eaaa7b",
 "checks": [
  "harness 0/2",
  "Q-2 500 webhooks 0 double/backwards",
  "Q-3 p99 fallback <= deadline+20ms",
  "Q-4 single-flight 1",
  "freeze check T7",
  "testing agent JRN-1..9"
 ],
 "contracts": [
  "POST /api/v1/integrations/webhooks/{provider} (hidden)",
  "GET /api/v1/integrations/aitools-link (hidden)",
  "GET /api/v1/integrations/status (hidden)"
 ],
 "created_utc": "2026-12-03T12:02:06Z",
 "depends": [
  "Tribe 5 flags",
  "Tribe 6 release tools (CanaryRoute, freeze, candidate, close-out)",
  "Tribe 3 single-document outbox pattern"
 ],
 "owns": [
  "backend/RELEASE_COMMIT",
  "backend/modules/integrations/*",
  "backend/modules/platform_flags/registry.py",
  "backend/modules/platform_release/*",
  "backend/server.py",
  "backend/tests/*",
  "docs/*",
  "mobile/app/profile.tsx",
  "mobile/src/features/aitools-link/*"
 ],
 "pocket": "T7",
 "rulings": []
}
```
