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

## A.Q · Request handling at the proxy (D-229, P001-A.V R2 and V3-12)

- R4. Refuse the test actor header, even if empty, unless the probe is explicitly enabled.
  Respond with a 400 validation problem without echoing the value. Keep test requests working.
- R5. Preserve loopback trust when TRUST_PROXY_HOPS is absent. Otherwise use the configured
  nonnegative integer hop count. Only the address at the trusted boundary sets the IP budget.
- R6. Refuse an invalid count at startup with the key name only.

### Tests for A.Q in apps/api/test/api.test.ts

- Q ingress refuses the test actor header outside test mode
- Q ingress keeps the test actor header available in probe mode
- Q ingress limits requests by the trusted boundary at zero, one and two hops
- Q ingress rejects invalid hop counts without logging their values

Live hop selection belongs to A.Y. This change does not deploy infrastructure.
