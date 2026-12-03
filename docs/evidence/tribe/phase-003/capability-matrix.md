# Tribe 3 · Capability matrix

Generated from `runs/run_20261203t091622z_fbf4a1.json` (profile synthetic-write, commit `f643c76e16b55faab3721109f8e2e6bc75596fc9`, run started 2026-12-03T09:16:22.847611Z). Do not edit by hand: re-run `python -m modules.platform_probe.matrix <run file>`.

Legend:
- **Observed**: the fact was proved here, by a probe in this run or by the recorded command it links to.
- **Blocked**: proved not available here; the fallback is named.
- **Unknown: needs deploy or human check**: cannot be decided here; the exact check is named.

A row's label is the most cautious label among its capabilities.

Counts: Observed 7 · Blocked 2 · Unknown 13 (of 22).

| ID | Unknown | Label | Summary | Fallback / check | Evidence |
|---|---|---|---|---|---|
| U-01 | Database transactions (commit + rollback) | Blocked | multi-document transactions (preview): Blocked; D-01 embedded outbox + fenced relay (preview): Observed | D-01: single-document atomic write + embedded pending_events outbox moved by a fenced relay (decision 0005) | `runs/run_20261203t091622z_fbf4a1.json` |
| U-02 | Database version and topology | Observed | server version and topology (preview): Observed | - | `runs/run_20261203t091622z_fbf4a1.json` |
| U-03 | Unique / partial-unique indexes and conditional capacity under concurrency | Observed | unique, partial-unique and conditional-capacity races: Observed | - | `runs/run_20261203t091622z_fbf4a1.json` |
| U-04 | Separate background worker process | Unknown: needs deploy or human check | separate worker process beside an API process (preview pod): Observed; worker process in the deployed environment: Unknown | after deploy: ask support whether a second long-running process can be declared; meanwhile run the relay inside the API process with the fenced lease (works with N replicas) | `runs/run_20261203t091622z_fbf4a1.json` |
| U-05 | Scheduled jobs | Unknown: needs deploy or human check | in-process interval scheduler in the worker (preview): Observed; platform scheduled jobs (cron) in deploy: Unknown | ask Emergent support for scheduled-job support in deploy; until then due jobs are rows claimed by the worker's own scheduler | `runs/run_20261203t091622z_fbf4a1.json` |
| U-06 | WebSocket through the ingress | Observed | WebSocket through the public preview URL: Observed | - | `runs/run_20261203t091622z_fbf4a1.json` |
| U-07 | Object storage: private objects, grants, deletion | Blocked | anonymous read denied (Emergent Object Storage): Observed; private write (Emergent Object Storage): Blocked; time-limited read grants (presigned URLs): Blocked; read denied after delete; time to denial: Blocked; TIGRIS_* client in server.py: Observed | owner approves adding EMERGENT_LLM_KEY to backend config in a storage pocket (Tribe 16); then re-run this probe with one 1-byte object (decision 0006) / backend-proxied reads only: the API checks the actor and a DB file record (is_deleted) on every read and streams bytes; short-lived app-issued grant tokens instead of presigned URLs (decision 0006) / soft-delete flag checked by the proxy on every read: denial at the next request (0 s); bytes are retained, so retention and erasure need a provider deletion path (decision 0006) | `runs/run_20261203t091622z_fbf4a1.json` |
| U-08 | Secrets flow preview -> deploy | Unknown: needs deploy or human check | secrets flow preview -> deploy: Unknown | after deploy: Deployment panel -> Secrets lists the backend/.env names (names only) | `runs/run_20261203t091622z_fbf4a1.json` |
| U-09 | Managed email and push | Unknown: needs deploy or human check | managed integrations present (by name): Observed; managed email (college OTP): Unknown; managed push: Unknown | Tribe 23: call integration_expert for Emergent-managed email, add the named key, send one synthetic email to an owner test inbox / after deploy + native build: register one test device and receive one content-neutral push | `runs/run_20261203t091622z_fbf4a1.json` |
| U-10 | OAuth callback URLs | Unknown: needs deploy or human check | OAuth callback URL shape: Observed; OAuth callbacks registered with a provider: Unknown | Tribe 8: register preview and production callbacks; sign in once on each host | `runs/run_20261203t091622z_fbf4a1.json` |
| U-11 | GitHub export | Unknown: needs deploy or human check | GitHub export from a reproducible commit: Unknown | owner: Save to GitHub, then compare the exported HEAD with git rev-parse HEAD | `runs/run_20261203t091622z_fbf4a1.json` |
| U-12 | Region and data residency | Unknown: needs deploy or human check | database and storage region: Unknown | ask Emergent support for database and object-storage regions (D-22) | `runs/run_20261203t091622z_fbf4a1.json` |
| U-13 | One commit per pocket vs platform auto-commits | Observed | Platform commits (e.g. c1fbe70, 5465d97) land between pockets; every pocket commit is made with an explicit path list, so none mixes in platform changes | - | `git log; phase-002/summary.md` |
| U-14 | Upgrade the 19 out-of-date Expo packages | Unknown: needs deploy or human check | expo-doctor: 19 packages behind SDK expectations (unchanged, not in Tribe 3 scope) | owner ruling, then Tribe 6 clean candidate build | `docs/evidence/tribe/phase-001/commands.md` |
| U-15 | Mobile type-check baseline failure | Observed | tsc --noEmit fails with 3 errors in mobile/src/theme.ts (baseline failure, untouched) | - | `docs/evidence/tribe/phase-001/commands.md` |
| U-16 | Existing write path POST /api/status | Observed | POST /api/status works with the baseline shape, in a throwaway database | - | `phase-002/summary.md (synthetic.status_post_parity)` |
| U-17 | Native device parity with the web preview | Unknown: needs deploy or human check | only the web preview was captured | Tribe 4: open the app in Expo Go on one iOS and one Android device | `docs/evidence/tribe/phase-001/baseline.md` |
| U-18 | Staging environment and spend ceiling | Unknown: needs deploy or human check | no staging environment exists; D-17 chose Emergent deploy for the pilot | owner: approve a staging target before Tribe 91-92 | `plan/02-decision-register.md D-17` |
| U-19 | How the web port is served in deploy | Unknown: needs deploy or human check | preview: non-/api paths on the backend host go to the web dev server | after the web port exists: GET / on both production hosts | `docs/evidence/tribe/phase-001/route-matrix.md` |
| U-20 | Sign-in method and minimum age | Unknown: needs deploy or human check | no auth or roles exist | owner decisions D-02 and D-03 (Tribe 8) | `docs/evidence/tribe/phase-001/route-matrix.md` |
| U-21 | Start screen logs the backend URL | Observed | mobile/app/index.tsx still logs EXPO_PUBLIC_BACKEND_URL (untouched) | - | `docs/evidence/tribe/phase-001/route-matrix.md` |
| U-22 | Production facts observable through public URLs | Unknown: needs deploy or human check | production facts via public URLs: Observed; deployed database topology and transactions via /api/v1/probe/facts: Unknown | after the next deploy: GET /api/v1/probe/facts on both production hosts; expect exactly db_topology and transactions | `runs/run_20261203t091622z_fbf4a1.json` |

