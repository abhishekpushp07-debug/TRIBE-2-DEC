# P001 Findings: preview proof and a safe freeze (POC)

**Builder:** mobile_dev, 2026-12-07.

**Labels:**
- **measured:** a command ran here and its output is quoted, or it is saved in `evidence/`;
- **inferred:** reasoned from measured facts;
- **guessed:** not verified.

**Evidence:** every measured line has its transcript in `try/P001/evidence/<file>`, or inline below. Outputs that were not saved to a log before pocket W are copied verbatim into `evidence/session-transcripts.md`. The spike code that produced it was deleted in pocket W, and the commands are quoted so they can be re-run.

## 0. Pod facts that shape everything (measured)

| Fact | Command | Output |
|---|---|---|
| OS and architecture | `cat /etc/os-release; uname -m` | Debian 12 bookworm, **aarch64** (Neoverse-V2) |
| CPUs | `nproc; cat /sys/fs/cgroup/cpu.max` | 16 visible, but the **cgroup quota is 4 CPUs** (`400000 100000`) |
| Memory | `free -g; cat /sys/fs/cgroup/memory.max` | 62 GB on the host; **the cgroup limit is 8 GiB** (`8589934592`) |
| Persistent paths | `mount` | `/app`, `/root` and `/data/db` are on the persistent volume (`/dev/nvme0n6`, ext4). `/`, `/etc`, `/usr` and `/tmp` are on the **overlay** |
| Root filesystem does not survive a pod restart | `/tmp/lean/*` (written by an earlier session) is gone. `supervisord.conf` mtime is `20:55:24`, the same second as PID 1 started (`ps -o lstart= -p 1`) | apt packages, `/etc` edits and `/tmp` are lost on restart (**inferred** from these two measured facts) |
| Node | `node -v` | v24.19.0 |
| Disk at the start | `df -h /app` | 9.8G size, 3.4G used, **6.4G free** |

## A–B. Freeze and legacy (see `legacy.md`)
- **Tag:** `legacy/tribe-21-final` → `93f0056cf52c4bba76e68f53d9ee2093d22cbd7e` (measured).
- **Read-only counts before:** 2 real accounts, 26 tombstones, digest `6e3b993a38c88c80` (measured, `evidence/counts-before.json`).
- **Legacy probe:** all 7 lines `200`, before and in 3 samples during P001 (measured, `evidence/probe-*.txt`).

## C. Resource budget (decision D-131; sizes in `evidence/session-transcripts.md` §C)

| Item | Budget | Measured use |
|---|---|---|
| PostgreSQL data dir `/app/.pgdata` | ≤ 1 GB until P020, then review | 47 MB (`du -sh /app/.pgdata`) |
| Engine `node_modules` (api + worker + packages, one workspace) | ≤ 700 MB | Nest + pg + jose + livekit-sdk + typescript = **61 MB** (`du -sh node_modules`) |
| New Expo app `node_modules` | ≤ 600 MB | Fresh SDK 58 blank-typescript = **390 MB** |
| Media scratch (dev clips and HLS output) | ≤ 500 MB, deleted at the end of each phase | 405 MB at peak (a 46 MB source, 3 HLS runs × 49 MB, 5 uploads × 46 MB) |
| npm cache `/root/.npm` (same volume) | not cleaned (it holds the legacy cache too) | 642 MB at the end (start not measured) |
| Free on `/app` | Must ≥ 3.5 GB, Plan ≥ 4.5 GB (Q-1007) | see Z |

- **CPU:** a 4-CPU quota means heavy jobs (FFmpeg, tests) must run one at a time (inferred).
- **RAM:** with 8 GiB, the legacy stack, the new stack and one FFmpeg job fit. FFmpeg peaked at 937 MB maxrss (measured, `evidence/ffmpeg-runs.txt`).

