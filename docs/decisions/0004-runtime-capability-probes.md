# 0004 · Runtime capability probes: module, mounts and gates
- Status: Accepted
- Date: 2026-12-03 (UTC)
- Deciders: builder E1; rulings by the owner through root (Tribe 3 brief; mount and `/facts` rulings)
- Pocket / phase: Tribe 3 P0–P6

## Context
- Tribe 3 has to replace assumptions with facts (`plan/03-emergent-fit.md` §2–3).
- The owner had already deployed production, so any probe code that ships must be inert there (REQ-22).
- A WebSocket through the public URL and a readable deployed D-01 answer both need routes in the live backend process. The ingress sends only `/api/*` to port 8001 (observed, U-01c evidence).

## Decision
1. **Module.** All probe code lives in `backend/modules/platform_probe/`.
   - The harness runs the probes as checks: profile `synthetic-write`; under `read-only` they report "missing access".
   - The only harness changes are probe registration:
     - the probe check lists
     - the `tribe_probe_*` prefix allowed in `db.writes_confined`
     - WebSocket routes counted in the route table (method `WS`)
     - one `ADDED_PATHS` line
2. **Mount.** One line in `backend/server.py` mounts the probe router with `include_in_schema=False`. This is a shared-contract mount, like U-01. `/api/openapi.json` stays identical to baseline.
3. **Token gate.** Every probe route except `/facts` needs a single-use token `pt1.<run>.<secret>` in the `x-probe-token` header.
   - The token is minted by the harness in its own `tribe_probe_<run>` database.
   - Only its SHA-256 is stored, with a TTL of at most 300 s. It is consumed with one atomic `find_one_and_update`.
   - Without a valid token:
     - HTTP routes return the plain 404 of an unknown route.
     - The WebSocket handshake gets 403. That is exactly what an unknown WebSocket path gets on this uvicorn version, which has no denial-response support, so a refusal reveals nothing (observed).
   - A token for a database that does not exist matches nothing and creates nothing, so deployed copies stay inert.
4. **`/api/v1/probe/facts`: the single public exception** (owner ruling).
   - It needs no token and returns exactly `{"db_topology", "transactions"}`.
   - It sends `Cache-Control: no-store` and returns 404 for every non-GET method.
   - Rate limit: 10 requests per minute per client, keyed by the right-most `X-Forwarded-For` entry. The nearest proxy appends that entry, so client-supplied entries to its left are ignored. A global cap of 60 per minute bounds anything that slips through. The limiter fails closed.
     - **Open question:** whether that entry is the client address or a shared edge or ingress hop has not been checked (testing iteration 3). If it is a shared hop, the per-client limit acts as a global 10 per minute. That still fails safe.
   - It never writes. `transactions` is derived from topology and version (replica set ≥ 4.0, sharded ≥ 4.2, never standalone).
   - The P1 probe asserts that this derivation matches a real transaction attempt.
5. **Realtime.** WebSocket is a hint only. Correctness comes from `GET …?after_seq` catch-up. If a later environment blocks WebSocket, the fallback is foreground polling with the same `after_seq` cursor.
6. **Probe hygiene.**
   - Only fixed collections inside `tribe_probe_*`, dropped by the final check.
   - Storage probes never write (see 0006).
   - Spawned processes (worker, probe API) run on a free local port in their own session, and are always killed.
   - The shared backend is never stopped (standing rule).

## Consequences
- **Removal:** delete the `server.py` mount line, the `ADDED_PATHS` probe line, the two probe registration lines in `checks.py`, and the folder.
- **What a deploy exposes:** only the two-key `/facts` answer.
- **Incident:** the first P1/P2 versions crashed the shared mongod by exhausting its 1024 file handles (see `docs/evidence/tribe/phase-003/incident-mongod-crash.md`). Probes and product code must use fixed collections.
