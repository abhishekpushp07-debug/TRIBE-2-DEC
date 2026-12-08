# Part 4: The Emergent platform playbook (lessons measured in the first build, 2026-12-07)

> Every fact below was **measured** in the first build (job `tribe-campus-1`, phases P001–P007), unless it is labelled otherwise.
> A new project must **re-measure** these in its own P001 and never assume them. Where the new pod differs, the new measurement wins.

## 4.1 The pod
- **CPU:** aarch64 (arm64). The `nproc` command shows 16 CPUs, but the **cgroup quota is 4 CPUs** (`/sys/fs/cgroup/cpu.max` = `400000 100000`). Label every performance number with the quota.
- **Memory:** an 8 GiB limit.
- **What persists across a pod restart:** only `/app`, `/root` and `/data/db`. Anything installed with apt (PostgreSQL, FFmpeg) and anything in `/etc` or `/tmp` **is lost**. Supervisor `.conf` files added by hand are lost too.
- **Disk:** `/app` had about 9.8 GB in total. Budget node_modules carefully. An Expo app plus NestJS plus Playwright is about 2 GB.

## 4.2 PostgreSQL in the pod
- PostgreSQL 15 from the Debian bookworm apt repository, with its data directory under `/app/.pgdata`, listening on 127.0.0.1 only, with scram auth.
- **Run `sudo bash /app/scripts/pg-bootstrap.sh` first after any pod restart.**
  - It is idempotent: it reinstalls the packages if they are missing, recreates the `postgres` OS user, and starts the cluster.
  - It is proven from zero and after a simulated pod loss.
  - Reference copy: `reference-glue/pg-bootstrap.sh`.
- **Roles:**
  - `owner_migrator`, for DDL only;
  - `app_user` (the API) and `app_worker` (the worker);
  - `app_guest` and `app_staff`, reserved;
  - `auth_admin`, which owns the definer functions;
  - `test_provisioner`, for preview and tests only, and never in production.
  - None of them is superuser or BYPASSRLS.
- **Forced RLS hides rows even from the migrator.** A data backfill inside a migration silently changes nothing. Run backfills as audited worker jobs (D-144).
- **A disposable test database** clones from a migrated template in about 29 ms.

## 4.3 Getting `/api` to the new NestJS on the preview
- The preview ingress sends `/api/*` to :8001, and the platform's supervisor program `backend` runs `uvicorn server:app` from `/app/backend`.
- **The proven method is a shim.** `backend/server.py` becomes a plain ASGI app with an aiohttp stream proxy, so it survives restarts because the platform starts it. It:
  - runs pg-bootstrap;
  - runs the migrations (up only, idempotent);
  - starts the NestJS (:8002) and worker children only if :8002 `/health` is not already answering (a guard against duplicate children under `--reload`);
  - supervises the children with backoff;
  - stream-proxies `/api/*`.
- **Measured:** recovery after a restart, a child kill or a PostgreSQL stop took under 2.2 s; the shim's own p95 was 49 ms.
- Reference copy: `reference-glue/backend-server.py`.
- **Side ports (8002, 3002, …) are not reachable from outside.** Only the preview URL is.
- **uvicorn's access log leaked emails, phone numbers and signed links into the backend log.** Turn it off or redact it.
- **The preview edge sends its own CORS headers,** so the API's allowlist only takes effect inside the pod. This matters only for a future browser client.
- **Cold TLS to the preview edge** adds about 150–200 ms. Judge API latency on warm connections; the Android client keeps connections open.

## 4.4 The Expo Android app
- **The Expo preview serves one folder** (`/app/mobile` in this job, on port 3001). A mobile-first job may differ, so check the supervisor conf.
- **`npx expo export --platform android` fails in the pod by default.** The bundled `hermesc` is x86-64 only, and the pod is arm64. Use `--no-bytecode` for in-pod checks; EAS compiles the bytecode at publish (V-19).
- **Do not create or edit `eas.json`.** The Android package (`android.package`) **can never change after the first store build**, so decide it before P100 (V-12, V-21).
- **There is no Android emulator** (arm64, no `/dev/kvm`), and **phones cannot reach the pod**.
  - The automated UI runner is Expo web in Chromium (Playwright) with an Android phone profile.
  - Native-only behaviour goes on the owner's real-phone checklist (Expo Go or the internal APK): hardware back, keyboard, permission dialogs, push, background media, WebRTC.
- **Measured on the shell:** first screen 1.16 s on the DevTools 4G preset (2.68 s on Lighthouse Slow 4G); no-bytecode bundle 1.73 MiB.

## 4.5 Media and live
- **Emergent Object Storage is not a private media origin.** Measured: sign 405, presign 404, multipart 405, delete 405, and a range request returns the full body.
  - Use a resumable (tus-style) edge outside the API with its own private storage, then a provider (Mux or Cloudflare Stream) later (V-08).
- **FFmpeg 5.1.9** packaged a 60-second vertical clip into AES-128 HLS with 2 renditions in a median of 13.1 s on the 4-CPU quota.
- **A token-checking edge** gave 0 protected bytes on 500 refused requests (expired, foreign, missing, wrong-asset and forged tokens).
- **LiveKit server v1.13.11 runs on arm64** in the pod. **It accepts tokens up to about 60 s past `exp`.** Revoking access must also remove the participant from the room.
  - Phones cannot reach the pod for WebRTC, so device tests need a LiveKit Cloud sandbox (V-17).

## 4.6 Process lessons (what went wrong, and the fix)
- **P004 wrote code before tests.** The fix is a **tests-first gate**:
  - `gate.config.json` names each phase and its base commit;
  - a red-log ledger stores the time, HEAD, the dirty files and a hash per covered file;
  - `make verify` fails if a production file changed without a red log, or changed before its first one;
  - the recorder refuses passing runs, and runs that failed only on import or setup errors.
  - It caught the builder 4 times in P005–P006, as designed.
  - Reference: `reference-glue/gate.mjs`, `redlog.mjs`.
- **Concurrency tests must prove the overlap happened** (a barrier plus recorded transaction IDs). Otherwise they pass vacuously.
- **Report hygiene:**
  - label every number measured, inferred or guessed;
  - run redaction and secrets scanners over the logs and evidence;
  - fail on skipped, focused or quarantined tests;
  - use a 3-strikes tracker that writes the visit list.
- **The design references existed but were not used.** Every phase brief must name the design and skill files to read (D-152).
- **Per-IP rate limits punish campus NAT.** Limit per actor (300/min) with a per-IP ceiling (1200/min), on a sliding window or token bucket (D-143).
- **A remote call with no timeout** held a job until its lease expired. Use a 10 s remote timeout (V-40).
