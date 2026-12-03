# Tribe 8 · REQ-28 route-table digest for close-out [2026-12-03 UTC]

- **Problem:** production's platform edge answers 404 to `/api/openapi.json` and `/openapi.json`; the code has no condition for this. The T8-C1 production close-out therefore stayed "Pending: drift: target schema unavailable".
- **What `/api/v1/release` now returns:** `routes_digest` = `sha256:` over the canonical route table.
  - **The table:** every served route, hidden ones included, as `METHOD PATH` lines. WebSocket routes appear as `WS PATH`. Lines are sorted and de-duplicated.
  - **Computation:** once per app.
  - **No schema exposed:** the reply carries no paths, only the digest.
  - **Preview now:** 72 lines, including `WS /api/v1/auth/live` and `WS /api/v1/probe/ws`.
- **Candidate:** the manifest records `declared_routes.route_digest`, computed from the real `server.app`. A test checks that it equals what `/api/v1/release` serves.
- **Close-out:**
  - **Schema visible:** the schema comparison is kept, unchanged.
  - **Digests:** whenever both the manifest and the target carry a digest, they are compared, whether or not the schema shows.
  - **Schema hidden:** the digest alone decides. With no digest on either side, it stays Pending and names which side lacks one.
- **Tests** (`modules/platform_release/tests/test_closeout.py`, 4 new):
  1. Schema hidden, digest equal → Released.
  2. **The hidden-route drift test.** One hidden route differs (`GET /api/v1/export` → `POST`) while the schema is the same. The digest catches it with the schema hidden and with it visible. An added hidden route is also caught.
  3. With no digest on either side, it is honestly Pending. An old manifest with a visible schema is Released as before.
  4. The candidate's digest equals the digest the served app returns.
- **Production re-run** of close-out T8-C1, at 14:03 UTC on both `billpe.ai` and `tribe-campus.emergent.host`. Records: `docs/evidence/release/T8-C1/closeout-production-20261203T14032{3,4}Z.json`.
  - **Result:** both still **Pending**, with one reason: "drift: target schema unavailable and the manifest has no route digest (candidate made before REQ-28)".
  - **Why it cannot pass:** the old deployment reports no digest (its `/release` has 3 fields), and T8-C1 predates the digest.
  - **Everything else matched:** serving commit `0876360` = manifest, the flags registry, and the negative check.
  - **This stays Pending until the next deploy** of a new candidate that includes REQ-28.
- **Checks:** full suite 316 passed. Harness read-only 0, break-control 2.
