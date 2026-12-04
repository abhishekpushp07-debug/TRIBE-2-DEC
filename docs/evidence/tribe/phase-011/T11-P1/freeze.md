# Freeze · T11-P1

- **Baseline commit:** `246d0ac07e3960b9e6cbc1a9155396251b2cf795`
- **Frozen:** 2026-12-04T06:45:15Z

## Owned files
- `backend/modules/identity/routes.py`
- `backend/modules/platform_api/*`
- `backend/server.py`
- `backend/tests/*`
- `docs/*`

## Dependencies
- (none)

## Shared contracts touched
- CS-157 REQ-1..5: optional Idempotency-Key (16-64 [A-Za-z0-9_-]) on state-changing identity routes except the two code requests; api_idempotency kept 24 h (TTL); scope = actor account, or for anonymous routes sha256(route + subject); fingerprint = method + route + canonical body; replay stored status+body with Idempotent-Replayed: true; different fingerprint 409 idempotency_conflict; in flight 409 idempotency_in_progress + Retry-After; no header = unchanged
- `stored bodies hold tickets/tokens, so they are AES-GCM encrypted at rest with a key derived from IDENTITY_TOKEN_PEPPER; 5xx/crash is not final and frees the key`
- no new HTTP routes: routes_digest unchanged

## Acceptance checks
- `tests/test_t11_p1_idempotency.py`
- Q-1 50 concurrent same-key -> 0 duplicate effects
- JRN-1..3
- `Tribe 8/9/10 suites + harness`

## Rulings
- (none)

```json freeze
{
 "baseline": "246d0ac07e3960b9e6cbc1a9155396251b2cf795",
 "checks": [
  "tests/test_t11_p1_idempotency.py",
  "Q-1 50 concurrent same-key -> 0 duplicate effects",
  "JRN-1..3",
  "Tribe 8/9/10 suites + harness"
 ],
 "contracts": [
  "CS-157 REQ-1..5: optional Idempotency-Key (16-64 [A-Za-z0-9_-]) on state-changing identity routes except the two code requests; api_idempotency kept 24 h (TTL); scope = actor account, or for anonymous routes sha256(route + subject); fingerprint = method + route + canonical body; replay stored status+body with Idempotent-Replayed: true; different fingerprint 409 idempotency_conflict; in flight 409 idempotency_in_progress + Retry-After; no header = unchanged",
  "stored bodies hold tickets/tokens, so they are AES-GCM encrypted at rest with a key derived from IDENTITY_TOKEN_PEPPER; 5xx/crash is not final and frees the key",
  "no new HTTP routes: routes_digest unchanged"
 ],
 "created_utc": "2026-12-04T06:45:15Z",
 "depends": [],
 "owns": [
  "backend/modules/identity/routes.py",
  "backend/modules/platform_api/*",
  "backend/server.py",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T11-P1",
 "rulings": []
}
```