## D. PostgreSQL install (measured, `evidence/session-transcripts.md` §D)
- `apt-get install -y postgresql-15 postgresql-client-15` took 12.7 s.
- `postgres --version` → `postgres (PostgreSQL) 15.20 (Debian 15.20-0+deb12u1)`.
- PostgreSQL 15 is bookworm's own version; 16 would need the PGDG apt repository. 15 meets every book pattern used so far (forced RLS, `SKIP LOCKED`, `set_config`) (inferred).
- **Data dir:** `/app/.pgdata` (git-ignored). It listens on 127.0.0.1:5432 only, with scram-sha-256, and its unix socket inside the data dir.

## E. PostgreSQL across restarts: `/app/scripts/pg-bootstrap.sh` (measured)
- **Service restart:**
  - a row was written (`1|written before restart`);
  - then `pg-bootstrap.sh stop`, `pg-bootstrap.sh`;
  - the row was read back as `1|written before restart` (`evidence/pg-row-*.txt`).
- **Simulated pod loss** (`evidence/pg-podloss.txt`, `pg-boot-3.txt`, `pg-boot-4.txt`):
  - `kill -9` on the postmaster, the apt packages purged, the `postgres` user deleted;
  - **run 1 failed** (`chown: invalid user: 'postgres:postgres'`): a partial purge leaves `postgresql-common`, which does not recreate the user;
  - **fix:** the script now creates the system user when it is missing;
  - then run 1 rc=0 (0.36 s) and run 2 rc=0 (0.09 s, all no-ops);
  - the row was back.
- **From zero, twice** (`evidence/pg-zero-1.txt`, `pg-zero-2.txt`):
  - every PostgreSQL package and `postgresql-common` purged, the user deleted, a fresh data dir;
  - run 1 rc=0 (7.99 s, including the apt install), run 2 rc=0 (0.10 s).
- **Inferred:** nothing restarts PostgreSQL automatically after a pod restart, because supervisor confs in `/etc` are lost. **P002 must call `pg-bootstrap.sh` from a process that the platform itself starts** (see the ADR).
- **Inferred:** the apt reinstall needs network access to the Debian mirror. An offline fallback (cached `.deb` files on `/app`) is noted for P002 if a restart ever happens offline.

## F. NestJS on a side port (measured, `evidence/api-boot.txt`)
- **Stack:** NestJS 11.2.12, platform-express, `pg` 8.23.1 (measured, `evidence/session-transcripts.md` §F), compiled with `tsc` (TypeScript 5).
- **`GET /health`:** `{"ok":true,"db":true,...} 200` on :8002. It runs `select 1` on PostgreSQL.
- **Cold start (spawn → first 200 on `/health`):** 254, 252, 252, 254, 252 ms (5 runs). RSS ≈ 88 MB.
- **Request bodies:** limited to 64 KB with `express.json({ limit: "64kb" })`.

## G. Worker: SKIP LOCKED with re-read (measured, `evidence/worker-rounds.txt`, `worker-stale-reread.txt`)
- **Setup:** 2 worker processes, 100 jobs, 3 rounds, random 0–5 ms jitter between claim and act.
- **Each round:** `completions=100 distinct=100 duplicates=0`, `left_not_done=0`, `attempts>1=0`. A round took 283–296 ms.
- **Claim:**
  ```
  update … set state='leased' … where id = (select id … where state='queued' or (state='leased' and lease_until<now())
  … for update skip locked limit 1) returning id
  ```
- **Act** is one transaction: `select … for update` (the re-read), then the effect row, then `state='done'`.
- **Stale-lease proof:** A claims job 1; the lease expires; B reclaims. A's re-read sees `leased_by=B -> skip`, and job 1 has 0 completions from A.

## H. Preview routing ladder (measured unless marked; the decision is in the ADR)
1. **Rung 1, a supervisor program on :8001.**
   - A new conf file (`/etc/supervisor/conf.d/p001-spike.conf`, program `p001-api` on :8002) was added with `supervisorctl reread && update`.
     - It answered `200`, and came back by itself after `kill -9` (autorestart).
     - The legacy PIDs `452 501 541 159` were identical before and after (`evidence/supervisor-spike.txt`).
     - The file was **removed** at the end (see W).
   - **But** `/etc` is on the overlay, and the platform rewrites `supervisord.conf` at pod start (mtime = PID 1 start). A program edit or a new conf **does not survive a pod restart** (inferred), so this rung alone is not durable.
