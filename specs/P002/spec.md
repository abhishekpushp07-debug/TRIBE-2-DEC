# P002 · Foundation API

## A.E · Database readiness (REQ-1102, REQ-1103, D-229)

A load balancer can send traffic to this instance only when the database answers.
The route is a readiness check. Liveness stays with the host's TCP check.

- R1. Every GET /api/health makes one fresh, read-only PostgreSQL probe. Only one
  row containing the numeric sentinel 1 returns 200 and exactly {ok: true, db: true}.
- R2. Missing, wrong, mistyped or multiple results and query failures return the
  same 503 DB_UNAVAILABLE problem. Include Retry-After of 5 seconds and the request
  correlation ID. Never return driver details or a successful status on a bad result.
- R3. The next request can recover immediately. No cached success or failure.

A.E changes no tables, login checks, pool limits, client or OpenAPI shape.
The shared package move (D-184) and the other API stages remain separate work.

## Tests

P002-A.E · scripts/test/p002-health.test.mjs

- R1, R3: readiness checks PostgreSQL on every request and recovers after a query error
- R2: readiness refuses an empty result
- R2: readiness refuses a wrong value
- R2: readiness refuses a string value
- R2: readiness refuses extra rows

P002-A.E · apps/api/test/api.test.ts (existing process and database tests)

- R1: E health: 200 {ok, db:true} with a correlation id and no-store
- R2: E health: 503 DB_UNAVAILABLE when PostgreSQL is unreachable
- R3: X API: PostgreSQL dropping its connections does not crash it; health recovers
