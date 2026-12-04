# Freeze · T12-P2

- **Baseline commit:** `28fd6c7462b1620c436806f6b3f826371ab9b03c`
- **Frozen:** 2026-12-04T07:53:34Z

## Owned files
- `backend/modules/platform_api/*`
- `backend/modules/platform_release/candidate.py`
- `backend/server.py`
- `backend/tests/*`
- `docs/*`
- `mobile/src/contract/*`

## Dependencies
- (none)

## Shared contracts touched
- `CS-161 REQ-6..9: docs/contracts/openapi.json = served OpenAPI, recorded in every manifest; non-additive drift (6 kinds) fails the contract test and the candidate tool`
- `client declared-use files (mobile/src/contract/api-use.json, docs/contracts/web-use.json) checked against the last Released contract (T11-C1, generated from 73ecaa2 into docs/contracts/released/)`
- `422 becomes RFC 9457 problem+json with errors[{field, reason}]; every other /api HTTPException is a problem too; the documented 422 schema is the problem; clients reading 422 (mobile screens.tsx:123, web screens.jsx:69) read only the status`

## Acceptance checks
- `tests/test_t12_p2_contract.py`
- Q-2 Q-3
- JRN-3 JRN-4 JRN-5 JRN-8
- Tribe 8-11 suites

## Rulings
- `backend/modules/identity/routes.py` · phase brief REQ-9 (validation errors carry an errors list) · 2026-12-04T08:01:01Z · the one domain 422 (device label) gains code + errors; title unchanged

```json freeze
{
 "baseline": "28fd6c7462b1620c436806f6b3f826371ab9b03c",
 "checks": [
  "tests/test_t12_p2_contract.py",
  "Q-2 Q-3",
  "JRN-3 JRN-4 JRN-5 JRN-8",
  "Tribe 8-11 suites"
 ],
 "contracts": [
  "CS-161 REQ-6..9: docs/contracts/openapi.json = served OpenAPI, recorded in every manifest; non-additive drift (6 kinds) fails the contract test and the candidate tool",
  "client declared-use files (mobile/src/contract/api-use.json, docs/contracts/web-use.json) checked against the last Released contract (T11-C1, generated from 73ecaa2 into docs/contracts/released/)",
  "422 becomes RFC 9457 problem+json with errors[{field, reason}]; every other /api HTTPException is a problem too; the documented 422 schema is the problem; clients reading 422 (mobile screens.tsx:123, web screens.jsx:69) read only the status"
 ],
 "created_utc": "2026-12-04T07:53:34Z",
 "depends": [],
 "owns": [
  "backend/modules/platform_api/*",
  "backend/modules/platform_release/candidate.py",
  "backend/server.py",
  "backend/tests/*",
  "docs/*",
  "mobile/src/contract/*"
 ],
 "pocket": "T12-P2",
 "rulings": [
  {
   "at": "2026-12-04T08:01:01Z",
   "by": "phase brief REQ-9 (validation errors carry an errors list)",
   "file": "backend/modules/identity/routes.py",
   "reason": "the one domain 422 (device label) gains code + errors; title unchanged"
  }
 ]
}
```