2. **Rung 2, a reversible FastAPI reverse-proxy shim.**
   - **Proxying:** a short shim (an `httpx` streaming proxy of `/api/*`) ran under the same command line the platform uses (`uvicorn server:app --workers 1 --reload`). `/api/health` and `POST /api/v1/uploads` went through it unchanged.
   - **Simulated restart:**
     - PostgreSQL was stopped, and the shim and its NestJS child were killed;
     - only the shim was started, as supervisor would;
     - its startup ran `pg-bootstrap.sh` (rc 0) and started NestJS;
     - first `/api/health` 200 through the shim after **950 ms** (`evidence/shim-restart.txt`).
   - **Latency:**
     - direct NestJS p50 0.32 ms (0.42, 0.36 and 0.32 ms in three runs: `evidence/session-transcripts.md` §H.2 and `shim-latency.txt`);
     - via the shim under `--reload` p50 **43 ms**;
     - the same shim **without** `--reload` p50 1.01 ms (`evidence/session-transcripts.md` §H.2);
     - legacy :8001 itself, which also runs under `--reload`, p50 41–42 ms today (`evidence/session-transcripts.md` §H.2).
     - So the ~40 ms comes from running uvicorn with `--reload` in this pod (measured), not from the proxy. Preview users already pay it today.
   - **Switch rehearsal** on a scratch copy, with the platform-identical command on :8031:
     - copying the shim over `server.py` switched to NestJS in 686 ms (`--reload` picks it up, with no supervisor action);
     - restoring the legacy `server.py` rolled back in 678 ms;
     - again 722 / 700 ms (`evidence/rehearse-switch.txt`);
     - the real legacy `server.py` imports far more, so its reload will be slower (guessed: a few seconds).
3. **Rung 3, external hosting.**
   - It needs an outside account (V-05), so it was not tried. It is the production path anyway.
   - **Measured:** the preview host does not expose side ports: `https://<preview-host>:8002/health` → no answer, curl rc 28 (`evidence/app-calls-api.txt`).
   - Only the ingress paths `/api/*` (:8001), `/` (:3000) and the Expo host (:3001) reach the pod.

## I. Fresh Expo app (measured, `evidence/expo-export.txt`, `expo-hermesc-arm64.txt`, `session-transcripts.md` §I)
- **Created with:** `npx create-expo-app@latest --template blank-typescript`.
- **Versions:** Expo **~58.1.1**, React Native 0.88.1, React 19.3.0. These are the same SDK as `/app/mobile` (`grep '"expo":' /app/mobile/package.json` → `~58.1.1`).
- **`npx expo export --platform android` (default, Hermes bytecode): FAILED.**
  - The error: `hermes-compiler/hermesc/linux64-bin/hermesc … exited with non-zero code: 2`.
  - `file` shows that `hermesc` is an **x86-64** binary, and the pod is aarch64. `hermes-compiler` ships no linux-arm64 binary (`ls hermesc/` → `linux64-bin osx-bin win64-bin`).
- **`npx expo export --platform android --no-bytecode`: rc 0** (6.6 s cold, 1.2 s warm).
  - Bundle `index-*.js` = **960,126 bytes** (240,908 bytes with `gzip -9`).
  - `dist-android` total 980,755 bytes.
- **Inferred:** a release build is compiled to Hermes bytecode on Emergent's EAS build machines (x86), not in this pod. The pod can only check that the JS bundles. This is V-19.
- **`/app/mobile` untouched:** `git diff --stat legacy/tribe-21-final -- mobile` is empty (see Z).

## J. App calls the API (measured, `evidence/app-calls-api.txt`)
- **Inside the pod (works):** the spike app's own `api.ts` (`fetch(${EXPO_PUBLIC_API_URL}/api/health)`), run by Node 24, returned `{"status":200,…}` from NestJS on :8002 and through the shim on :8005.
- **Through the preview URL:** the same call reached **legacy FastAPI** (`404 {"type":"about:blank","title":"Not Found",…,"instance":"/api/health"}`). As expected, because no switch has been made.
- **Inferred:** a phone on the Expo preview can reach NestJS only after the P002 switch (rung 2). Side ports are not reachable from outside (H.3).
- **Not tried:** the call from a real device or emulator. None is available in the pod.

