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

## A.Q · API database identity and transport (D-229, P001-A.V R7)

- R7. Before listening, accept a PostgreSQL URL only for app_user. A missing,
  privileged or ambiguous login, malformed binding or unsupported query key
  stops the process. Report the key name without any configuration value.
- R8. The development cluster on literal IPv4 or IPv6 loopback needs no TLS.
  Elsewhere require a nonempty CA certificate, preserve server identity checks,
  and pass the provider's host, port, database and credentials to pg as fields.
  Drop the binding's sslmode. Never let it replace the verified TLS settings.
- R9. No pool can open from implicit PostgreSQL environment defaults. Validate
  configuration before creating the pool, without making database availability
  a condition for process liveness. Outages still return the R2 readiness error.

### Tests for A.Q in apps/api/test/api.test.ts

- Q database refuses any binding except an unambiguous app_user login
- Q database refuses missing, empty and invalid remote CA certificates
- Q database remote boot accepts a CA and the provider sslmode
- Q database supplies verified TLS and decoded fields without a connection string
- Q database requires explicit configuration and supports local PostgreSQL

The migration job has its own bootstrap and user check. Its TLS wiring and
the live DigitalOcean checks are separate from this API-only change.
