# ADR (P001-V): switching the preview to the new stack

- **Status:** proposed by mobile_dev in P001; E3 approves under delegation.
- **Applies to:** (a) the preview `/api` → NestJS in **P002**; (b) the Expo preview → the new Android app in **P006**.
- **Evidence:** `findings.md` sections H, I, J and S.

## Context (measured in P001)
1. **Fixed routing.** The preview ingress reaches the pod on exactly three paths:
   - `/api/*` → :8001;
   - `/` → :3000;
   - the Expo host → :3001.
   - Side ports are not reachable from outside: `https://<preview-host>:8002` gives no answer.
2. **The platform owns the start-up.**
   - It writes `/etc/supervisor/conf.d/supervisord.conf` at every pod start (mtime = PID 1 start).
   - `/etc` and `/usr` live on the overlay and are lost on restart; `/app` and `/root` persist.
   - The programs it starts are fixed:
     - `backend` = `uvicorn server:app --host 0.0.0.0 --port 8001 --workers 1 --reload` in `/app/backend`;
     - `mobile` = `yarn expo start --port 3001` in `/app/mobile`.
3. **The `backend` program runs with `--reload`.** A changed file under `/app/backend` is picked up without any supervisor action. The scratch rehearsal switched in 686 ms and rolled back in 678 ms.
4. **PostgreSQL does not start by itself after a pod restart.** `/app/scripts/pg-bootstrap.sh` (idempotent, proven from zero twice) has to be called by something the platform starts.

## The ladder, evaluated

| Rung | Works now | Survives a pod restart | Reversible | Verdict |
|---|---|---|---|---|
| 1. A supervisor program on :8001 (edit or replace `[program:backend]`, or add a conf) | Yes. A side-port conf was added and autorestarted, and the legacy PIDs did not change (measured) | **No.** `/etc` is rewritten or lost at pod start (inferred from measured facts) | Yes | Rejected as the primary method. Allowed only as a temporary aid within one pod life |
| 2. A reverse-proxy shim as `/app/backend/server.py` | Yes: proxied `/api/*` unchanged; the simulated restart came up in 950 ms with PostgreSQL bootstrap and the NestJS child (measured) | **Yes.** The platform's own `backend` program starts it from `/app/backend` (inferred; this is the same mechanism that keeps legacy alive today) | Yes: one file restored from the tag (rehearsed, 678–700 ms) | **Chosen for P002** |
| 3. External hosting (AWS or GCP Mumbai, Supabase) | Not tried (needs an account, V-05) | Yes | Yes | **The production path**, after the owner's visit; not for preview |

## Decision (a): the preview `/api` → NestJS (P002)

**Method:** rung 2. `/app/backend/server.py` becomes a thin process host and proxy (target under 150 lines):
1. **On startup:**
   - run `bash /app/scripts/pg-bootstrap.sh` and log its result;
   - run the DB migrations (`db/migrations`, up only, idempotent);
   - start the NestJS API (`/app/apps/api`, on 127.0.0.1:8002) and the worker (`/app/apps/worker`) as child processes, **only if** `GET http://127.0.0.1:8002/health` does not already answer. This guard prevents duplicate children on a `--reload` restart;
   - wait at most 30 s for `/health` 200.
2. **Proxy** every `/api/*` request to `http://127.0.0.1:8002` as a streaming proxy:
   - hop-by-hop headers stripped;
   - bodies of 1 MB or less not chunked;
   - a `502` problem+json response if NestJS is down.
3. **Child supervision** is done by the shim: restart a dead child with exponential backoff (from 1 s up to 30 s), and log every restart.
4. **What moves aside:** the legacy Python package stays in `/app/backend` untouched, because only `server.py` changes. The legacy Mongo data stays in `/data/db` untouched.
5. **What does not change:**
   - `/app/backend/.env` keeps `MONGO_URL`;
   - the new stack reads `DATABASE_URL` from `/app/.pgdata-app.env` (git-ignored);
   - no URL or port in any `.env` is edited.

**Order (P002):**
1. Build NestJS and the worker on side ports, test-first, until their suites are green, with the shim **not** live.
2. Run the shim on a side port (for example :8005) against the real NestJS, and run the full API suite through it.
3. Record the read-only legacy counts and the probe output (`/app/scripts/legacy-counts.py`, `legacy-probe.sh`).
4. **Switch:** copy the shim over `/app/backend/server.py`. `--reload` applies it; no supervisor command is needed.
5. Verify (next section). If any check fails, roll back at once.
6. Record the counts again (they must be identical) and commit.