## K. Resumable media upload edge (measured, `evidence/upload-resume.json`, `upload-negative.txt`, `session-transcripts.md` §K)
- **The edge:** a tus-style upload edge, its own Node process on :8003 (outside NestJS), with private storage (no read route; the 700 directory mode was the spike's setting, not a measurement).
  - The NestJS `POST /api/v1/uploads` takes **metadata only**: digest and size.
  - It returns an upload ID, the edge target and an HMAC upload token bound to `upload:<id>` (a 15-minute life was the spike's setting, not a measurement).
- **The clip:** synthetic, made with FFmpeg: `testsrc2` at 1080x1920, 30 fps, 60 s, plus a 440 Hz sine. It is 46,149,625 bytes, `ffprobe` shows `duration=60.000000`, and sha256 starts `435aed240625157c`.
- **Q-1004:** **5 of 5** uploads matched the source digest. Each upload was cut **5 times at random offsets** and resumed from the server's `HEAD` `Upload-Offset`.
  - Example run 1 resumed from 0, 2746163, 15664814, 19842103, 31908979 and 39610818.
  - All 5 runs took 2.6 s in total (localhost).
- **REQ-1011:** the largest request body the API saw was **100 bytes** (its own counter). The 64 KB limit was never approached.
- **Refusals:**
  - another upload's token → `401`;
  - no token → `401`;
  - wrong offset → `409`;
  - a replayed offset-0 PATCH → `409`;
  - a PATCH past the declared length → the connection is cut and nothing beyond the length is written (the 10-byte upload stayed at 5 stored bytes, measured with `stat -c %s`).
- **Inferred, not measured:** the spike wrote appended bytes without fsync. Production needs fsync or object-store parts before reporting an offset.

## L. FFmpeg HLS packaging (measured, `evidence/ffmpeg-runs.txt`, `session-transcripts.md` §L)
- **FFmpeg:** 5.1.9 (bookworm apt, 10.6 s install).
- **Packaging:** one pass, libx264 veryfast, 4 s segments, AES-128 HLS, `var_stream_map` with two renditions:
  - 1080x1920 at 5 Mbps;
  - 540x960 at 1.2 Mbps;
  - plus a master playlist.
- **Output:** `master.m3u8` + `v1080p/index.m3u8` + `v540p/index.m3u8`, 15 segments each (30 `.ts` in total).
  - 1080p was 38,647,176 bytes and 540p 10,298,472 bytes after the first (untimed) pass. Run 3 of the timed passes totalled 48,923,468 bytes.
  - The 22 KB difference between passes (inferred): the folder was overwritten by a later pass, and x264 output is not byte-identical across runs.
- **Q-1006:** runs of 13.10 / 13.08 / 13.10 s; **median 13.10 s** (Must ≤ 120 s, Plan ≤ 45 s).
  - This was on the **4-CPU quota**, not on 16 cores (153 CPU-seconds over 3 runs, about 3.9 cores busy).
  - Peak RSS was 937 MB.

## M. Token-checked playback edge (measured, `evidence/playback.json`, `playback-ffprobe.txt`, `session-transcripts.md` §M)
- **The edge** is its own process on :8004.
  - NestJS `GET /api/v1/playback/clip1` mints a 60-second HMAC token bound to `{sub, asset, exp}`.
  - The edge checks the token on **the master playlist, every variant playlist, every segment and the key path**, and the requester's subject must equal the token's.
  - Playlists are rewritten so that segment and key URIs carry the token.
- **Valid token:** master `200` (470 B), variant `200` (2,536 B), segment `200` (623,984 B), key `200` (16 B).
  - `ffmpeg` decoded 8 s of the AES-128 stream through the edge (rc 0).
  - `ffprobe` saw both renditions, 1080x1920 and 540x960.
- **Q-1003:** for each of the following, 20 rounds × 5 paths (master, variant, two segments, key) = 100 requests:

| Case | Answer | Protected bytes returned |
|---|---|---|
| Expired token | `403` | **0** |
| Another subject's token | `403` | **0** |
| No token | `401` | **0** |
| Token for another asset | `403` | **0** |
| Forged signature | `403` | **0** |

  - Edge counter: `{"refused":500,"refused_bytes":0}`.
- **Inferred:** tokens in query strings can be forwarded within their 60 s life only by someone who also controls the subject binding. The production subject binding must be a device session, not a header (P0xx).

## N. Emergent Object Storage as a private origin (measured)
- **Re-check (2026-12-07, `evidence/objstore-recheck.json`, with no new writes):**
  - `init 200`, `list 200`, `get 200` (102,400 B);
  - **range GET → 200 with the full body** (no 206);
  - get without the storage key → `400`;
  - **sign → 405, presign → 404, multipart init → 405, DELETE → 405**, and the object is still readable afterwards (`200`).
- This matches the full Tribe 16 P0 measurement (`docs/evidence/tribe/phase-016/P0/`, `docs/storage/emergent-object-storage.md`): no delete, no signed URLs, no range, no multipart or resumable upload, no versioning.
- **Verdict (inferred):**
  - it **cannot be** the private origin the books need: there is no resumable direct upload, no signed reads, and withdrawal and erasure cannot be physical;
  - it could at most hold immutable rendition copies behind our own edge, which would proxy every byte (Range unsupported, so seeking costs full reads).
  - **Default:** the self-run edge with disk storage in the pod for development, behind the media adapter (V-08).
- **New measured fact:** the secret inventory has `TIGRIS_BUCKET` and `TIGRIS_ENDPOINT` set, but `TIGRIS_ACCESS_KEY_ID` and `TIGRIS_SECRET_ACCESS_KEY` are empty (`secrets_list`).
  - Tigris is S3-compatible (presigned URLs, multipart upload, delete) (inferred from its public docs, not tested).
  - It is a real private-origin candidate once keys exist (V-18).

## O. LiveKit (measured, `evidence/livekit-token.json`, `livekit-expiry.txt`, `session-transcripts.md` §O)
- **The server:**
  - `livekit-server` **v1.13.11** for linux_arm64 (GitHub release, 17.6 MB download, 53 MB binary) runs here in `--dev`;
  - it was bound to 127.0.0.1:7880 and given an API key and secret generated at run time (not the built-in dev pair);
  - first HTTP answer after 73 ms, RSS ≈ 47–70 MB.
- **The token:** the Node SDK (`livekit-server-sdk`) minted a **room-scoped, subscribe-only** 5-minute token: `{"room":"class-occ-1","roomJoin":true,"canSubscribe":true,"canPublish":false,"canPublishData":false}`.
  - `/rtc/validate` answered **200** for it and **401** for a forged secret.
  - `RoomServiceClient` created and listed the room.
- **Measured surprise:** LiveKit accepts **expired** tokens for up to about a minute (a clock-skew leeway).
  - Tokens 10 s and 50 s past `exp` → `200`; 70, 130 and 600 s past → `401`.
  - So revocation must not rely on token expiry. The door must also call `RemoveParticipant` / `UpdateParticipant` when access is revoked (inferred design rule, D-136).
- **Not proven:** a real WebRTC join, because no client is available.
  - Media uses UDP 7882 (log) and TCP 7881 (`ss`, `evidence/session-transcripts.md` §O), which the preview ingress does not expose (H.3).
  - **Phones cannot reach the in-pod LiveKit** (inferred), so device tests of live rooms need a LiveKit Cloud sandbox (V-09, V-17).

## P. Payment sandbox feasibility (design only; no keys, no SDK calls)
**Test-connector double** (to be built test-first in its own phase):
- **Payment intent:** a `TestConnector` adapter implements the same interface as the real providers:
  - `createIntent(orderId, amountPaise, idempotencyKey)`;
  - `verifyWebhook(rawBody, signature)`;
  - `fetchStatus(providerRef)`;
  - `refund(providerRef, amountPaise, idempotencyKey)`.
- **Scripted outcomes:** the double holds a scripted outcome table keyed by test card or token:
  - success;
  - decline;
  - pending, then success;
  - pending, then fail;
  - duplicate webhook;
  - out-of-order webhook;
  - a webhook for another account;
  - a late refund.
- **Webhooks** are signed with an HMAC key generated per test run.
- **Store evidence first:** the raw webhook is stored as provider evidence before any projection.
- **Order transitions** happen only after the account and environment are checked (V3 p012). Ledger rows are integer paise, append-only.

**Real providers, recorded as visit items (not attempted):**
- **Razorpay test mode:** needs an account with test-mode key ID and secret, and a webhook secret (V-10).
- **Google Play Billing:**
  - license testing needs a Play Console developer account and the app uploaded to an internal testing track, with the final **package name**;
  - license-tester Gmail accounts;
  - a service account for the Play Developer API to verify purchases server-side;
  - RTDN through Pub/Sub (V-10, V-12).

## Q. Identity issuer double (measured, `evidence/oidc-flows.json`)
- **The double:** a local OIDC issuer on :8009, with ephemeral keys (in memory only), a discovery document, JWKS, an authorization code with **PKCE S256 only**, one-time codes and a nonce carried into the `id_token`.
  - ES256 and the 60 s code life were the spike's settings (code, not measurements). The measured part is the flow results below.
- **Happy path:** token `200`, signature verified with the JWKS (`jose`), `nonce_ok: true`; **a replayed code → `400`**.
- **Refusals:**
  - wrong `code_verifier` → `400 invalid_grant`;
  - the `plain` method → `400` at authorize;
  - a nonce from another flow is detected by the client (`nonce_ok: false`).
- **Real-issuer candidates (V-07):**
  - Supabase Auth (phone OTP and Google; OIDC-compatible JWTs);
  - Google OIDC directly;
  - Keycloak self-hosted (the books' first choice; needs hosting).
- **Default:** the double, behind an issuer adapter.

## R. Supabase (measured inventory)
- **Inventory:** `secrets_list` shows **no `SUPABASE_*` secrets**. Present: the Emergent-managed `EMERGENT_LLM_KEY` and `EMERGENT_EMAIL_KEY`, the legacy identity peppers, the system keys and the Tigris names (keys empty).
- **Ready-to-sign setup sheet (owner, V-06):**
  1. Create 2 projects in region **ap-south-1 (Mumbai)**: `tribe-preview` and `tribe-prod`.
  2. In each: Settings → Database → connection pooling, and copy the **pooled** connection string (port 6543, transaction mode) and the **direct** string.
  3. Settings → API: copy the project URL, `anon` key and `service_role` key.
  4. Enter them through Emergent's secure secrets form as `SUPABASE_PREVIEW_DB_URL`, `SUPABASE_PREVIEW_DIRECT_URL` and `SUPABASE_PREVIEW_URL` (and the `PROD` equivalents). Never paste them in chat.
  5. Leave Auth providers off until V-07 is decided.
- **Default until then:** local PostgreSQL in the pod (D-132). Nothing blocks on this.

## S. Android build path (read-only)
- **`/app/mobile/app.json`** (measured):
  - `android.package` = `com.emergent.tribecampus.iqrp7l`, and `ios.bundleIdentifier` is the same;
  - `name`/`slug` = `mobile`, `scheme` = `mobile`, no `versionCode`.
- **No `eas.json` exists** in `/app/mobile` (measured). It is Emergent-managed and created by the Publish flow (inferred from the platform rules; not opened, never edited).
- **Inferred from the platform rules:**
  - the Publish → Android build reads `/app/mobile` (its `app.json`, `package.json` main `expo-router/entry`) and builds an AAB or APK on EAS;
  - the identifiers in `app.json` are honoured.
- So the P006 app **must be placed at `/app/mobile`**, and the **package name must be decided before the first Play upload** (it can never change afterwards).
- **Default:** keep `com.emergent.tribecampus.iqrp7l` until the owner decides (V-12).

## T. Baseline numbers (measured, `evidence/coldstart.txt`, `api-boot.txt`)

| Process | Cold start (spawn → first answer) | RSS |
|---|---|---|
| NestJS API (Node 24) | 252–254 ms (5 runs) | 73–89 MB |
| Worker (100 jobs, 2 processes) | 283–296 ms per round | — |
| Worker (cold, empty queue) | 236 ms first, then 53–58 ms | — |
| Upload edge (plain Node) | 57–59 ms | 56 MB |
| Playback edge (plain Node) | 57–59 ms | 56 MB |
| OIDC double (Node + jose) | 78–80 ms | 65 MB |
| LiveKit dev server | 73 ms | 47–70 MB |
| PostgreSQL 15 | bootstrap start 0.36 s; from zero including apt 7.99 s | postmaster 25 MB; all backends 68 MB |
| Shim (uvicorn --reload) + PostgreSQL + NestJS from cold | 950 ms to the first proxied 200 | — |

## U–Z. See `switch-over-adr.md` (V) and the closing section below.

## W. Spike code deleted (measured, `evidence/cleanup.txt`, `no-spike-code.txt`)
- **Supervisor:** `/etc/supervisor/conf.d/p001-spike.conf` was removed, and `supervisorctl reread && update` → `p001-api: removed process group`. The conf dir again holds only the platform's 5 files.
- **Processes:** every spike process was stopped. 0 are left, and no side port (8002–8009, 8031, 7880–7882) is listening.
- **Files:**
  - `/app/spikes` (971 MB: the NestJS, worker, edges, OIDC double, shim, Expo app, LiveKit binary, media and the from-zero PostgreSQL copy) was deleted;
  - no `apps/` or `packages/` exist yet;
  - 0 files outside `memory/` mention the spike.
- **PostgreSQL:**
  - the worker schema `p001` was dropped;
  - kept on purpose: the one-row persistence probe `public.p001_spike` (`1|written before restart`), so the restart check (JRN-1005) can be re-run;
  - the data dir `/app/.pgdata` (47 MB) is kept for P002.
- **Kept (proven, small, no secrets):**
  - `/app/scripts/pg-bootstrap.sh`, `legacy-counts.py`, `legacy-probe.sh` and `secret-scan.sh`;
  - the `.gitignore` lines for `/.pgdata/`, `/.pgdata-app.env` and `/spikes/`.
- **Not removed:**
  - the apt packages PostgreSQL 15 and FFmpeg 5.1.9: they live on the overlay and are needed by P002; a pod restart drops them and `pg-bootstrap.sh` reinstalls PostgreSQL;
  - the npm cache in `/root/.npm` (shared with legacy).

## X–Y. The decision register (D-131 to D-142), the visit list (V-17 to V-21), `try/STATUS.md` and `HANDOFF.md` are updated.

## Z. Closing numbers (measured 2026-12-07 21:53 UTC)
- **Q-1007 disk:** `df -h /app` → `9.8G 3.9G 5.9G 40%`. **5.9 GB free** (Must ≥ 3.5, Plan ≥ 4.5).
- **Q-1001 legacy availability:** all 7 probes `200` before, during (3 samples) and after = 100%.
- **Q-1002 legacy data:** 2 real accounts, 26 tombstones and the same digest before and after = **0 changed**.
- **Q-1003 media isolation:** 0 protected bytes on 500 refused requests (expired, another subject, missing, another asset, forged).
- **Q-1004 resume:** 5/5 (25 interruptions in total).
- **Q-1005 exactly once:** 0 duplicates (3 rounds × 100 jobs × 2 workers).
- **Q-1006 packaging:** a median of 13.10 s.
- **Q-1008 honesty:** every number above has its command and output here or in `evidence/` (E3 to verify).
- **REQ-1022 secrets:** `bash /app/scripts/secret-scan.sh` → `total hits: 0`, rc 0, on the whole repo and on the P001 paths (`evidence/secret-scan*.txt`).
  - **Scope:** the literal-value checks (the dev PostgreSQL password and the Emergent keys) cover every file. The pattern checks (private keys, JWTs, credentialed Postgres URLs, AWS keys) skip the frozen legacy folders `backend/`, `frontend/` and `mobile/`, because P001 does not change them.
  - The preview host appears in older notes; it is public, so it is reported but not counted.