## Capability details (from the run file)

| ID | Capability | Label | Detail | Fallback / check |
|---|---|---|---|---|
| U-01 | multi-document transactions (preview) | Blocked | refused by the server (code 20) | D-01: single-document atomic write + embedded pending_events outbox moved by a fenced relay (decision 0005) |
| U-01 | D-01 embedded outbox + fenced relay (preview) | Observed | kill-mid-move 20x and two relays 20x: 0 violations; outbox p95 13.0 ms over 200 writes | - |
| U-02 | server version and topology (preview) | Observed | MongoDB 7.0.48, standalone | - |
| U-03 | unique, partial-unique and conditional-capacity races | Observed | 20 reps x 50 racers: unique 1 winner, partial-unique 1 current, capacity exactly 10; violations 0 | - |
| U-04 | separate worker process beside an API process (preview pod) | Observed | worker kept beating across a restart of a separate API process (31 beats) | - |
| U-04 | worker process in the deployed environment | Unknown | deploy runs fixed processes; no way to add one from here | after deploy: ask support whether a second long-running process can be declared; meanwhile run the relay inside the API process with the fenced lease (works with N replicas) |
| U-05 | in-process interval scheduler in the worker (preview) | Observed | 3/3 ticks, drift ms [19.2, 39.9, 47.4] | - |
| U-05 | platform scheduled jobs (cron) in deploy | Unknown | a platform webhook cron program exists in the preview pod; its contract is not documented | ask Emergent support for scheduled-job support in deploy; until then due jobs are rows claimed by the worker's own scheduler |
| U-06 | WebSocket through the public preview URL | Observed | connected True, round trip True, disconnect noticed True; refused handshakes: no token 403, reused 403, unknown path 403 | - |
| U-07 | anonymous read denied (Emergent Object Storage) | Observed | no storage key -> HTTP 400; unknown storage key -> HTTP 503; unauthenticated init -> HTTP 400 | - |
| U-07 | private write (Emergent Object Storage) | Blocked | EMERGENT_LLM_KEY is absent from backend/.env and from the backend process environment | owner approves adding EMERGENT_LLM_KEY to backend config in a storage pocket (Tribe 16); then re-run this probe with one 1-byte object (decision 0006) |
| U-07 | time-limited read grants (presigned URLs) | Blocked | reported by the integration playbook: no presigned URLs; all access goes through the backend | backend-proxied reads only: the API checks the actor and a DB file record (is_deleted) on every read and streams bytes; short-lived app-issued grant tokens instead of presigned URLs (decision 0006) |
| U-07 | read denied after delete; time to denial | Blocked | reported by the integration playbook: no delete API (soft-delete in the database only) | soft-delete flag checked by the proxy on every read: denial at the next request (0 s); bytes are retained, so retention and erasure need a provider deletion path (decision 0006) |
| U-07 | TIGRIS_* client in server.py | Observed | unused baseline config: {'TIGRIS_ENDPOINT': 'set', 'TIGRIS_ACCESS_KEY_ID': 'empty', 'TIGRIS_SECRET_ACCESS_KEY': 'empty', 'TIGRIS_BUCKET': 'set'}; no route uses the client; left untouched | - |
| U-08 | secrets flow preview -> deploy | Unknown | only reported by the platform brief | after deploy: Deployment panel -> Secrets lists the backend/.env names (names only) |
| U-09 | managed integrations present (by name) | Observed | pushed secrets file has 0 name(s); backend/.env names ['CORS_ORIGINS', 'DB_NAME', 'MONGO_URL', 'TIGRIS_ACCESS_KEY_ID', 'TIGRIS_BUCKET', 'TIGRIS_ENDPOINT', 'TIGRIS_SECRET_ACCESS_KEY']; missing per integration: {'object storage (Emergent Object Storage)': ['EMERGENT_LLM_KEY'], 'email (Emergent-managed Resend)': ['EMERGENT_LLM_KEY'], 'push (Emergent-managed push)': ['EMERGENT_PUSH_KEY'], 'Google sign-in (Emergent-managed auth)': []} | - |
| U-09 | managed email (college OTP) | Unknown | no email integration is configured yet | Tribe 23: call integration_expert for Emergent-managed email, add the named key, send one synthetic email to an owner test inbox |
| U-09 | managed push | Unknown | push works only in a deployed build on a real device | after deploy + native build: register one test device and receive one content-neutral push |
| U-10 | OAuth callback URL shape | Observed | public preview host arrives as X-Forwarded-Host <app>.preview.emergentagent.com (scheme https); callback shape: https + <app>.preview.emergentagent.com + /api/v1/auth/<provider>/callback; deploy shape: <app>.emergent.host or the custom domain | - |
| U-10 | OAuth callbacks registered with a provider | Unknown | no sign-in exists yet | Tribe 8: register preview and production callbacks; sign in once on each host |
| U-11 | GitHub export from a reproducible commit | Unknown | needs the owner's GitHub action | owner: Save to GitHub, then compare the exported HEAD with git rev-parse HEAD |
| U-12 | database and storage region | Unknown | not exposed: no region in env names, server info or storage responses; edge headers only show the CDN location near the caller | ask Emergent support for database and object-storage regions (D-22) |
| U-22 | production facts via public URLs | Observed | statuses tribe-campus.emergent.host/api/ 200; tribe-campus.emergent.host/api/openapi.json 404; tribe-campus.emergent.host/api/v1/export/ 200; tribe-campus.emergent.host/api/v1/probe/facts 404; billpe.ai/api/ 200; billpe.ai/api/openapi.json 404; billpe.ai/api/v1/export/ 200; billpe.ai/api/v1/probe/facts 404 | - |
| U-22 | deployed database topology and transactions via /api/v1/probe/facts | Unknown | route not deployed yet (production runs an older commit) | after the next deploy: GET /api/v1/probe/facts on both production hosts; expect exactly db_topology and transactions |