**Verification after the switch:**
- `curl $PREVIEW/api/health` → 200 with NestJS's body (`{"ok":true,"db":true}`), 3 samples;
- the API contract suite passes through the preview URL;
- a `POST` with a body over 64 KB → `413` (the body limit holds through the proxy);
- the PostgreSQL row written before the switch can be read through the API;
- the legacy counts are unchanged.

**Restart test (must pass in P002):**
- `sudo supervisorctl restart backend` → `/api/health` 200 within 30 s;
- kill the NestJS child → back within 30 s;
- `pg-bootstrap.sh stop` → the shim's next health check restarts it within 30 s.

**Rollback (rehearsed in P001, 678–700 ms on the scratch copy):**
```
cd /app && git checkout legacy/tribe-21-final -- backend/server.py
```
- `--reload` reloads legacy FastAPI; no supervisor action is needed.
- If it does not, run `sudo supervisorctl restart backend`.
- Then verify that `bash /app/scripts/legacy-probe.sh` gives all 200, and that `/api/openapi.json` is 58,572 bytes again.
- The NestJS children are left running on :8002 (harmless) and can be stopped later.
- **Rehearse this rollback once on the real path in P002, before it counts as done.**

## Decision (b): the Expo preview → the new app (P006)

**Method:**
- The platform's `mobile` program runs `yarn expo start --port 3001` in `/app/mobile`, and the Publish flow reads `/app/mobile`.
- So the new app **replaces the contents of `/app/mobile`**. There is no other path that both the preview and Publish will use (inferred from the platform rules; measured that no other Expo program exists).
- The legacy app is kept in git (tag `legacy/tribe-21-final`) and is not copied to another folder (no duplicate node_modules on a 6.4 GB disk).

**Order (P006):**
1. Build the new app in `/app/apps/mobile-next` (a scratch name) and check it with `npx expo export --platform android --no-bytecode` and the unit tests. Hermes bytecode cannot be compiled on this arm64 pod (measured); EAS compiles it (V-19).
2. Run it on a side port: `npx expo start --port 3002`, inside the pod only.
3. Record the legacy counts.
4. **Switch:**
   - stop `mobile` (`sudo supervisorctl stop mobile`);
   - move the new app's files into `/app/mobile`, keeping `.env` (`EXPO_PACKAGER_PROXY_URL`, `EXPO_PACKAGER_HOSTNAME` and `EXPO_PUBLIC_BACKEND_URL` are protected), the `metro.config.js` contract, and the `app.json` identifiers (V-12);
   - `yarn install`;
   - `sudo supervisorctl start mobile`.
5. Verify (next section).

**Verification:**
- the Expo preview `/` → 200;
- the Android bundle URL → 200 (`expo export` already proved it compiles);
- Expo Go on a real phone opens the app and its first API call returns 200 through `/api` (this is the owner's or tester's device check);
- `git diff legacy/tribe-21-final -- backend frontend` is still empty apart from `backend/server.py`.

**Rollback:**
```
sudo supervisorctl stop mobile
cd /app && git checkout legacy/tribe-21-final -- mobile && git clean -fd mobile
cd /app/mobile && yarn install --frozen-lockfile
sudo supervisorctl start mobile
```
- Then verify that `legacy-probe.sh` shows `expo preview /` 200 and the web bundle 200.
- `git clean` is limited to `mobile/` and runs only after P006's files are committed, so nothing is lost.
- Rehearse this in P006 before the switch counts as done.

## What survives a restart (summary)

| Thing | Survives a pod restart? | How |
|---|---|---|
| `/app/**` (code, `.pgdata`, scripts) | Yes (measured: persistent mount) | — |
| apt packages (PostgreSQL, FFmpeg) | No (inferred) | `pg-bootstrap.sh` reinstalls them; FFmpeg needs the same treatment in the worker's start check (P002+) |
| `/etc/supervisor/conf.d/*` additions | No (inferred) | Not used |
| The shim in `/app/backend/server.py` | Yes (inferred: the platform's own program) | Starts PostgreSQL, NestJS and the worker |
| `/tmp` | No (measured) | Never store state there |

## Consequences
- **One process tree:** NestJS and the worker run as children of the platform's `backend` program during preview. Production (V-05) runs them as separate services.
- **Shared cgroup:** all of preview shares one 4-CPU, 8 GiB cgroup. Heavy jobs (FFmpeg) must be limited to one at a time in preview.
- **`--reload` cost:** preview requests pay ~40 ms from uvicorn `--reload` (measured; legacy pays it today). It is not counted against the API's own p95 targets, which are measured at the NestJS port.
