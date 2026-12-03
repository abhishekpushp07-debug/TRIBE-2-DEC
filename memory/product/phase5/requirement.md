# Tribe 5 — Release registry and server-side feature flags

- **Phase version:** phase-5
- **Overall goal:** Every future feature can be switched on or off safely **at the server**, by environment, campus, app version or account, with an audit trail and an emergency off switch. Turning a feature off also blocks direct API calls with no side effect.
- **References:** `plan/tribe/10-roadmap-build-001-070.md#tribe-5`, `plan/04-pocket-method.md` §2 (flag-off rule), `golden-rules.md` rule 8 (one registry).
- **Source:** PB p.10 (Phase B release registry), PB p.26–27 (feature isolation and real validation), AR p.12 (registry lists the difference between a post, a public page, a confession and protected dating).

**Pockets, in order, one commit each:**
- **P0 · Harness evolution:** baseline checks accept declared additions.
- **P1 · Feature registry**
- **P2 · Server evaluation and route guard**
- **P3 · Change log, overrides and emergency off**
- **P4 · Client flags in the shell**
- **P5 · Evidence**

## Functional requirements

### P0 · Harness evolution
- REQ-1 [always] The system shall keep every baseline route and its schema byte-identical. Every route added since baseline is declared once, in one canonical file `backend/tests/harness/added_routes.py`, with its decision or pocket reference.
- REQ-2 [unwanted] If a route exists that is neither baseline nor declared, or a declared route is missing, then the harness shall report test failure naming the route.

### P1 · Registry
- REQ-3 [always] The system shall keep one canonical feature registry in `backend/modules/platform_flags/registry.py`. Each feature has:
  - a stable key (`lane.feature`, lowercase)
  - a description, owner and risk class (standard, protected, adult)
  - an audience kind
  - its platforms (mobile, web)
  - prerequisites, as other keys
  - a default of off
- REQ-4 [always] The registry shall contain an entry for every feature lane in the Tribe roadmap (posts, pages, events, files, search, notifications, chat, confessions, photos, video, live, games, Drive, opportunities, dating, AItools link). Each is off by default, and confessions and dating are marked risk class protected or adult.
- REQ-5 [always] The registry shall contain the five shell tabs. They are on by default, because they hold only empty states today.
- REQ-6 [unwanted] If two entries share a key, or an entry names a prerequisite that does not exist, then the system shall refuse to start and a unit test shall fail.

### P2 · Evaluation and guard
- REQ-7 [event] When a client calls `GET /api/v1/flags`, the system shall return, for that request's context (environment, campus, app version, account where known), one boolean per registry key and the registry version. The response is signed with a server HMAC so clients can cache it safely.
- REQ-8 [always] The system shall evaluate flags in this order: emergency off, then expired overrides ignored, then account override, then campus rule, then app-version rule, then environment rule, then default. Any evaluation error means off.
- REQ-9 [unwanted] If a request reaches a route guarded by a flag that is off for that context, then the system shall return 404 with the RFC 9457 problem shape, without reading or writing any feature data.
- REQ-10 [unwanted] If a client sends an unknown flag key or an app version below the supported minimum, then the system shall treat that feature as off.
- REQ-11 [unwanted] If a prerequisite flag is off, then the system shall treat every dependent flag as off.

### P3 · Changes, overrides, emergency
- REQ-12 [event] When an operator changes a flag through the documented command-line tool, the system shall write an append-only audit entry: who (operator name), what, old value, new value, reason, UTC time. No admin web route exists until accounts exist (Tribe 8).
- REQ-13 [event] When an operator sets a temporary override, the system shall require an expiry within 30 days and stop applying the override after that time.
- REQ-14 [event] When an operator triggers emergency off for a feature or a risk class, the system shall make every matching guarded route return 404 within 5 seconds, everywhere, and keep reporting and safety routes available.
- REQ-15 [always] The system shall never delete or edit an audit entry.

### P4 · Client
- REQ-16 [event] When the app starts, the system shall fetch `/api/v1/flags`, verify its signature, and apply it to the shell's navigation registry.
- REQ-17 [unwanted] If the flag fetch fails or the signature is invalid, then the system shall use the last verified copy. Without one, it uses the built-in defaults. It never turns a feature on because of a failure.
- REQ-18 [event] When a tab's flag is off, the system shall hide that tab without leaving a gap. Deep links to it show the "not available" screen from Tribe 4.

### P5 · Evidence
- REQ-19 [event] When the phase completes, the system shall save in `docs/evidence/tribe/phase-005/`:
  - the registry listing
  - the evaluation-order tests
  - a direct-API test against an off feature (404, zero database writes)
  - emergency-off timing
  - override expiry, signature tamper and old-client tests
- REQ-20 [always] The system shall change only:
  - `backend/modules/platform_flags/`
  - `backend/tests/harness/` (P0 + flag checks)
  - one `include_router` line in `backend/server.py`
  - `mobile/src/shell/` and `mobile/src/flags/`
  - `docs/evidence/tribe/phase-005/` and `docs/decisions/`

## Quality requirements
```
Q-1  Tag: Safety.Isolation
     Scale: count of changed files outside REQ-20
     Meter: git diff --name-only against the Tribe 4 final commit
     Must: 0
     Plan: 0
Q-2  Tag: Safety.FailClosed
     Scale: count of feature-on results under injected evaluation errors, bad signatures, unknown keys, old clients
     Meter: unit and API tests, 100 cases
     Must: 0
     Plan: 0
Q-3  Tag: Speed.EmergencyOff
     Scale: seconds from emergency-off command until every guarded route returns 404
     Meter: 5 timed runs on preview
     Must: 5 s
     Plan: 1 s
Q-4  Tag: Speed.Evaluate
     Scale: p95 milliseconds for GET /api/v1/flags on preview
     Meter: 200 requests
     Must: 150 ms (estimate)
     Plan: 40 ms (estimate)
```
