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
  (`apps/api/src/main.ts:26`).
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
  only with `--with-test` (:2-3). The job migrates as `owner_migrator` and the API runs as `app_user` (`docs/CLAUDE-DETAIL.md:240`).

**Connections and TLS (handed to V by R, `specs/P001-A.R/spec.md:176-181`).**
- K13 [documented and inferred, R3: `specs/P001-A.R/spec.md:93-110`, ruling :267] The API's pool of 10 and the job's 1 connect
  straight to the cluster, no DigitalOcean pool (Q1 A); the 1 GiB plan gives 22; a deploy that overlaps the old and new API with
  the job reaches 10 + 10 + 1 = 21 [inferred; how App Platform overlaps a deploy was not read].
- K14 [documented, R6: `specs/P001-A.R/spec.md:137-154`] DigitalOcean's connection details use `sslmode` require, which encrypts
  but does not verify the server; verify-full adds the CA certificate, which an app spec binds as `CA_CERT`; the API and the
  migrator pass only a connection string (`apps/api/src/db.ts:6`, `db/migrate.mjs:50`) [measured]; whether node-postgres 8.23.1
  then verifies the server was not read. Trusted sources admit an attached app; `DATABASE_PRIVATE_URL` works only inside the
  VPC; idle connections through the platform's NAT expire after a few minutes; whether one app spec binds two users of one
  cluster is not documented.
- K15 [documented, R7: `specs/P001-A.R/spec.md:155-162`] Maintenance updates switch DNS to a new cluster and clients must
  reconnect; a standby is promoted at failover; point-in-time restore covers 7 days and makes a new cluster.

**The owner's part.**
- K16 [measured] OA-08: about five ready-to-sign steps create the database, its logins and the app from `.do/app.yaml`, and paste
  the supplier keys (`OWNER-ACTIONS.md:89`); nothing is deployed until then (:91); from P007 the server needs two secrets from
  OA-09 (:92). OA-05 holds the database's line and cost lines (:54-56), the Spaces keys as app secrets (:57; D-225 adds no
  component, register :1252) and a $100 spend alert (:58). P002-A.Q writes `.do/app.yaml` and OA-08's steps
  (`specs/P001-A.R/spec.md:181-186`). An agent never does an owner-only act (`CLAUDE.md:104`).
- K17 [measured] D-221: App Platform instance sizes and build limits are read by V and P002-A.Q before `.do/app.yaml` names a
  size (register :1176); P007-A.PIN re-runs at the size V and P002-A.Q choose (`HANDOFF.md`, progress line).

**Not documented here** (no web read at T001; Q1): App Platform's health checks and what a failed check or a process exit does;
how a deploy starts the new instance and stops the old (overlap, SIGTERM grace); whether a failed PRE_DEPLOY job stops the deploy;
how a deploy is rolled back; instance sizes, memory and monthly prices; the proxy hops in front of a service (for `trust proxy`);
whether node-postgres 8.23.1 verifies the server under `sslmode=require`.

## Requirements

Each answer goes into this spec at T003 with its file:line or `evidence/P001-A.V/sources.txt` line and its label; the entry
(R9) carries the choices.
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
  what a failed job does to the deploy; that a migration keeps the old API working while both run during an overlap [inferred].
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
  Undo, at most 700 words, holding R1 to R8's choices; V's section of at most 5 lines and row V's report line of at most 160
  characters in `reports/P001-A.md` (D-177); one `HANDOFF.md` line. *Success:* `node scripts/gate.mjs check` and both checks of
  `node scripts/summaries.mjs` pass after the fold.

## Out of scope (what V must not do)

No code: no change to `apps/api`, `db/`, `scripts/` or `packages/`; R7's code change is named for its pocket. No `.do/app.yaml`
(P002-A.Q). No deploy, account, key, control-panel visit, DigitalOcean API call or spend (`CLAUDE.md:104`). No deletion of a pod
part (K11). No edit to `OWNER-ACTIONS.md`, the register or `reports/P001-A.md` before the fold.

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
- [inferred] V's entry decides methods; the values in `.do/app.yaml` (names, sizes, variables) are P002-A.Q's.
