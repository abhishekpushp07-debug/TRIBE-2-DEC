# T12-P2 · CS-161 contract snapshot, parity, canonical errors: results

## Impact list (shared contract)
- **New:**
  - `platform_api/contract.py`: diff, client check, last-Released lookup, gate, CLI `check` / `snapshot`.
  - `platform_api/problems.py`: the 422 handler, the /api HTTPException problem, and the OpenAPI 422 schema.
- **`docs/contracts/openapi.json`:** the snapshot, equal to the served `/api/openapi.json` (checked live).
- **`docs/contracts/released/T11-C1.openapi.json`:** the N-1 contract, generated from a `git worktree` at `73ecaa2`, because T11-C1's manifest predates snapshots. Every new real candidate copies its snapshot there.
- **Client declared-use files:** `mobile/src/contract/api-use.json` and `docs/contracts/web-use.json`. The web file mirrors `frontend/src`; 12w wires it.
- **`server.py`:**
  - The `RequestValidationError` handler.
  - The /api fallback of the existing D-33 handler now answers a problem (404/405 stay the one canonical 404).
  - `app.openapi` documents the 422 as `Problem`.
- **`identity/routes.py`:** the one domain 422 (device label) gains `code` and `errors`. Its title is unchanged.
- **`platform_release/candidate.py`:** `contract_identity()` refuses to cut on any finding, and the manifest gets `contract` {snapshot, sha256, n1_released}.
- **Tests updated:** `tests/test_t8c2_one_404.py` (422 and other statuses now problem) and `tests/harness/checks.py` (baseline-schema check applies the same documented 422 patch).
- **The 422 body changes:** FastAPI's `{"detail":[…]}` becomes problem + `errors`. The clients reading a 422 check only the status: mobile `src/features/auth/screens.tsx:123` and web `frontend/src/features/auth/screens.jsx:69` (read only, not edited). Mobile `api.ts` spreads the body into `Problem`, so `title` is now filled; no screen reads `detail`.
- **Routes:** none added.

## Results
| Check | Result |
|---|---|
| `tests/test_t12_p2_contract.py` | 10 passed. Tribe 8–12 + probe + release suites: **216 passed**. Harness `read-only` exit 0 |
| Snapshot vs served | identical. N-1 (T11-C1) → current: 0 breaking. `contract check`: 0 findings |
| Q-2 / JRN-3 (6 seeded mutations + 1 additive) | **0 missed**. Each is caught and named by its kind: removed_field, changed_type, new_required_request_field, response_field_made_required, removed_path, removed_method. Each also refuses the cut. The additive field passes once the snapshot is updated |
| JRN-4 | mobile requiring `account.display_name` / `devices[].ip` → `missing_response_field` and the cut refused. Requiring the cookie-only `csrf_token` → `response_field_not_always_sent`. The real files cut (n1_released T11-C1) |
| Q-3 / JRN-5 route sweep | {"routes": 97, "requests": 770, "error_responses": 663, "non_problem": 0, "by_status": {"404": 529, "422": 75, "401": 53, "429": 6}}. Every 422 has `errors[{field, reason}]`; an empty device label gives `errors[0].field == "label"`; the input is never echoed |
| Q-1 / JRN-8 (`tools/nminus1.py`, 12 Tribe 8–11 flows each) | N client on current: 0 failed. N-1 client on current: 0 failed. N client on T11-C1 (worktree, port 8021): 0 failed. N-1 client on T11-C1: 0 failed (`q1_*.json`) |
| Clean-up | worktree removed and pruned, port 8021 freed, 8 synthetic accounts deleted |