## Invariants (Q-3) and outbox latency (Q-5)

- Database races: 20 reps x 50 racers; violations **0**; unguarded control overshot to 50/10.
- Relay killed mid-move: 20 reps; violations **0**.
- Two relays: 20 reps; violations **0**; stale writes rejected 540.
- Outbox latency over 200 writes: p50 8.0 ms, **p95 13.0 ms**, max 14.0 ms (Must 2000, Plan 250); violations 0.

## Production observations (addendum, 2026-12-03 UTC, after the T8-C1 deploy)
This section was added by hand on root's instruction: the generator takes only probe run files. Anyone who regenerates this file must keep this section.

| ID | Capability | Label | Detail | Source |
|---|---|---|---|---|
| U-02 | database topology (production) | Observed | `db_topology: replica_set` | root's external `GET /api/v1/probe/facts` on `https://billpe.ai` and `https://tribe-campus.emergent.host` |
| U-22 | deployed topology and transactions via `/api/v1/probe/facts` | Observed | `{"db_topology":"replica_set","transactions":true}`; the reply has exactly these two keys | same |
| U-01 | multi-document transactions (production) | Observed | `transactions: true` | same |

- **Preview stays standalone** (U-02 preview: MongoDB 7.0.48, standalone). U-01 preview stays Blocked.
- **D-01 is unchanged** (decision 0005): production transactions are adopted only through a new record that supersedes 0005.
