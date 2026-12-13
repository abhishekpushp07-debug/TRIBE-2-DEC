# P001-A.V · Wiring decision: session and DigitalOcean

Phase P001-A (Build), pocket V, a doc pocket (D-167), re-aimed by D-195 (register :713, :720; `reports/P001-A.md:31`); level L3
(D-226, register :1302): one agent, one Opus review. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:76-80` (a
"Wiring ADR" for an Emergent pod and the Expo preview, which D-195 re-aims). Version 1, 13 Dec 2026. Changes a screen: no. Lines
are cited at the tribe base 905a0c5; "register" is `plan/02-decision-register.md`.

## Restatement

The guide's V records "the exact method by which `/api` and the Expo preview reach the new stack; restart behaviour; crash
recovery; how to undo it" (P001.md:76-80). D-195 re-aims it: there is no pod, no shim and no Expo app; work runs on a disposable
PostgreSQL inside the session until a live preview is needed (register :713; `docs/CLAUDE-DETAIL.md:243`), and "V records the
method" by which a phone reaches the API, while P006-A.1O makes the first emulator call in CI, P002-A.Y the first live `/api`
check after OA-08, and P006-B the first real-phone call (register :720). Row V's proof is "reach, start, migrations, crash and
undo in one register entry" (`reports/P001-A.md:31`). V writes that one entry, for two places: this session and DigitalOcean App
Platform in Bangalore (D-190, register :627-633). It builds, deploys and buys nothing.

**A person can:** write `.do/app.yaml`'s API service, migration job and route from the entry (P002-A.Q, `plan/04-builders-P001-P004.md:79`);
know what the first live check must show (P002-A.Y) and how the app's builds reach the API (P002-A.I, P006-A.1O, P006-B); see
what stays the owner's and what it costs (the owner, OA-05, OA-08); re-check every fact by its file and line (a reviewer).

**Owner ke liye, Hinglish mein (Rule 51, `GODS-PLAN.md:217`; kaam iske jawab ka intezaar nahi karta):** V ek faisla likhta hai,
code nahi. Faisla ye hai: phone aur app ka server (API) ek doosre tak kaise pahunchte hain; server kaise chalu hota hai aur
band hokar kaise wapas aata hai; database ke badlaav (migrations) kab aur kaun chalata hai; kuch gir jaaye to kya hota hai; aur
galti ho to pichhli haalat mein kaise lautein. Abhi saara kaam is session ke andar ek temporary database par hota hai, bina kisi
account ke. DigitalOcean par ye sab tab chalega jab aap OA-08 ke steps follow karenge. V na koi account banata hai, na paisa
kharch karta hai, na kuch deploy karta hai. Aapko abhi kuch karna nahi hai.

## What is known (read at 905a0c5)

**Reach.**
- K1 [measured] The API serves its own `/api` prefix: controllers `api` (`apps/api/src/health.controller.ts:5`,
  `apps/api/src/openapi.ts:66`) and `api/v1` (`apps/api/src/auth.ts:48`, :114), so `GET /api/health` is its own path.
- K2 [measured] It listens on `PORT` and `HOST` (`apps/api/src/main.ts:30`), defaults 8002 and the loopback address
  (`packages/policy/src/config.ts:7-8`); `DATABASE_URL` is the one required key (:6); Express's `trust proxy` is "loopback"
  (`apps/api/src/main.ts:25`).
- K3 [documented; P001-A.H's read of the app spec reference, 9 Dec 2026, `specs/P001-A.H/spec.md:11-14`] A service's `http_port`
  defaults to 8080 and a `PORT` variable with its value is added when none is set; `routes` are deprecated, `ingress.rules[]`
  with `match.path.prefix` and `component.name` are not; the matched prefix is trimmed unless the rule's component sets
  `preserve_path_prefix: true`.
- K4 [inferred from K1 and K3] An ingress rule at `/api` that trims the prefix sends `/api/health` to the API as `/health`, a
  path the API does not serve; the rule must keep the prefix.
- K5 [documented; P001-A.J's read, 9 Dec 2026, `specs/P001-A.J/spec.md:11-15`] The emulator reaches the host's loopback through
  its own alias address; cleartext HTTP is off by default from Android 9; `adb reverse` maps a device port to a host port;
  GitHub's Linux runners accelerate the emulator. No emulator runs here (D-157, register :44).
- K6 [measured] `.do/app.yaml` does not exist (`ls`); D-190 says it holds one API service, a PRE_DEPLOY job that migrates as
  `owner_migrator`, the managed database in Bangalore and a static site, with no worker and no shim (register :628-633).
  The Kotlin client is generated from the OpenAPI file (`docs/CLAUDE-DETAIL.md:227`; P002-A.I). Until a server is live, the
  debug app runs in demo mode (`docs/CLAUDE-DETAIL.md:449`; register :720). A public URL is owner-only (`docs/CLAUDE-DETAIL.md:385`).

**Start, restart and crash here.**
- K7 [measured] `make testdb` installs 18 once per new container and runs the bootstrap (`Makefile:14-15`); the bootstrap brings
  18 back with its rows after a stop, a killed postmaster, every process killed or a lost data dir, medians 0.40 to 1.16 s over
  10 runs, on one shared cluster in the main checkout's root (D-223, register :1193; `reports/P001-A.md:131-132`).
- K8 [measured] The API reads its config first and exits 1 with `boot_failed` on any start error (`apps/api/src/main.ts:15`,
  :43); on SIGTERM or SIGINT it drains for up to `SHUTDOWN_GRACE_MS`, default 10000 (`packages/policy/src/config.ts:37`),
  answers late arrivals 503 with Retry-After, and exits 0 (`apps/api/src/main.ts:32-41`).
- K9 [measured, here, not the instance; P001-A.F] With PostgreSQL stopped, `/api/health` answered 503 `DB_UNAVAILABLE` with
  `retry-after: 5`, the same pid stayed alive and answered 200 0.010 s after the restart; an idle client's dropped connection is
  logged as `db_idle_error`, not a crash (`specs/P001-A.F/spec.md:196-203`; `apps/api/src/db.ts:6-8`). Cold start 0.409 s
  median to healthy, RSS 127 MiB after 1000 requests, build peak 458 MiB (`reports/P001-A.md:16`).
- K10 [measured] One server process; its periodic jobs run inside it (`docs/CLAUDE-DETAIL.md:226`; D-181, register :442). The
  pool holds at most 10 connections, idle ones closed after 30 s (`apps/api/src/db.ts:6`).
- K11 [measured] The pod parts to replace, each removed only once its replacement is proven (register :1150): `.emergent` (cron,
  `emergent.yml`, markers, scripts; `ls`), the supervisor programs `backend` and `mobile`, and the preview shim
  `apps/shim/server.py` with `scripts/switch-to-engine.sh` and `scripts/rollback-legacy.sh`; each names "P001-A.V and P002-A.Q"
  (register :1155, :1157, :1158). The health path's comment still says "the shim polls it" (`apps/api/src/http.ts:58`).

**Migrations.**
- K12 [measured] `db/migrate.mjs` runs `up`, `down [n]` and `status` (:5-7), only as `owner_migrator` (:54), under a session
  advisory lock (:55), from `DATABASE_URL` (:20-21); every migration has its `.down.sql` pair (:33); the test-only set is added
  only with `--with-test` (:2-3). The job migrates as `owner_migrator` and the API runs as `app_user` (`docs/CLAUDE-DETAIL.md:240`) [documented, the repo's
  rule].

**Connections and TLS (handed to V by R, `specs/P001-A.R/spec.md:176-181`).**
- K13 [documented and inferred, R3: `specs/P001-A.R/spec.md:93-110`, ruling :267] The API's pool of 10 and the job's 1 connect
  straight to the cluster, no DigitalOcean pool (Q1 A); the 1 GiB plan gives 22; a deploy that overlaps the old and new API with
  the job reaches 10 + 10 + 1 = 21 [inferred; overlap not documented, src:56].
- K14 [documented, R6: `specs/P001-A.R/spec.md:137-154`] Connection details read from the Control Panel, API or CLI carry
  `sslmode=require` unless verify-full is on (:137), which encrypts but does not verify the server; that the strings an app spec
  binds carry it too is inferred. Verify-full adds the CA certificate, which an app spec binds as `CA_CERT`; an app spec also
  binds HOSTNAME ("Fully qualified database hostname"; a cluster has a public and a private one, :146-147), PORT, USERNAME,
  PASSWORD and DATABASE (:148-150), each carrying the database block's one `db_user` (:152-154). The API and the migrator pass
  only a connection string (`apps/api/src/db.ts:6`, `db/migrate.mjs:50`) [measured]; whether node-postgres 8.23.1 then verifies
  the server was not read. Trusted sources admit an attached app, and with them on, the app's VPC egress private IP must first be
  added to them (:145, from `evidence/P001-A.R/sources.txt:311`); `DATABASE_PRIVATE_URL` works only inside the VPC; idle
  connections through the platform's NAT expire after a few minutes; whether one app spec binds two users of one cluster is not
  documented.
- K15 [documented, R7: `specs/P001-A.R/spec.md:155-162`] Maintenance updates switch DNS to a new cluster and clients must
  reconnect; a standby is promoted at failover; point-in-time restore covers 7 days and makes a new cluster.

**The owner's part.**
- K16 [measured] OA-08: about five ready-to-sign steps create the database, its logins and the app from `.do/app.yaml`, and paste
  the supplier keys (`OWNER-ACTIONS.md:89`); nothing is deployed until then (:91); from P007 the server needs two secrets from
  OA-09 (:92). OA-05 holds the database's line and cost lines (:54-56), the Spaces keys as app secrets (:57; D-225 adds no
  component, register :1252) and a $100 spend alert (:58). P002-A.Q writes `.do/app.yaml` and OA-08's steps
  (`specs/P001-A.R/spec.md:179-182`). An agent never does an owner-only act (`CLAUDE.md:104`).
- K17 [measured] D-221: App Platform instance sizes and build limits are read by V and P002-A.Q before `.do/app.yaml` names a
  size (register :1176); P007-A.PIN re-runs at the size V and P002-A.Q choose (`HANDOFF.md`, progress line).

**Not documented at T001** (no web read then): T002's read answers most of it; the Answers name what stays not documented.

## Requirements

The answers follow the requirements; the entry (R9) carries the choices.
- **R1. Reach here.** How the API is reached in the session: `make testdb`, then `node db/migrate.mjs up` as `owner_migrator`,
  then the built API on loopback port 8002 as `app_user`, checked by `GET /api/health`; how the emulator in CI reaches a host
  port (K5) for P006-A.1O; demo mode until a server is live. *Success:* each step with its file:line; nothing here that needs an
  account.
- **R2. Reach on App Platform.** The ingress rule for `/api` and whether it keeps the prefix (K4); the static site's rule; the
  service's `http_port` against `PORT` (K2, K3); the `HOST` a service must bind; `trust proxy` behind the platform's router; the
  base URL each app build uses, and that the release build speaks HTTPS only (K5). *Success:* each value named with its fact, or
  "not documented" with the pocket that checks it live (P002-A.Y).
- **R3. Start and restart.** Here: the bootstrap's restarts (K7) and the API's start and drain (K8). On App Platform: what
  starts and restarts the API (a deploy, a crash, a failed health check), the health check's path and what a 503 from it does
  (Q2), and the platform's stop grace against `SHUTDOWN_GRACE_MS`. *Success:* each behaviour quoted, measured or "not documented".
- **R4. Migrations: at start or as a job.** The entry states that migrations run as the PRE_DEPLOY job (D-190), `node
  db/migrate.mjs up` without `--with-test`, as `owner_migrator`, on a direct connection (K12, K13), and never at the API's start;
  what a failed job does to the deploy; that a migration keeps the old API working on the new schema until cutover [inferred].
  Here: who runs `up` and when. *Success:* each with its source; the reason the API does not migrate at start.
- **R5. Crash recovery.** One line per failure: the API process exits (here; on App Platform); the database stops or restarts
  (K9); a maintenance DNS switch or failover (K15) against the pool's 30 s idle close and the NAT's expiry (K10, K14); the job
  dies mid-run (the lock ends with its session, K12); the session's container is new (K7). *Success:* each failure has its
  behaviour, its source and its label.
- **R6. Undo.** Undo of a deploy (App Platform's rollback, if documented); of a migration (`down [n]`, with what it loses once
  real data exists); of the entry itself (its Undo line). Which proof retires each pod part of K11, and who deletes it (Q4).
  *Success:* each undo path named with its source or "not documented"; no part deleted by V.
- **R7. Connections and TLS from R.** The connection plan of K13 and the TLS of K14: which URL (public or private) the API and
  the job use, whether they verify the server with `CA_CERT` (Q5), and what code change that needs and which pocket makes it.
  *Success:* each fact with R's line; the code change named, not made.
- **R8. What stays the owner's.** Per OA-05 and OA-08 (K16): the account, the payment method, the database, its logins, the app,
  the secrets, the public URL and the cost lines; the API instance's monthly cost (Q3); P002-A.Q writes the steps. *Success:*
  each owner act names its OA line and the pocket that writes its step; V does none of them.
- **R9. One register entry.** D-228, or the next free id at the fold, in the form Status, Evidence, Options, Choice, Reason,
  Undo, at most 700 words, holding R1 to R8's choices (it may point to an answer by its R-number for detail, each fact its
  Choice relies on staying in the entry or at that answer); V's section of at most 5 lines and row V's report line of at most 160
  characters in `reports/P001-A.md` (D-177); one `HANDOFF.md` line. *Success:* `node scripts/gate.mjs check` and both checks of
  `node scripts/summaries.mjs` pass after the fold.

## Answers (T003)

K is "What is known" above; src:N is line N of `evidence/P001-A.V/sources.txt` (read 13 Dec 2026, 34 of 40 facts found). A fact
the read lacks is "not documented here", with the pocket that checks it live. The entry (R9) is drafted at `<scratch>/V-entry.md`,
not committed, and pasted at T009.

**R1. Reach here.**
- `make testdb` installs 18 once per container and runs the bootstrap (`Makefile:14-15`); `node db/migrate.mjs up` as
  `owner_migrator` (`db/migrate.mjs:5`, :54); the built API on `PORT` 8002 and `HOST` loopback (`apps/api/src/main.ts:30`;
  `packages/policy/src/config.ts:7-8`); `GET /api/health` (`apps/api/src/health.controller.ts:5`) [measured]. The API as
  `app_user` is the repo's rule (`docs/CLAUDE-DETAIL.md:240`) [documented], measured only once P002-A.Q's guard and its test exist
  (R7). No step needs an account. The local database has no TLS set up [inferred: no `ssl` in `scripts/pg-bootstrap.sh` or
  `Makefile`]: this is the local mode, the one place R7's TLS rule does not apply.
- The CI emulator reaches the host's loopback through its alias address, or a device port through `adb reverse`; cleartext is
  off from Android 9 (K5, `specs/P001-A.J/spec.md:11-15`) [documented], so the debug build allows it for that host only
  [inferred]. P006-A.1O makes the first call.
- Until a server is live the debug app runs in demo mode (`docs/CLAUDE-DETAIL.md:449`) [measured].

**R2. Reach on App Platform.**
- `/api`: one `ingress.rules[]` entry, `match.path.prefix` `/api` to the API with `preserve_path_prefix: true`; by default the
  prefix is trimmed (src:32) [documented]; the API serves `/api/...` itself (K1), so a trim breaks every path (K4) [inferred].
- The static site takes `/` [inferred]; which rule wins when `/` and `/api` both match is not documented here (P002-A.Y).
- Port: the API listens on `PORT` (`apps/api/src/main.ts:30`) [measured]; the platform adds `PORT` with `http_port`'s value
  when none is set (K3) and the health check uses `http_port` (src:39) [documented]; so the app spec sets `http_port` and no `PORT`
  of its own [inferred].
- `HOST`: a service must bind the IPv4 any-address, not loopback (src:114), and apps cannot connect to IPv6 hosts (src:104)
  [documented]; the API's default is loopback (`packages/policy/src/config.ts:8`) [measured]; so the app spec sets `HOST` to all
  IPv4 interfaces (src:114), a value for P002-A.Q, no code.
- `trust proxy`: traffic comes through Cloudflare's CDN (src:100) [documented]; the hops and the client-address header are not
  documented here (src:102), so `trust proxy` stays "loopback" (`apps/api/src/main.ts:25`) [measured] and `req.ip` is the nearest
  proxy's [inferred] until P002-A.Y reads the headers of a live call. The consequence: the per-IP limiter keys on `req.ip`
  (`apps/api/src/http.ts:55`, :62), so every client behind the router shares one bucket of `RATE_LIMIT_IP_PER_MIN` 1200
  (`packages/policy/src/config.ts:12`) [inferred], acceptable only on the preview with test data. One hop too many would make the
  key the client's own leftmost entry, so the limiter could be spoofed [inferred]. P002-A.Q (L1, crucial code) makes the
  trust-proxy setting a config value, the number of proxy hops, default loopback as now, with a test at hop counts 0, 1 and 2 that
  a spoofed `X-Forwarded-For` moves the limiter key only within the trusted hops; P002-A.Y reads a live call's headers and sets
  the hop count in `.do/app.yaml` (not a production path), then checks the spoof live with an observable: the check deploy sets
  `RATE_LIMIT_IP_PER_MIN` low, fills the bucket, and shows that a request with a spoofed `X-Forwarded-For` is still refused.
- Base URLs: the CI emulator's build uses the host alias (K5; P006-A.1O); the release build uses the owner's public URL
  (`docs/CLAUDE-DETAIL.md:385`) with `/api`, HTTPS only (K5) [inferred]; the client comes from the OpenAPI file
  (`docs/CLAUDE-DETAIL.md:227`; P002-A.I); P006-B makes the first real-phone call.

**R3. Start and restart.**
- Here: the bootstrap brings 18 back after a stop, a killed postmaster or a lost data dir, medians 0.40 to 1.16 s (K7,
  `reports/P001-A.md:131-132`); the API exits 1 with `boot_failed` on a start error (`apps/api/src/main.ts:43`), and on SIGTERM
  drains up to `SHUTDOWN_GRACE_MS` 10000 (`packages/policy/src/config.ts:37`), answers late requests 503 and exits 0
  (`apps/api/src/main.ts:32-41`) [measured]. Nothing restarts the plain process here; it is started again by hand [inferred].
- App Platform: `health_check` is a readiness probe; a failing one stops traffic and, at `failure_threshold`, marks the app
  unhealthy and emails the account; `liveness_health_check` restarts the component (src:18, :20, :22, :41) [documented].
  Defaults: delay 0 s, period 10 s, timeout 1 s, success 1, failure 9 (liveness: delay 5 s, failure 18); no `http_path` makes
  it a TCP check (src:37, :39) [documented].
- Choice (Q2 A): `health_check.http_path` `/api/health`. A database outage makes it answer 503 (K9): traffic stops after 9
  failures, about 90 s, and returns after one success; nothing restarts [inferred from src:37]. No liveness check at
  `/api/health`; if P002-A.Q sets one, it is TCP, so only a dead listener restarts [inferred]. `timeout_seconds` (default 1 s,
  src:37) must be above the pool's 1 s wait (`apps/api/src/db.ts:6`), a value for P002-A.Q, or a saturated pool fails the check;
  with one instance and no scaling (src:84) a readiness failure is a full outage that comes and goes [inferred].
- A replaced instance gets `termination`: 15 s drain before TERM, 120 s from TERM to KILL (src:43) [documented]; the API's 10 s
  drain ends inside it [inferred]. Whether old and new instances overlap (src:56) and what a process exit does are not
  documented here (P002-A.Y).

**R4. Migrations: a job, never at start.**
- A `kind: PRE_DEPLOY` job "runs before an app deployment"; an unset kind becomes POST_DEPLOY, so the kind is written (src:48,
  src:74) [documented]. It runs `node db/migrate.mjs up` without `--with-test` (`db/migrate.mjs:2-3`) as `owner_migrator` (:54)
  under the advisory lock (:55), each migration in one transaction with its ledger row (:78, :83) [measured], on a direct
  connection (K13) [documented].
- Not at the API's start: the API runs as `app_user` (`docs/CLAUDE-DETAIL.md:240`) [documented], which the migrator refuses
  (`db/migrate.mjs:54`) [measured]; every instance start would take the lock (:55) and need owner rights, while the job runs once
  before traffic [inferred]; D-190 names the job (register :628-633). Nor in the build: a build cannot reach a database behind
  trusted sources (src:106) [documented].
- What a failed PRE_DEPLOY job does to the deploy is not documented here (src:76; P002-A.Y). The job "runs before an app
  deployment" (src:48), so the old release serves on the new schema from the job's end until cutover, and for good if the new
  release never passes readiness; so a migration only adds while an old release can run [inferred from src:48]. An overlap
  (src:56, not documented) would be one more such case [inferred].
- Here: whoever starts the session runs `up` after `make testdb` and before the API (K7, K12) [inferred].

**R5. Crash recovery.**
- The API exits, here: it stays down until started again, 0.409 s to healthy (`reports/P001-A.md:16`) [measured]. On App
  Platform: not documented here (P002-A.Y); a bad config exits 1 at boot (`apps/api/src/main.ts:43`), so the new instance
  never passes readiness [inferred].
- The database stops or restarts: 503 `DB_UNAVAILABLE` with `retry-after: 5`, the same pid, 200 0.010 s after the restart (K9,
  `specs/P001-A.F/spec.md:196-203`) [measured here]; on App Platform readiness stops and restores traffic as in R3 [inferred].
- A maintenance DNS switch or failover: clients must reconnect (K15) [documented]; the pool closes idle connections after 30 s
  (`apps/api/src/db.ts:6`), inside the NAT's few minutes (K14), and logs a dropped idle connection as `db_idle_error`, not a
  crash (:7-8) [measured]; new connections find the new cluster [inferred]; P002-A.Y.
- The job dies mid-run: the migration in flight rolls back (`db/migrate.mjs:78`) [measured]; the session lock (:55) ends with its
  session, PostgreSQL's behaviour not read here [inferred]; `pg_advisory_lock` blocks, so if a dead job's backend lingers the next
  `up` waits instead of failing [inferred; P002-A.Y]; the next `up` starts from the ledger [inferred].
- A new container here: `make testdb` and the bootstrap bring 18 back (K7) [measured]. A replaced instance loses its local
  disk (src:98) [documented]; the API keeps nothing there [inferred].

**R6. Undo.**
- A deploy: roll back to one of the ten most recent successful deployments, same region and database (src:58); it is a new
  deployment duplicating the old one (src:62) and restores code, configuration and app spec, not database data (src:60)
  [documented]. What it does to the PRE_DEPLOY job is not documented here (src:64; P002-A.Y). A rollback runs on the new
  schema, a second reason R4's migrations only add [inferred].
- A migration: `node db/migrate.mjs down [n]` as `owner_migrator` (`db/migrate.mjs:6`, :93), each with its pair (:33) [measured];
  once real data exists, a `down` that drops a column or table loses its rows [inferred]; point-in-time restore, 7 days, makes a
  new cluster (K15) [documented]. Who runs `down` on App Platform, and how, is not documented (P002-A.Y): the job runs only `up`
  and the database sits in the VPC behind trusted sources; the default is a deploy whose PRE_DEPLOY job runs `down 1`.
- The entry: its Undo line.
- Pod parts (K11): the session's proof is F's plain-process run (`specs/P001-A.F/spec.md:65-70`), App Platform's is P002-A.Y's
  first live check; P002-A.Y deletes them, as D-220's three lines (register :1155, :1157, :1158) will say (Q4 A). V deletes
  nothing. `apps/shim/server.py`, `scripts/switch-to-engine.sh` and `scripts/rollback-legacy.sh` sit under "apps/shim/" and
  "scripts/" in `gate.config.json`'s production paths, and a pocket that changes one is L2 at least (D-226, register :1305); so
  D-229's Status amends P002-A.Y's rows (`plan/04-builders-P001-P004.md:87`; `plan/05-builders-all.csv`, row P002-A.Y): kind "doc
  or spike, then three deletions on production paths", L2, two reviewers, $9-22, the cost being L3's $6-14 plus a second Opus
  reviewer and the deletion commit. The deletions add no code, so the kind is not "ordinary code" and the tool adds no L2 code
  uplift [inferred]. `.emergent` and the supervisor programs are not production paths.

**R7. Connections and TLS.**
- The API's 10 and the job's 1 connect straight to the cluster, no DigitalOcean pool; 22 on the 1 GiB plan; 21 in an overlap
  (K13, `specs/P001-A.R/spec.md:93-110`, ruling :267) [documented; the overlap inferred, src:56].
- URL: `vpc` connects an app to a VPC for private access to managed databases, in every region (src:34) [documented];
  `DATABASE_PRIVATE_URL` works only inside it (K14) [documented]; so the app joins the cluster's VPC and the API and the job
  connect privately [inferred]. The `vpc` field needs the account's VPC id [inferred; src:34 names the field].
- The first deploy's order is not documented here. With trusted sources on, the app's VPC egress private IP must first be added to
  them (K14), and the app's network details reach the trusted sources list only after the app is built (src:106) [documented];
  whether the egress IP exists before a deploy succeeds was not read. P002-A.Q reads DigitalOcean's pages on trusted sources and
  VPC egress before it writes OA-08. The default if still unread [inferred]: the database starts with no trusted source (open to
  any address; a password is required, and whether the cluster refuses a connection without TLS is not documented,
  `specs/P001-A.R/spec.md:139`; the preview with test data only, a named risk); the first deploy runs the job; the owner then adds
  the egress IP first and the app second as trusted sources, before the app is relied on, in that order in OA-08's steps, since
  adding the app turns trusted sources on and blocks every other connection (`evidence/P001-A.R/sources.txt:207`, :209) and over
  the VPC the egress IP must be in first (:311). P002-A.Y checks that a connection from outside the VPC, and one without TLS, are
  refused.
- Users: each binding carries the database block's one `db_user` (K14), so whether one app spec binds two users of one cluster is
  not documented (P002-A.Q). The API never runs as `owner_migrator` (`docs/CLAUDE-DETAIL.md:240`) [documented, the repo's rule],
  yet no code checks it: `db/migrate.mjs:54` guards only the migrator and `apps/api/src/main.ts:16` connects as the user it is
  given [measured]. So P002-A.Q (L1) makes the API refuse to start unless its database user is `app_user`, with a test, and
  P002-A.Y checks the user on the live call. The fallback: the PRE_DEPLOY job takes `owner_migrator` through the database block's
  bindings; if one app spec cannot bind a second user, the API takes `app_user`'s password from an owner-entered encrypted
  variable (`type: SECRET` with no value in `.do/app.yaml`, as OA-05 does for every key, `OWNER-ACTIONS.md:57`), host, port and
  database still from the private binding. Documented: encrypted variables, which the repo's owner steps already use
  (`OWNER-ACTIONS.md:57`, :102, where DigitalOcean calls them encrypted environment variables), and `.do/app.yaml` is the repo's
  own file, which P002-A.Q writes (K6). Not documented here: whether one app spec binds two users of one cluster, and the app
  spec's exact form for a SECRET variable (not in V's read; P002-A.Q).
- TLS (Q5 A): the bound connection strings carry `sslmode=require` [inferred from K14, where the connection details read from the
  Control Panel, API or CLI carry it unless verify-full is on]; node-postgres hands the `ssl` object to Node's TLS socket
  (src:122), and an `sslmode` in the connection string replaces that object (src:124) [documented]. So the API and the job take
  host, port, user, password and database from the bound `${db.DATABASE_PRIVATE_URL}`, the documented private value (K14), parsed
  in code with `sslmode` dropped, and pass `ssl: { ca: CA_CERT }` with host-name checking on; the bound URL itself is never passed
  with the `ssl` object. Whether the HOSTNAME binding is the private hostname ("Fully qualified database hostname",
  `evidence/P001-A.R/sources.txt:285`; a cluster has a public and a private one, `specs/P001-A.R/spec.md:146-147`) is not
  documented (P002-A.Q reads it).
- TLS is required everywhere but the local mode, R1's disposable database on loopback, which has no TLS set up (R1). Outside it,
  the API and the job refuse to start when `CA_CERT` is missing or empty, with no fallback to plaintext or unverified TLS
  (P002-A.Q, with a test). The host check is never turned off. Which names the server certificate covers is not documented:
  P002-A.Q reads them; if still unread, the first PRE_DEPLOY job is the test and fails closed. If the private host fails
  verification, the fallback is the public host from `DATABASE_URL`'s parts (the public string by default,
  `evidence/P001-A.R/sources.txt:301`) with full verification and the trusted sources in place, never a weaker check.
- The change, by P002-A.Q, not V: `apps/api/src/db.ts:6`; `db/migrate.mjs:50` and :20-21 (it exits 2 without `DATABASE_URL`);
  `packages/policy/src/config.ts:6` (`DATABASE_URL` required, scope both); `apps/api/src/main.ts:16`; with the `CA_CERT` and
  `app_user` start guards and their tests. The worker's two pools (`apps/worker/src/main.ts:12`, `apps/worker/src/ops.ts:9`) are
  outside D-229: no worker component runs (D-190, register :633). How node-postgres 8.23.1 and pg-connection-string 2.14.1
  (`package-lock.json:2370`) treat `sslmode=require` is not read here; P002-A.Q reads it in the installed package. P002-A.Y checks
  live that `pg_stat_ssl` shows the API's and the job's own connections encrypted; that a wrong CA, a wrong host name and a
  connection without TLS are refused; and that the database sees the app's private address (`inet_client_addr()`). node-postgres's
  page has no date (src:120; P002-A.Q re-reads it for the version it pins).

**R8. What stays the owner's.**
- OA-08 (`OWNER-ACTIONS.md:89`): sign-up, payment method, the database and its two logins, the app from `.do/app.yaml`, the
  supplier keys; nothing deployed until then (:91); OA-09's two secrets from P007 (:92). OA-05: the database and its cost lines
  (:54-56), the Spaces keys (:57), the $100 alert (:58). The public URL is owner-only (`docs/CLAUDE-DETAIL.md:385`). The `vpc`
  field's VPC id, then the app's VPC egress private IP, then the app as the cluster's trusted sources, before the app is relied
  on, are owner steps too, in that order in OA-08's steps (R7; its default while the order is unread). If one app spec cannot bind
  a second user, `app_user`'s password as an owner-entered encrypted variable is one more (R7). P002-A.Q writes OA-08's steps
  (`specs/P001-A.R/spec.md:179-182`) [measured].
- The sizes and costs (Q3 A): the API at `apps-s-1vcpu-0.5gb`, 1 shared vCPU, 512 MiB, no scaling, $5.00 a month (src:84)
  [documented], about four times F's 127 MiB (K9) [inferred]; P007-A.PIN re-runs at this size and may raise it (D-221, K17). The
  job at the same size, not the unset default `basic-xxs` [inferred from the service's default, src:45], which the price table
  lacks (src:84); billed per second, a job only while it runs (src:86); a build gets 15 GiB against F's 458 MiB peak (src:96)
  [documented]. BLR1's own price is not documented here (src:88), and the static site's was not read (P002-A.Q). The line goes
  under OA-05 at the fold. V does none of these acts.

**The defaults against the read.**
- Q1 A stands: T002 read 8 pages.
- Q2 A stands: a failing `health_check` stops traffic and only `liveness_health_check` restarts (src:22, :41), so `/api/health`
  as the readiness check makes no restart loop; it must not be the liveness check.
- Q3 A stands: the table gives sizes and monthly prices (src:84); V names `apps-s-1vcpu-0.5gb` at $5.00 (R8).
- Q4 A stands: nothing read bears on who deletes the pod parts.
- Q5 A stands, on a private connection from `DATABASE_PRIVATE_URL`'s parts (R7): the app can join the cluster's VPC (src:34).

## Out of scope (what V must not do)

No code: no change to `apps/api`, `db/`, `scripts/` or `packages/`; R7's code change is named for its pocket. No `.do/app.yaml`
(P002-A.Q). No deploy, account, key, control-panel visit, DigitalOcean API call or spend (`CLAUDE.md:104`). No deletion of a pod
part (K11). No edit to `OWNER-ACTIONS.md`, the register or `reports/P001-A.md` before the fold. Outside D-229's text, found by the
third reader: with no session, the actor key falls back to the client's `x-probe-actor` header (`apps/api/src/http.ts:61`),
honoured in every build although the probe module calls it a test-only identity (`apps/api/src/testing/probe.module.ts:30`) and
only that module sits behind `API_ENABLE_TEST_PROBE` (`apps/api/src/main.ts:19`) [measured]. It goes to P002-A.Q as a finding in
the proposals: the header is refused unless the test mode is on, with a test.

## What cannot be checked here

Nothing runs on App Platform or the managed cluster before OA-08: the ingress, the health check, restarts, the job, rollbacks,
TLS against DigitalOcean's CA and the deploy overlap wait for P002-A.Y's first live check. No emulator here (D-157): the first
emulator call is P006-A.1O's, in CI, and the first real-phone call P006-B's (OA-02, OA-03). Measured facts are "here, not the
instance".

## Tests

None; a doc pocket (CLAUDE.md section 4; D-167).

## How success is measured

A reviewer finds every fact at its file:line or `sources.txt` line with the label it carries; each requirement's *Success*
holds; each "not documented" names the pocket that checks it; the entry's Choice agrees with D-190, D-195, D-220, D-221, D-223
and R's rulings, or says which it amends; T002's transcript, run twice, is byte-identical.

## Open questions (each default applies unless the head rules otherwise; Rule 14)

- **Q1. Does V read DigitalOcean's App Platform pages?** A: one documented read with quote (T002, Opus, D-224) of a short page
  list: health checks, deploys and rollback, jobs, instance sizes and prices, and node-postgres's TLS page; B: no read, each fact
  "not documented" for P002-A.Q. Default A: the guide asks for restart, crash and undo (P001.md:78-80) and D-221 names V a
  reader of instance sizes (register :1176).
- **Q2. Which path does App Platform's health check use?** A: `/api/health`, which needs PostgreSQL (K9); B: a path that needs no
  database, added by the pocket that builds the health endpoint (P002-A.E). Default A, unless T002 shows a failing check restarts
  the instance, so a database outage would become a restart loop; then B.
- **Q3. Who names the API's instance size and its cost line?** A: V names the smallest size that holds F's measures (K9) with
  headroom [inferred] and writes its monthly cost, with Hinglish, under OA-05 at the fold; P002-A.Q puts it in `.do/app.yaml`;
  B: V records the sizes and P002-A.Q chooses. Default A (D-221; `docs/CLAUDE-DETAIL.md:242`: the cost before the owner starts).
- **Q4. Who deletes `.emergent`, the supervisor programs and the shim (K11)?** A: V deletes nothing; the entry names F's
  plain-process run here (`specs/P001-A.F/spec.md:65-70`) as the session's proof and P002-A.Y's first live check as App
  Platform's, and the deletion follows the second, in P002-A.Y, so D-220's three lines name it; B: delete now on the session's
  proof alone. Default A.
- **Q5. Do the API and the job verify the database server?** A: verify-full with `CA_CERT` from the app spec, a one-option change
  to `apps/api/src/db.ts:6` and `db/migrate.mjs:50` made by P002-A.Q; B: `sslmode` require only, as the connection string gives.
  Default A (K14: require does not verify), on the private URL if T002 shows the app joins the cluster's VPC.

## The head's rulings (13 Dec 2026)

Q1 to Q5 take their defaults (A each). Q1: T002 reads the plan's page list, Opus (D-224), DigitalOcean's and node-postgres's own
pages only. Q2: `/api/health`, switching to B only on T002's evidence. Q3: V names the size and its cost line, which goes to the
owner under OA-05 at the fold. Q4: V deletes nothing. Q5: verify-full with `CA_CERT`, the change made by P002-A.Q. The entry
takes the next free id at the fold: P001-A.O proposes D-228, so V's is D-229 if O folds first.

## Assumptions

- [documented] H's and J's App Platform and Android facts (K3, K5) and R's DigitalOcean facts (K13 to K15) as those pockets read
  them; a later read wins.
- [measured] The API, the migrator and the bootstrap behave at 905a0c5 as K1, K2, K7 to K12 say; F's numbers are this
  container's, not an instance's.
- [inferred] K4's need to keep the prefix; that the release build speaks HTTPS only (K5); that one App Platform region, Bangalore,
  hosts the API beside the database (D-190).
- [inferred] V's entry decides methods and the API's and the job's size (Q3 A); the other values in `.do/app.yaml` (names,
  variables) are P002-A.Q's.
