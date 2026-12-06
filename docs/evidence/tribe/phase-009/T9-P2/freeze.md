# Freeze · T9-P2

- **Baseline commit:** `a3f9803cb546403e2f9bc829424147d56096da5a`
- **Frozen:** 2026-12-03T22:17:20Z

## Owned files
- `backend/modules/identity/*`
- `backend/tests/*`
- `docs/*`

## Dependencies
- (none)

## Shared contracts touched
- `sessions.authenticate / refresh / start_session refuse a LOCKED account (every authenticated path: actor.resolve and the live socket go through authenticate); actor.py unchanged`
- account fields security_state, security_version, lock_reason (missing = ACTIVE, 0; additive)
- identity_audit collection (no credentials)
- operator CLI: python -m modules.identity.security lock|unlock|show

## Acceptance checks
- JRN-8, JRN-9, JRN-13 (lock half)
- Q-3 < 5 s (5 runs x 3 sessions)
- saved checks

## Rulings
- (none)

```json freeze
{
 "baseline": "a3f9803cb546403e2f9bc829424147d56096da5a",
 "checks": [
  "JRN-8, JRN-9, JRN-13 (lock half)",
  "Q-3 < 5 s (5 runs x 3 sessions)",
  "saved checks"
 ],
 "contracts": [
  "sessions.authenticate / refresh / start_session refuse a LOCKED account (every authenticated path: actor.resolve and the live socket go through authenticate); actor.py unchanged",
  "account fields security_state, security_version, lock_reason (missing = ACTIVE, 0; additive)",
  "identity_audit collection (no credentials)",
  "operator CLI: python -m modules.identity.security lock|unlock|show"
 ],
 "created_utc": "2026-12-03T22:17:20Z",
 "depends": [],
 "owns": [
  "backend/modules/identity/*",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T9-P2",
 "rulings": []
}
```
