# Tribe 12 — API protocol II

- **Phase version:** phase-12
- **Overall goal:**
  - App builds N and N-1 both work, and builds that are too old get a clear upgrade boundary with privacy-safe defaults.
  - The published `/api/openapi.json` matches reality, and a breaking drift fails the tests before any candidate is cut.
  - Every error uses RFC 9457.
  - One degraded endpoint can be fenced without hurting the others, while the emergency and account-security checks keep their own quota.
- **Pocket cards:** `plan/tribe/pockets/tribe-012.md` (CS-160, CS-161, CS-162).
- **Owns:** `backend/modules/platform_api/`, a shared contract.
- **Decisions:** D-33, D-39, D-42, D-43 (Tribe 12 choices).
- **Starts from:** T11-C1.
  - Clients already send `x-tribe-app-version: 1.0.0`.
  - Identity flags are gated by app version.
  - FastAPI's default 422 body (`{"detail":[…]}`) is still used for validation errors. Any 404 or 405 is already canonical (D-33).

**Pockets, one commit each:**
- **P1** · CS-160 · Client build registry and policy
- **P2** · CS-161 · Contract snapshot, parity check, canonical 422
- **P3** · CS-162 · Endpoint fences
- **P4** · Expo: upgrade screen, deprecation notice, fenced message
- **Then 12w** (web agent): the same on the web

## Functional requirements

### P1 · Client builds
- REQ-1 [always] The system shall keep one client-build registry. Each entry has a platform (ios, android or web), a version, a stage (`current`, `supported`, `deprecated` or `blocked`) and a support-window end date.
- REQ-2 [event] When a request carries a version whose stage is `deprecated`, the system shall add `Deprecation` and `Sunset` headers and otherwise serve it normally.
- REQ-3 [unwanted] If a request carries a version whose stage is `blocked`, then the system shall refuse state-changing requests with `426` problem `upgrade_required`, and serve only privacy-safe reads. Sign-out and account security always keep working.
- REQ-4 [unwanted] If a request carries no version, or one the registry doesn't know, then the system shall treat it as the oldest supported build with privacy-safe defaults. New feature flags stay off, as today, and its traffic is counted by platform and version in coarse buckets.
- REQ-5 [unwanted] If an outdated client sends an old payload shape (the CS-160 race), then the system shall answer either a typed 4xx problem or `426`, never a 500, and never a partial write.

### P2 · Contract parity
- REQ-6 [always] The system shall keep the OpenAPI contract snapshot in `docs/contracts/openapi.json` and record it in every release manifest.
- REQ-7 [unwanted] If the served OpenAPI differs from the snapshot in a non-additive way, then the system shall fail the contract test and refuse to cut the candidate. Non-additive means any of these:
  - a removed path, method or field;
  - a changed type;
  - a new required request field;
  - an optional response field made required.
- REQ-8 [always] The system shall check every client's declared API use against the contract of the last Released candidate (the N-1 server). Declared use means the endpoints and fields listed in one contract file per client, for mobile and for web. So a new client never requires a field that the N-1 server doesn't send (the CS-161 race).
- REQ-9 [always] The system shall answer validation errors as RFC 9457 problem+json, with an `errors` list of field and reason, and every other error in the canonical shape as well. A test sweeps every route for non-problem error bodies.

### P3 · Fences
- REQ-10 [event] When the operator fences a route, the system shall apply the fence within 5 s, with a reason and an expiry, written to the audit. A fence is either `throttle` (a lower rate cap) or `disabled`, and it is reversible with one command.
- REQ-11 [state] While a route is disabled, the system shall answer `503` problem `endpoint_fenced` with `Retry-After`, and every other route keeps working.
- REQ-12 [always] The system shall let designated emergency callers pass a fence on a shared route, under their own independent quota (the CS-162 race). Those callers are account-security actions, operator checks and, later, moderation surfaces.
- REQ-13 [always] The system shall make fences work in every environment where signed flags can be changed, including emergency-off. There is no second control channel.

### P4 · Expo
- REQ-14 [event] When the app gets `426 upgrade_required`, the system shall show a plain "Update Tribe to keep going" screen in English and Hindi, and keep sign-out reachable.
- REQ-15 [event] When the app gets `endpoint_fenced`, the system shall show the same calm "Try again in a moment" message as Tribe 11, honouring `Retry-After`.
- REQ-16 [event] When responses carry `Deprecation`, the system shall show one dismissible "A new version is available" notice per session.

### Boundaries
- REQ-17 [always] The system shall change only:
  - `backend/modules/platform_api/`
  - route-class and fence wiring in owning modules
  - `server.py` (the exception handler for 422)
  - `backend/modules/platform_flags/registry.py` (fence keys, if fences ride on flags)
  - `docs/contracts/`
  - `backend/modules/platform_release/` (adding the snapshot to the manifest)
  - `backend/tests/`
  - the Expo client and screens in `mobile/src/` and `mobile/app/` (P4)
  - `docs/`

  This is a shared contract, so it needs an impact list, including every client that reads a 422 body.

## Quality requirements
```
Q-1  Tag: Compat.NMinus1
     Scale: failed journeys for an N-1 client fixture against the N server, and for the N client against the N-1 server
     Meter: client fixtures replaying the Tribe 8–11 API flows
     Must: 0
     Plan: 0
Q-2  Tag: Contract.Drift
     Scale: seeded breaking changes not caught by the contract test
     Meter: 6 seeded mutations, one per non-additive kind, plus 1 additive that must pass
     Must: 0 missed
     Plan: 0
Q-3  Tag: Errors.Canonical
     Scale: error responses that are not problem+json across every route × the error kinds it can return
     Meter: route sweep
     Must: 0
     Plan: 0
Q-4  Tag: Ops.FenceIsolation
     Scale: errors on unfenced routes and on emergency callers while one route is disabled under load
     Meter: load test
     Must: 0
     Plan: 0
Q-5  Tag: Ops.FenceSpeed
     Scale: seconds from the fence command until it takes effect, and from the clear command until it is lifted
     Meter: 5 timed runs
     Must: 5 s
     Plan: 2 s
```
