# Freeze · T12-R2

- **Baseline commit:** `40d0a7aff08136ea8bf8ca0a84a66d535a22e8d6`
- **Frozen:** 2026-12-04T08:55:58Z

## Owned files
- `backend/modules/integrations/routes.py`
- `backend/modules/platform_api/*`
- `backend/modules/platform_config/*`
- `backend/modules/platform_flags/guard.py`
- `backend/tests/*`
- `docs/*`
- `mobile/app/_layout.tsx`
- `mobile/src/contract/*`
- `mobile/src/features/auth/*`

## Dependencies
- (none)

## Shared contracts touched
- `Item 1: one shared environment function (platform_config.environment): the server reads the process env as today; the operator CLIs resolve APP_URL from the process env, then backend/.env, then the backend program's own supervisor environment (where the running server gets it), process env winning; unclear -> refuse with a clear message`
- `Item 2: hidden routes that a client declares are in docs/contracts/openapi.json under x-hidden with their response shape (aitools-link gets a documentation-only response_model), never in the served /api/openapi.json; diff and parity cover them; the T11-C1 N-1 contract gains the same x-hidden (route unchanged since 73ecaa2 except the documentation line); mobile api-use.json declares the Tools link as checked`
- Item 3: the deprecation notice is an inline banner that takes the top safe area; the stack below gets top inset 0, so it never covers the header, Back, the title or the tab bar; still dismissible, once per session, plain (D-35)

## Acceptance checks
- `tests/test_t12_r2_repairs.py`
- `tests/test_t12_p2_contract.py`
- env -i CLI run on preview
- mobile tests + tsc + eslint

## Rulings
- (none)

```json freeze
{
 "baseline": "40d0a7aff08136ea8bf8ca0a84a66d535a22e8d6",
 "checks": [
  "tests/test_t12_r2_repairs.py",
  "tests/test_t12_p2_contract.py",
  "env -i CLI run on preview",
  "mobile tests + tsc + eslint"
 ],
 "contracts": [
  "Item 1: one shared environment function (platform_config.environment): the server reads the process env as today; the operator CLIs resolve APP_URL from the process env, then backend/.env, then the backend program's own supervisor environment (where the running server gets it), process env winning; unclear -> refuse with a clear message",
  "Item 2: hidden routes that a client declares are in docs/contracts/openapi.json under x-hidden with their response shape (aitools-link gets a documentation-only response_model), never in the served /api/openapi.json; diff and parity cover them; the T11-C1 N-1 contract gains the same x-hidden (route unchanged since 73ecaa2 except the documentation line); mobile api-use.json declares the Tools link as checked",
  "Item 3: the deprecation notice is an inline banner that takes the top safe area; the stack below gets top inset 0, so it never covers the header, Back, the title or the tab bar; still dismissible, once per session, plain (D-35)"
 ],
 "created_utc": "2026-12-04T08:55:58Z",
 "depends": [],
 "owns": [
  "backend/modules/integrations/routes.py",
  "backend/modules/platform_api/*",
  "backend/modules/platform_config/*",
  "backend/modules/platform_flags/guard.py",
  "backend/tests/*",
  "docs/*",
  "mobile/app/_layout.tsx",
  "mobile/src/contract/*",
  "mobile/src/features/auth/*"
 ],
 "pocket": "T12-R2",
 "rulings": []
}
```
