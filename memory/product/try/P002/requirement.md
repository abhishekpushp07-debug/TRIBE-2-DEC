# P002 Requirement: Monorepo, contracts and errors (and the preview /api switch)

- **Phase version:** try-P002
- **Overall goal:** create the monorepo skeleton and the contract spine every feature will use:
  - an OpenAPI 3.1 contract per operation, served at `/api/openapi.json`;
  - RFC 9457 problem errors;
  - validators shared by the API and the app;
  - a generated typed client;
  - log redaction, a config registry, a worker skeleton and graceful shutdown.
  - Then switch the preview `/api` to NestJS using the P001 ADR (rung 2 shim), with a rehearsed rollback to legacy.
- **Context:**
  - product: `../../overview.md`;
  - rules: `../README.md`;
  - pockets: `../phases/P002.md`;
  - ADR: `../P001/switch-over-adr.md`;
  - findings: `../P001/findings.md`.
- **No business tables in this phase.** Only `GET /api/health` exists as a real endpoint.

## Functional requirements
- REQ-1101 [always] The system shall keep the workspace layout `/app/apps/api`, `/app/apps/worker`, `/app/packages/{contracts,validators,policy,fixtures}`, `/app/db/migrations`, with `/app/apps/web` as a deferred placeholder.
- REQ-1102 [event] When `GET /api/health` is called, the system shall return 200 with `{ok, db}`, where `db` is true only if a PostgreSQL round-trip succeeded.
- REQ-1103 [unwanted] If PostgreSQL is unreachable, then the system shall return 503 problem+json from `/api/health` with code `DB_UNAVAILABLE`.
- REQ-1104 [event] When `GET /api/openapi.json` is called, the system shall return an OpenAPI 3.1 document containing exactly one operation per implemented endpoint and method.
- REQ-1105 [unwanted] If a route does not exist, then the system shall return 404 `application/problem+json` with type, title, status, code and correlationId.
- REQ-1106 [unwanted] If a request body fails validation, then the system shall return 400 problem+json with code `VALIDATION_FAILED` and the field paths, without echoing the submitted values.
- REQ-1107 [always] The system shall run the same validator package in the API and the Expo app (one source, verified by an import test on both sides).
- REQ-1108 [event] When the contract changes without regenerating the client, the system shall make `contract check` fail and name the drift.
- REQ-1109 [event] When the contract and the client match, the system shall make `contract check` print `[]` and exit 0.
- REQ-1110 [always] The system shall attach a correlation id to every request, response header and log line.
- REQ-1111 [always] The system shall keep bearer tokens, cookies, codes, emails, phone numbers, media links and payment details out of every log line (redaction test with planted values).
- REQ-1112 [always] The system shall read configuration from one registry with no duplicate keys, and secrets only from the environment.
- REQ-1113 [unwanted] If a required config key is missing at boot, then the system shall refuse to start and name the key without printing its value.
- REQ-1114 [event] When the worker receives SIGTERM while holding a claimed job, the system shall finish or release that job before exiting.
- REQ-1115 [event] When the API receives SIGTERM, the system shall finish in-flight requests and answer new ones with 503 problem+json and Retry-After.
- REQ-1116 [unwanted] If one actor or IP exceeds the configured request rate, then the system shall return 429 problem+json with Retry-After.
- REQ-1117 [unwanted] If a request body exceeds 64 KB on a non-upload route, then the system shall return 413 problem+json.
- REQ-1118 [always] The system shall send `Cache-Control: no-store` on every authenticated or private response, and a CORS allowlist (no wildcard with credentials).
- REQ-1119 [event] When the preview URL receives `/api/*` after the switch, the system shall serve it from NestJS through the shim at `/app/backend/server.py`.
- REQ-1120 [event] When the backend program restarts or the NestJS child dies, the system shall bring `/api/health` back to 200 within 30 s, including PostgreSQL bootstrap.
- REQ-1121 [event] When the rollback command runs, the system shall restore legacy FastAPI on `/api` (legacy probe all 200; openapi 58,572 bytes).
- REQ-1122 [always] The system shall keep legacy data and folders unchanged except `backend/server.py` (counts digest identical; `git diff legacy/tribe-21-final -- backend frontend mobile` shows only `backend/server.py`).
- REQ-1123 [event] When `make verify` runs on a fresh clone, the system shall run typecheck, lint, unit, contract and migration checks with clean output.
- REQ-1124 [always] The system shall pin every new dependency with an approval file (version, licence, exit path).

## Quality requirements
```
Q-1101  Tag: Api.Latency.Health
        Scale: p95 ms of GET /api/health through the preview URL under 50 concurrent requests
        Meter: load script, 1000 requests, measured
        Must: <= 300 ms   Plan: <= 120 ms (estimate)
Q-1102  Tag: Api.Recovery
        Scale: seconds from backend restart / child kill to /api/health 200
        Meter: 3 trials each
        Must: <= 30 s   Plan: <= 10 s
Q-1103  Tag: Security.Redaction
        Scale: planted secrets found in logs after the redaction test
        Meter: scanner over captured logs
        Must: 0   Plan: 0
Q-1104  Tag: Contract.Drift
        Scale: operations in code not in openapi.json (or the reverse)
        Meter: contract check
        Must: 0   Plan: 0
Q-1105  Tag: Legacy.Safety
        Scale: changed legacy documents / legacy files other than backend/server.py
        Meter: counts digest + git diff
        Must: 0   Plan: 0
Q-1106  Tag: Rollback.Time
        Scale: seconds from rollback command to legacy probe all-200 on the real path
        Meter: 1 rehearsal before switch counts as done
        Must: <= 60 s   Plan: <= 5 s
```
