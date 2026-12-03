# Ledger row · T002-P0

Fields from `plan/04-pocket-method.md` §5. "Pending" means not yet known.

| Field | Value |
|---|---|
| ID | T002-P0 |
| Tribe phase | Tribe 2 |
| Source phase | A (verification harness A/C/Z, PB p.21-22) |
| Release wave | none (Stage 0 foundation, before the first wave) |
| Title | Serve OpenAPI at /api/openapi.json (+ Swagger UI at /api/docs) |
| Owner | builder E1 (main agent); approver: owner via root |
| Actor | independent tester or client reading the API description |
| Precondition | /api/openapi.json returned 404 at baseline (phase-001 route-matrix) |
| Baseline commit | 79e1e4df3cc0fa6622574095e5088aeb69b624f5 (Tribe 1 evidence; app baseline e1070db) |
| Candidate commit | 3fcda8252f15b11488b493c1d60e790c4c5a8eaf |
| Flags/config | none (server-side flags arrive in Tribe 5) |
| Scope files | backend/server.py (2 import lines + 2 route functions; shared-contract pocket, ruling by owner) |
| Fixture hash/version | not applicable (no fixtures used) |
| Test command + exit code | python tests/harness/run.py --profile read-only -> 0 (checks api.openapi_served_under_api, api.docs_served_under_api, api.openapi_public, api.baseline_route_table_preserved, api.baseline_schema_unchanged, api.root_parity, api.status_list_parity); synthetic-write -> 0 (api.status_post_parity) |
| Proof links | docs/evidence/tribe/runs/ (all runs); docs/decisions/0002-openapi-at-api-path.md |
| Accepted risk | Swagger UI page loads its JS/CSS from the public CDN FastAPI defaults to; schema JSON itself has no external dependency |
| Rollback | git revert 3fcda82 (removes the two routes; nothing else depends on them yet) |
| Label | Verification pending (builder checks passed; independent tester not yet run) |

Written (UTC): 2026-12-03T07:35:39Z
