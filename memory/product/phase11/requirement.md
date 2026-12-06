# Tribe 11 — API protocol I

- **Phase version:** phase-11
- **Overall goal:**
  - Writes are safe to retry.
  - Lists page consistently, and a tampered cursor can never widen what a person sees.
  - Every caller has a budget. Busy reads can never starve sign-in or account security, and one shared campus IP (NAT) can never lock out a whole campus.
- **Pocket cards:** `plan/tribe/pockets/tribe-011.md` (CS-157, CS-158, CS-159).
- **Owns:** `backend/modules/platform_api/`. This is a **shared contract**.
- **Decisions:** D-33 (one 404 shape), D-39 (mixed versions), D-41 (cache: measure first), D-42 (Tribe 11 choices).
- **Starts from:** T10-C1. Known debt this phase pays off: identity rate keys use the **first** `X-Forwarded-For` entry (`identity/routes.py:80`), which a client can choose. `platform_probe` already uses the right-most trusted hop.

**Pockets, one commit each:**
- **P1** · CS-157 · Idempotency protocol
- **P2** · CS-158 · Shared cursor codec
- **P3** · CS-159 · Caller budgets, load shedding and priority lanes, plus the trusted client-IP fix
- **P4** · Expo API client: idempotency keys and Retry-After handling
- **Then 11w** (web agent): the same client behaviour on the web

## Functional requirements

### P1 · Idempotency
- REQ-1 [event] When a state-changing request carries `Idempotency-Key` (16–64 characters from `[A-Za-z0-9_-]`), the system shall store the following in `api_idempotency` for 24 h:
  - the scope: the actor, or for anonymous routes the hashed route subject;
  - the route ID;
  - the key;
  - a fingerprint of the method, route and canonical body;
  - the final status and body.
- REQ-2 [event] When the same scope, route and key arrive again with the same fingerprint, the system shall return the stored status and body with `Idempotent-Replayed: true`, and run no side effect a second time.
- REQ-3 [unwanted] If the same scope, route and key arrive with a different fingerprint (the CS-157 race), then the system shall answer `409` problem `idempotency_conflict` and change nothing.
- REQ-4 [unwanted] If a request with the same key is still in flight, then the system shall answer `409` problem `idempotency_in_progress` with `Retry-After`.
- REQ-5 [always] The system shall keep `Idempotency-Key` optional. Requests without it behave exactly as today, so old clients keep working.
- REQ-6 [always] The system shall apply the protocol to every existing state-changing identity route except the OTP code request. For the code request, the existing per-address limits already guard duplicates; it gets the protocol only if that is measured safe.

### P2 · Cursors
- REQ-7 [always] The system shall encode every list cursor with one codec. The cursor is an opaque, signed (HMAC) token carrying a version, the route, a filter digest, the actor, the sort-key values and an expiry of 15 min.
- REQ-8 [unwanted] If a cursor is tampered with, expired, or belongs to another actor, route or filter, then the system shall answer `400` problem `invalid_cursor` and never return wider results.
- REQ-9 [always] The system shall re-check authorization on every page. The actor's scope is applied by the server whatever the cursor says.
- REQ-10 [always] The system shall order with a unique tie-break `(sort key, _id)`. While items are inserted between page requests, there are no duplicates and no skipped existing items. New items appear on the next first-page load, and this mode is documented.
- REQ-11 [always] The system shall move the Devices list to the codec. It still accepts a Tribe 9 cursor until that cursor expires, so mixed app versions keep paging.

### P3 · Budgets
- REQ-12 [always] The system shall give every route a class:
  - `priority`: sign-in, session, sign-out, lock and account security;
  - `protected`: authenticated reads and writes;
  - `public`.

  Each class has a body-size limit (413 problem), a deadline (504 problem) and a concurrency cap.
- REQ-13 [unwanted] If a class is at its concurrency cap, then the system shall shed at once with `503` problem and `Retry-After`. There is no unbounded queue, and the `priority` class keeps its reserved capacity.
- REQ-14 [unwanted] If an actor exceeds its rate budget, then the system shall answer `429` problem with `Retry-After`.
- REQ-15 [always] The system shall budget authenticated traffic by actor first. Per-IP limits are only a high ceiling, so 300 students behind one campus NAT can all be served.
- REQ-16 [always] The system shall derive the client IP from the right-most trusted proxy hop, with one function shared with `platform_probe`, and use it for every IP-keyed limit, the identity limits included.

### P4 · Expo client
- REQ-17 [event] When the app sends a state-changing request, the system shall attach one `Idempotency-Key` per user action and reuse it on automatic retries.
- REQ-18 [event] When the app gets a 429 or 503 with `Retry-After`, the system shall wait at least that long, with jitter and at most 2 retries, then show a calm "Try again in a moment" message.

### Boundaries
- REQ-19 [always] The system shall change only:
  - `backend/modules/platform_api/` (new)
  - the route-class tags and wiring in owning modules' `routes.py`
  - `server.py` (middleware registration)
  - `identity/routes.py` (the client-IP function)
  - `platform_probe` (switch to the shared function)
  - Tribe 9's devices cursor
  - `backend/tests/`
  - the Expo API client in `mobile/src/` (P4)
  - `docs/`

  This is a shared-contract change, so it needs an impact list and a regression of every Tribe 1–10 suite.

## Quality requirements
```
Q-1  Tag: Correctness.NoDuplicateEffects
     Scale: duplicate side effects across 50 concurrent same-key retries per mutation route
     Meter: test per route
     Must: 0
     Plan: 0
Q-2  Tag: Correctness.Conflict
     Scale: share of same-key/different-body requests that get 409 idempotency_conflict
     Meter: test per route
     Must: 100%
     Plan: 100%
Q-3  Tag: Security.CursorWidening
     Scale: items returned outside the actor's scope across 1,000 fuzzed or tampered cursors
     Meter: fuzz test
     Must: 0
     Plan: 0
Q-4  Tag: Speed.PriorityLane
     Scale: p95 ms of the sign-in session start while the protected reads are saturated
     Meter: load at 2× the protected cap
     Must: 500 ms
     Plan: 150 ms (estimate)
Q-5  Tag: Safety.NoUnboundedQueue
     Scale: requests waiting beyond the cap
     Meter: saturation test
     Must: 0
     Plan: 0
Q-6  Tag: Access.CampusNAT
     Scale: share of 300 distinct actors behind one IP that are served within their own budgets
     Meter: synthetic test
     Must: 100%
     Plan: 100%
Q-7  Tag: Speed.Overhead
     Scale: p95 ms added by the protocol middleware to /api/v1/auth/me
     Meter: 200 calls before vs after
     Must: 10 ms
     Plan: 3 ms
```
