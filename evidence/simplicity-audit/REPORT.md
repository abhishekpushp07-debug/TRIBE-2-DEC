plan/maps citations in this file refer to the tree at bab9f46; D-178 removed the maps later.
# Simplicity audit: decision-ready synthesis (owner rules 15 and 16)

- Date 2026-12-08. Read-only: nothing in `/home/user/tribe-2-dec` or a worktree was changed.
- State: branch `tribe` is at 673e2a0. The audit read 502ef28. Since then P001-A.A version 3, P001-A.I version 2 and a progress update were merged, and nothing the audit measured changed: `git diff --stat 502ef28 HEAD -- apps packages db Makefile package.json CLAUDE.md AGENTS.md` is empty. Worktrees: wt-PROG3 bdcf5d4 plus uncommitted edits, wt-B2 a805ded, wt-A3 cea494f, wt-I2 1fc2ffb, wt-S4 d4ed0ff. The ledger has 3,730 rows: 0 done, 4 doing.
- Inputs: three cutters' proposals and three skeptics' reviews, covering 73 abstractions plus 23 items the cutters missed. Their notes are in `simplicity-audit/{cut,refute}-{product,tooling,process}/`. My re-measurements are in `simplicity-audit/synthesis/`.
- The rule applied (CLAUDE.md:55-56 and section 1.2):
  - An abstraction stays only if it has two real users today or a measured reason.
  - Aim for 2 to 4 times fewer branches and lines.
  - Never remove a protection: tests, row security, idempotency, append-only records, accessibility, and the designed states.
- Labels: every number is [measured] by the command or file named, unless it is marked [inferred].
- Paths: unless stated otherwise, a `refute-*/`, `cut-*/` or `synthesis/` path is under `<scratch>/simplicity-audit/`. A bare repository path is under `/home/user/tribe-2-dec/`.

## Counts

| Group | Reviewed: keep / cut / simplify | Missed items: keep / cut / simplify / gap |
|---|---|---|
| product | 6 / 13 / 11 (30) | 0 / 8 / 0 / 2 (10) |
| tooling | 3 / 7 / 8 (18) | 1 / 4 / 1 / 0 (6) |
| process | 8 / 5 / 12 (25) | 0 / 3 / 2 / 2 (7) |
| total | 17 / 25 / 31 (73) | 1 / 15 / 3 / 4 (23) |

- **No cutter proposal was refuted outright.** Skeptics refuted parts of these, marked "partly refuted" in the tables: product 5, 7, 10, 11 and 27; tooling 5, 8 and 10; process 2, 5, 16 and 24. This synthesis refuted one skeptic proposal: tooling missed item 2 (`progress.ts`).
- **Four final verdicts differ from the cutter's:**
  - product 7: simplify → cut until the first remote call;
  - tooling 5: cut → simplify;
  - tooling 8: simplify → cut;
  - process 12: simplify → cut.

## 1. Verdict tables

### 1a. Product (the planned architecture and the first build's engine)

| # | Abstraction | Verdict | Reason (and the skeptic's change) | Evidence | Expected cut | Carried by |
|---|---|---|---|---|---|---|
| 1 | The first build's engine (`apps/`, `packages/`, `db/`; conflict C-006) | simplify | Reference only; tests are ported where their design survives. Partly refuted: the cut from structure alone is 1.5-1.7x, not 1.9x. About 12 of 101 tests retire and about 20 need adapting. | prettier copies, printWidth 100: 3,510 formatted production lines, 484 decision points (cut-product/working-notes.md:11, :17); refute-product/working-notes.md:13-19 | 3,510 → about 2,065-2,312 lines; 484 → about 288 branches [inferred]; the rest of 2-4x comes from each re-adopted file's simplify pass | D-NEW-15; the re-adopting pockets in P002 to P007 |
| 2 | Kotlin Multiplatform `shared/` module | cut | The owner asked for an Android app (CLAUDE.md:36), and iOS is not in phase one (:223, :474). `shared/` holds only coroutines, and KMP adds quirks and a second HTTP stack. Change: 2 modules, not 3, because the baseline-profile template module holds both the generator and the Macrobenchmark tests. | spike `settings.gradle.kts` includes `:shared`, `:androidApp`, `:baselineprofile` and `:macrobenchmark` (cut-product/working-notes.md:40-44); KMP quirks in plan/02-decision-register.md:110 and :113; the developer.android.com baseline-profile page (refute-product/working-notes.md:36-37) | Gradle modules 4 → 2; KMP plugins 2 → 0; 6-8 one-implementation interfaces → 0 [inferred]; HTTP stacks 2 → 1 | D-NEW-16; P001-A.S, P006-A.1B |
| 3 | Separate worker process (`apps/worker`) | cut | Its only work is a queue with one `sleep` handler, plus the outbox (item 7). Stands. | apps/worker/src/main.ts:19-21 (one handler), :22-24 (heartbeats), :66-90 (outbox loop); books G p003 (plan/maps/books/G-front-back.md:331) designed it for three TypeScript apps | main.ts 211 → about 40 lines and 33 → about 6 branches inside the API; the package, tsconfig, config scope and 1 DigitalOcean component → 0 | D-NEW-17; P002-A.L retitled "periodic loop inside the API" |
| 4 | Monorepo packages: policy, validators, fixtures, contracts | cut | Their second and third users (the Expo app, a TypeScript web client) are gone under D14. contracts has 0 importers. Change: keep `packages/contracts/` as a plain folder holding only the contract file. | `git grep -n "@tribe/"` (refute-product/working-notes.md:20-21); packages/validators/src/index.ts:1 | 4 workspace packages → 0 (one plain folder stays); 8 config files → 0 | D-NEW-20; P002-A.C, P002-A.H |
| 5 | Contract pipeline: code-first `openapi.ts`, hand-written JSON schemas, a generator, an unused TypeScript client | simplify | There are two schema sources, and the generator is response-only with `as T`. Partly refuted: "about 30 lines, 15x" would delete the contract. Instead, a D1 spike chooses one source, and the web uses openapi-typescript and openapi-fetch. | apps/api/src/openapi.ts:1-12; plan/maps/guide/first-build-audit.md:267; refute-product/contract-estimate.yaml (7 operations, 347 lines) | 585 formatted lines → about 150 (zod-first, 3.9x) or about 377 (YAML-first, 1.6x) [inferred]; 2 schema sources → 1 | D-NEW-20; P002-A.F, P002-A.I, P005-A.P |
| 6 | Sign-in through a generic OIDC issuer (the books' Keycloak; the issuer double; auth_transactions) | cut | It is a self-run identity service and a test issuer for one client, while CLAUDE.md:246 says use the best existing service. Change: a slim one-time nonce table stays. Google ID tokens carry no age claim, so age moves to A03. The owner sees the restatement first (CLAUDE.md:286). | auth.ts 459 formatted lines / 83 branches, apps/issuer 213 / 57 (cut-product/working-notes.md:12, :17); db/migrations/0005:32, :139, :153; packages/policy/src/config.ts:28-33 | 672 → about 220 lines, 140 → about 32 branches [inferred]; 6 config keys → 1; 1 service is never deployed | D-NEW-21 (planned, Q1); P001-A.Q, P007-A.B |
| 7 | Outbox engine (work after commit) | cut until the first remote call (cutter: simplify) | All three production topics only insert an audit row. Partly refuted: after the cutter's own cuts no topic is left, so the engine, its table and its policies wait for the first pocket with a remote supplier call, and its 13 tests are ported there. | apps/worker/src/a02.ts:15-18; outbox.ts:38, :55-60 (test hooks); refute-product/working-notes.md:67-68 | outbox.ts 283 lines / 31 branches → 0 now (about 190 / 20 later) [inferred]; a02.ts 37 lines → 3 inserts in the command | D-NEW-17; P004-A.H to P004-A.M re-sequenced; P007-A.P |
| 8 | Second job queue `platform.jobs`, with worker heartbeats | cut | It has one handler (`sleep`) and no user. Stands. | db/migrations/0001_platform_jobs.sql (23 + 3 lines); apps/worker/src/main.ts:19-24 | 1 migration and its down file, about 50 worker lines, 5 config keys and 1 table without row security → 0 | D-NEW-17; P002-A.L |
| 9 | Provider inbox applied through an outbox hop | simplify | Change: store the evidence before projecting it, as the books require. Insert the evidence, set a SAVEPOINT, apply; on failure, roll back to the savepoint and commit the evidence as 'accepted'. The periodic loop applies it again later. | plan/maps/books/G-front-back.md:331; plan/maps/books/C-C.md:237; apps/api/src/commands.ts:78 | 1 async hop and 1 handler per event type → 0; about 10 probe-signer lines | D-NEW-17; P004-A.N, P004-A.O |
| 10 | Two session-epoch sources | cut one | Partly refuted (the cutter kept the wrong one): keep `app.session_epochs` and `epoch_ok()`, and drop `accounts.session_generation`. Reading the column from `epoch_ok()` recurses. | refute-product/epoch-single-counter.out ("stack depth limit exceeded"; policy 0005:96); 0005:243 (the only write), :104 (grant); `git grep session_generation` finds no reader | 1 column, 1 grant, 1 UPDATE, `logout_everywhere` (inlined) and the epoch_admin role → 0 | D-NEW-18; P003-A.J |
| 11 | Idempotency spine (`runCommand`) and the separate sign-in key path | keep | It protects money (CLAUDE.md:314). Partly refuted: routing revoke through runCommand gives `UPDATE 0` and then a 409. Sign-in has no actor, so it replays by its consumed nonce. Revoke finalizes its key before the epoch moves. | refute-product/epoch-idem-scenario.out; 0003:100-102; apps/api/src/commands.ts:49-51 | no line target (a protection) | D-NEW-18; P004-A.B to P004-A.F |
| 12 | Configuration registry: 36 keys with per-process scopes | simplify | 21 tuning knobs and 5 test knobs are not configuration. Stands. | packages/policy/src/config.ts:5-43 | 36 → about 8 keys; 76 → about 25 lines; 8 → 2 branches | D-NEW-19; P002-A.K |
| 13 | Test probes and test switches in production code | cut | Test code ships in production, including one security defect: the x-probe-actor fallback. Stands. | apps/api/src/main.ts:19-23; app.module.ts:7; http.ts:61; commands.ts:56-65; outbox.ts:60 | about 300 formatted lines and 40 branches leave production | D-NEW-19; each re-adopting pocket |
| 14 | Preview shim `apps/shim/server.py` and its copy | cut | It exists only for the Emergent platform's preview, and DigitalOcean has no such need. Stands. | apps/shim/server.py:1-2 ("Copied over /app/backend/server.py"); ledger P002-A.R "Shim fallback" | 230 Python lines and a Python runtime → 0 | D-NEW-26; P002-A.R retired |
| 15 | NestJS: a folder and module per pocket, with boundaries through packages | simplify | There are 0 `@Injectable` classes; decorators sit only on 4 controllers and the probe. Stands. | the NestJS closure is 97 of 239 lockfile packages (refute-product/working-notes.md:22); cut-product/working-notes.md:25-26 | module folders: one per pocket → 7 (one per book part); no per-pocket module classes | D-NEW-19; P002-A.B |
| 16 | An Android Gradle module per pocket | simplify | It would mean 100+ build files for an isolation that one lint rule gives. Stands. | plan/maps/guide/phases-P041-P060.md:51; phases-P021-P040.md:1204 | 100+ build files → 2 modules; the wiring → 1 lint rule | D-NEW-16; P006-A.1B |
| 17 | Offline draft journal (an operation log plus twin reducers) | simplify | Change: keep encryption with platform keys, as the books require: one AES-GCM file per draft with an AndroidKeyStore key, and memory-only drafts as the fallback. | plan/maps/books/C-B.md:21, :24; G-S.md:548, :559, :910 | 2 reducers, the vector suite and the journal schema → one PUT endpoint and one encrypted file per draft (about 3-4x) [inferred] | D-NEW-23; P006-A.1K, P012 (B01) |
| 18 | Next.js web app (`apps/web`) | simplify | Phone features belong in the app (CLAUDE.md:474). Change: `clubs/[handle]` needs a browser (plan/maps/books/C-F.md:46-47), which makes about 16 routes; the web calls the API with openapi-fetch. | cut-product/web-routes.txt (25 routes); apps/web is a 2-line README | routes 25 → about 16; no TypeScript client package; no web container until the first dynamic page | D-NEW-25 |
| 19 | Supplier adapters (one per supplier, plus about 20 adapters named in the books) | simplify | Change: one file per capability, exporting `kind` unions, with opaque references in feature tables, and lint allows features to import only these files. | adapter mentions in the maps: payment 16, live 16, video 13, provider 13 (cut-product/working-notes.md:32-33); CLAUDE.md:248 | about 20 named adapters → about 6 capability files; the interface, factory and switch per supplier → 0 | D-NEW-22 |
| 20 | Cloudflare Stream as a live backup behind the video adapter | cut | It is a second implementation with no user, and the confirmation test already compares the two suppliers. Stands. | CLAUDE.md:259-260 | a second video implementation, a second upload client and a runtime switch → 0 (about half the video-supplier code) [inferred] | D-NEW-22; T12 |
| 21 | Mux Data SDK in the Android player | cut | Books E11 rejects hosted viewer analytics (plan/maps/books/C-E.md:207). Metrics 3 and 5 come from player events (CLAUDE.md:168, :170). Change: Exodus has no Mux signature, so the cut rests on E11 and D15, not on metric 17. | CLAUDE.md:253; refute-product/exodus-trackers-excerpt.json | 1 third-party SDK → 0 | D-NEW-22; T11 |
| 22 | Server-side media workers (FFmpeg, Whisper, ClamAV, OTIO) | cut | Mux converts the video, and bytes go straight to the supplier (CLAUDE.md:249, :262). Stands. | mentions in the maps: FFmpeg 261, Whisper 38, ClamAV 28, OTIO 434 (cut-product/working-notes.md:34-36) | 1 CPU-heavy service, its image and its topics → 0 | D-NEW-24 |
| 23 | Media3 playback stack | keep | It is open source and the same player class YouTube uses; the guard is against wrappers. Stands. | CLAUDE.md:264; D-162 | none | none |
| 24 | Live rooms: LiveKit plus the books' broadcast stack (IVS, MediaMTX, Egress) | simplify | One live supplier. Stands. | plan/maps/books/C-D1.md:185; G-M.md:169 | live suppliers 2-3 → 1; live adapters 2 → 0 | D-NEW-22 |
| 25 | Payments: Razorpay plus Google Play Billing (and the books' Cashfree) | keep | Both rails are needed. Cashfree is dropped. Stands. | plan/maps/books/C-C.md:345, :513 | payment suppliers 3 → 2; one entitlement path | D-NEW-22 |
| 26 | Extra services: OPA or OpenFGA, TigerBeetle, Temporal, OpenSearch, Redis | cut | No measured need. Stands. | cut-product/working-notes.md:34-36; plan/maps/books/C-A.md:30, :38, :247 | up to 5 services → 0 | D-NEW-24 |
| 27 | DigitalOcean App Platform components | simplify | Partly refuted: the Deploy button supports only Dev Databases and cannot connect a managed one. One spec file holds the API, a PRE_DEPLOY migration job and the managed database, and the owner signs the set-up steps in OWNER-ACTIONS.md. | docs.digitalocean.com, add-deploy-do-button, fetched 2026-12-08 (refute-product/working-notes.md:38-40); CLAUDE.md:238-241 | billed components 4-5 → 2, plus a static site | D-NEW-26; Q2 |
| 28 | Database protections (forced row security, minted claims, append-only records) | keep | These are protections. Stands. | db/migrations/0003:28 (`epoch_ok`), 0003:100-102 | none | none |
| 29 | Database tooling (migrate, lint, testdb, rehearse) | keep | Every migration and every database test uses it. Stands; `rehearse.mjs` gets a portable rewrite. | cut-product/working-notes.md:13 | rehearse.mjs 179 → about 120 lines | P003-A.C, P003-A.U, P005-A.Q |
| 30 | In-memory rate limiter, per process | keep | One process (D-NEW-17) makes an in-memory limit correct. Change: key the IP bucket on `do-connecting-ip`, because `trust proxy` "loopback" gives the ingress IP on App Platform. The account bucket comes from the validated session, and the limits become constants. | apps/api/src/main.ts (`trust proxy`); the DigitalOcean support page (refute-product/working-notes.md:41-42) | 3 config keys → 0; 1 branch a client could spoof → 0 | D-NEW-19; P002-A.N |
| M1 | `app.draft_probes`: a stand-in for B01 drafts that ships in production | cut | Its per-account test moves to B01's real drafts table. | 0005_accounts.sql:80-86, :93, :102-103, :107; apps/api/src/auth.ts:151-172 | 1 table, 3 endpoints and 3 contract operations → 0 | D-NEW-20; P012 (B01) |
| M2 | The age verdict inside sign-in | cut from sign-in | Google ID tokens carry no age claim. The books put age in A03, whose decision gates account creation for the 18+ pilot (CLAUDE.md:15). | 0005:70-77, :173-174, :189; apps/api/src/auth.ts:31, :84-85; plan/maps/books/C-A.md:41, :44-48 | 1 table, 2 parameters and 2 token claims → 0 in sign-in | D-NEW-21; P009 (A03) |
| M3 | The `_spine_probe` test schema | cut | Tables with real owners now exist, so the tests move to them. | db/test-migrations 9001-9003 (77 + 10 lines); db/migrate.mjs (`--with-test`, `MIGRATE_DIRS`); outbox.ts:110-123 | 87 SQL lines and the test-set branches → 0 | D-NEW-20; P003-A.U |
| M4 | The injected Clock port | cut | One flow has two time sources, and the only second user is a test double. Stored instants use database time, tests set timestamps directly, and in-process timers use node:test `mock.timers` (Node v24.22.3: `typeof mock.timers.enable` is "function"). | packages/policy/src/clock.ts; `git grep -c clock`: commands.ts 9, outbox.ts 10, worker main.ts 8, auth.ts 4, http.ts 3, limiter.ts 4; outbox.ts:132 | 1 port and about 38 call sites → 0 | D-NEW-19; P004-A.Q retitled |
| M5 | Zammad, Alertmanager, an OpenTelemetry pipeline, ClickHouse, tusd | cut | Phase one needs none of them, and tusd contradicts CLAUDE.md:262. | plan/maps/books/C-C.md:237; C-G1.md:47; C-G2.md:64; C-B.md:239-240, :61, :63 | 5 services → 0 | D-NEW-24 |
| M6 | Image and file storage has no decision | gap | Use one object store with presigned direct uploads as one more capability file, and Mux thumbnails for video. | CLAUDE.md:249 names only video; 64 mentions of Sharp in plan/maps | avoids tusd and Sharp workers | D-NEW-24; P001-A.N |
| M7 | A local relational database on the phone (Room or SQLDelight) | cut | Drafts are encrypted files, uploads use WorkManager's own store, and offline video uses Media3's DownloadManager. Add a database only with a measured need. | plan/maps/books/G-S.md:562, :910 | 1 local database layer → 0 | D-NEW-16 |
| M8 | A crash-reporting SDK (and the push SDK) | cut the crash SDK | Exodus flags Crashlytics (27) and Firebase Analytics (49), and metric 17 allows zero trackers. FCM is adopted only after an Exodus scan of a test build. | CLAUDE.md:178, :182; refute-product/working-notes.md:43-45 | 1 SDK → 0 | D-NEW-24; P006-A.1R |
| M9 | How migrations run on DigitalOcean | gap | No planned component runs `db/migrate.mjs`, and the roles must be created on the managed cluster. | scripts/pg-bootstrap.sh:114-122 | none (a missing step) | D-NEW-26; Q2 |
| M10 | Runtime `GET /api/openapi.json` | cut | Once the contract is a committed file checked by git diff, serving it has no user. | apps/api/src/openapi.ts:10, :66-67; app.module.ts:7 | 1 controller and 1 operation → 0 | D-NEW-20; P002-A.F retitled |

### 1b. Tooling (the scripts of P001-A)

| # | Abstraction | Verdict | Reason (and the skeptic's change) | Evidence | Expected cut | Carried by |
|---|---|---|---|---|---|---|
| 1 | `scripts/progress.py` as a whole | simplify (rewrite as version 4) | Version 3 grew to 849 code lines. The cutter's sketch gives the same verdicts on all 4 committed runs. Change: against v3 the cut is 3x; use a whitelist command regex, a 3-line flock and a file-level skip check. The skeptic's `progress.ts` is refuted: see M2. | wt-PROG3 bdcf5d4: 849 code lines, 312 decision points, 92 functions, a 1,154-line test (section 5); cut-tooling/notes.txt:23-25 | 849 → about 280 lines; 312 → about 110 decision points; tests 1,154 → about 400 [inferred] | D-NEW-2; P001-A.PROG version 4 |
| 2 | progress.py: four output formats (spec, TAP, Gradle, pytest) | cut | There is one format: JUnit XML. Stands, with one correction: 3 of the 5 recorded commands force the spec reporter by flag, and 2 by the PATH pin. | refute-tooling/notes.txt:18-19 | about 12 lines and 14 decision points; v3's planned pytest and Gradle readers are never written | D-NEW-1, D-NEW-2 |
| 3 | progress.py: the Head class (a `git cat-file --batch` reader) | cut | Use one detached worktree per run, which check 4 needs anyway. Stands. | worktree add takes 0.36-0.44 s and remove 0.09-0.10 s (refute-tooling/notes.txt:46-48) | about 30 lines and 9 decision points | D-NEW-2 |
| 4 | progress.py check 1 (three git calls per done pocket) | simplify | Use one git log. Change: add `--full-history` (6 commits instead of 4 today) and refuse a shallow clone. | refute-tooling/notes.txt:24-25 | 12 → 6 lines; 5 → 2 decision points; 3N git processes → 1 | D-NEW-2 |
| 5 | progress.py: a static scan of test sources for skip markers | simplify (cutter: cut) | Partly refuted: a proof from the run alone can be forged with a named test inside a skipped describe plus a printed fake pass line. A 2-line file-level marker check stays until the ESLint skip rules run in CI. | refute-tooling/notes.txt:49-53 | the 20-line walk and v3's planned ~100-line lexer → 2 lines | D-NEW-2, D-NEW-12 |
| 6 | progress.py v3 safety machinery (lock, command grammar, validator) | simplify | A one-line whitelist regex refuses 10 of 10 forgeries, while v3's grammar accepts 6. Keep the flock, with the lock file in the common git directory. | refute-tooling/notes.txt:20-23, :38-39; cut-process/notes.md:30 | an about 50-line grammar and validator → about 5 lines | D-NEW-2 |
| 7 | progress.py: record and the re-check runner | keep | Every pocket and every progress update uses them. Stands. | cut-tooling/notes.txt:9 | about 45 → 35 lines | D-NEW-2 |
| 8 | `scripts/verify-steps.mjs` | cut (cutter: simplify) | Partly refuted: the 42-line sketch brought back both review blockers (a step that ignores TERM, and an orphan that makes the runner wait). GNU `make -k` with a loop over the layers needs 0 tool lines. | refute-tooling/notes.txt:12-17, :57-59; wt-B2 a805ded: 201 code lines / 49 decision points, test 619 / 37 | 820 code and test lines and 86 decision points → 0 | D-NEW-4; P001-A.B version 3 |
| 9 | `scripts/p001/compare-steps.mjs` | cut | Comparing names between two suite runs is `comm`. Stands. | wt-S4 d4ed0ff: 86 code lines / 23 decision points; no consumer but its own tests (cut-tooling/notes.txt:47) | 86 lines, 23 decision points and about 70 test lines → 0 | D-NEW-4; P001-A.S4 |
| 10 | `scripts/p001/platform-facts.mjs` | cut | The facts are raw command output. Partly refuted: the sketch runs `yarn --version`, which writes files, against A's R6 ("creates no file"). Read versions from package.json instead. | tribe 673e2a0: 467 code lines / 176 decision points / 118 functions, a 826-line test; refute-tooling/notes.txt:32-33 | 467 → about 40 lines; 176 → about 19 decision points; test 826 → about 60 [inferred] | D-NEW-5; P001-A.A version 4 |
| 11 | `scripts/p001/android-sdk.sh` | keep | Its pins and checksums are the protection. Stands. | cut-tooling/notes.txt:13 | 50 → about 45 lines (drops `--check`) | D-NEW-6; P001-A.I |
| 12 | `scripts/gate.mjs` and `scripts/redlog.mjs` (the tests-first gate) | keep | The gate is the root of trust (D-163). Change: do not merge the two files, which would save 5 lines and edit the root of trust. | the merged sketch passes `gate.test.mjs` 10 of 10 (refute-tooling/notes.txt:27-28) | trims only (D-NEW-10) | D-NEW-10 |
| 13 | `scripts/suite-check.mjs` | simplify | Its source scan moves into ESLint once lint runs in CI. Stands. | cut-tooling/notes.txt:16, :52 | 14 → about 10 lines; 15 → about 9 decision points | D-NEW-12 |
| 14 | `scan-logs.mjs` and `secret-scan.sh` (two secret scanners) | simplify (merge) | One of them reads `/app` paths that do not exist. Change: planted.mjs and tools.test.mjs change with the merge; add an FCM key pattern and exclusions for literal names. | refute-tooling/notes.txt:29-31; cut-tooling/notes.txt:32-34 | 58 → about 37 lines in one file | D-NEW-11; P005-A.U |
| 15 | `evidence/*/mutations.py` (four copies of the planted-defect harness) | cut | One runner, with the data in JSON. Change: add a per-run timeout. | cut-tooling/notes.txt:56-57; cut-process/notes.md:20 | harness 158 → about 35 lines; 41 → about 12 decision points; 374 data lines move unchanged | D-NEW-9; P005-A.X |
| 16 | Support for both Node 22 (TAP) and Node 24 | cut | package.json pins Node ">=24 <25". Change: TAP is already dead, by flag or by pin. | package.json:14-15; refute-tooling/notes.txt:18-19 | about 10 lines, 10 decision points and the TAP tests | D-NEW-1 |
| 17 | Six copies of the node:test output regexes | simplify | With JUnit XML, no output regex is left in progress.py; whatever stays lives in one module. Stands. | cut-process/notes.md:50-51 | the drift between copies goes | D-NEW-1, D-NEW-2 |
| 18 | Types: JSDoc `@ts-check`, untyped JavaScript, untyped Python | simplify | Use inline annotations in `.ts` files, which Node 24 runs with no warning, and typed Python checked by `mypy --strict`. Stands. | cut-tooling/notes.txt:43; refute-tooling/notes.txt:44; progress.py v2 has 128 ruff ANN findings (cut-tooling/notes.txt:9) | JSDoc type lines → inline annotations | D-NEW-12 |
| M1 | `scripts/planted.mjs` and its test | cut | 7 of its 8 rows repeat existing tests. The 8th proves nothing, because scans already fail with no plant, and it writes a file into the live repository. | refute-tooling/notes.txt:60-63; evidence/P001-A.B/baseline/11-scans.log | 57 + 13 code lines → 0 | D-NEW-11 |
| M2 | Two tooling languages (the skeptic proposed `progress.ts`) | keep Python for progress.py (refuted by this synthesis) | The evidence becomes JUnit XML. Node 24 has no XML parser, and Python 3.13 has ElementTree. The other Python files go anyway (items 15, M6). | the command in D-NEW-2 prints `[ [ 'domain' ], 'undefined', 'v24.22.3' ]` (no xml, sax or dom module, no DOMParser); Python 3.13.18 has `xml.etree.ElementTree` | Python shrinks to one file | D-NEW-2 |
| M3 | Pre-simplify code copies committed as evidence | cut | Commit at green and simplify in the next commit; `git show` gives back the earlier code. | tribe: simplify-before-v2.mjs (278 lines) and android-sdk.pre-simplify.sh (65); wt-PROG3 progress.pre-simplify.py, about 840 code lines (refute-tooling/notes.txt:64-65) | about 1,140 duplicate code lines | D-NEW-6 |
| M4 | `make verify` steps that check only frozen first-build files | simplify | `numbers` and `scans` read only `memory/product/try`, so this build's reports and evidence are never checked. | Makefile:33-40; `node scripts/numbers-lint.mjs reports/P001-A.md` prints `"numbers_ok":false` | point the numbers check at `reports/*.md` and the scanner at `evidence/`; drop briefing-check | D-NEW-11 |
| M5 | `scripts/evidence-pack.mjs` | cut | It writes a second evidence format, and nothing calls it but its 2 tests. | scripts/test/evidence.test.mjs:56-77 | 25 code lines and 2 tests → 0 | D-NEW-6; P001-A.S4 |
| M6 | P001-A.I one-off version-check scripts | cut | They are one-off evidence code in two languages. The SDK manifest check that D-161 cites stays. | evidence/P001-A.I: version-sources.sh, catalog-versions.py (56 code lines), counts.sh (45), shmetrics.sh (13), sdk-manifest.py (98); D-161 Sources | all but sdk-manifest.py → 0, once their outputs are committed | D-NEW-6; P001-A.I |

### 1c. Process (how pockets are specified, proven, reviewed and recorded)

| # | Abstraction | Verdict | Reason (and the skeptic's change) | Evidence | Expected cut | Carried by |
|---|---|---|---|---|---|---|
| 1 | Spec unit = ledger row (the section 4 flow runs once per row) | simplify | 2,886 of the 3,330 build rows are steps of 111 features, and the guide itself writes one restatement, one plan, one converge and one evidence pack per feature. Change: the unit key is the feature code from the title; the new entry supersedes D-155 by name; the spec is the guide's size. | cut-process/notes.md:43-47; refute-process/notes.md:6, :28 | specs, reviews and defect lists 3,330 → 555 (6.0x) | D-NEW-7 |
| 2 | One done-check shape for every row | simplify | 961 rows (25.8%) have no natural test. Partly refuted: the kind cannot be declared by the agent. It is computed from the commit's paths, and from the title for run pockets. | cut-process/notes.md:47-48; refute-process/notes.md:9 | no invented tests for 961 rows | D-NEW-3; P001-A.PROG version 4 |
| 3 | Human-readable test output as the evidence format | simplify | 11 scripts parse human output, and Node 22 prints TAP when piped. Change: Node's failure type says nothing, so judge the failure body. Gradle writes per-class files and leaves stale XML when UP-TO-DATE. | cut-process/notes.md:50-54; refute-process/notes.md:12-13 | 10 parsers and 4 formats → 1 reader and 1 format; about 110 → 25 lines in progress.py | D-NEW-1 |
| 4 | progress.py and the ledger columns | simplify | The phase and evidence columns derive from the id. Change: the lock must live in the common git directory; 6 → 4 columns saves 16%. | cut-process/notes.md:29-31; refute-process/notes.md:29 | 2 columns and their validation branches → 0 | D-NEW-2; T18 |
| 5 | spec.md, plan.md and tasks.md for every pocket | simplify | Partly refuted (the cutter's single file): the Spec Kit lean preset still has three files, so write them once per unit. | refute-process/notes.md:10; .claude/skills/spec-kit/SKILL.md:31, :36 | written 555 times instead of 3,330 | D-NEW-7 |
| 6 | An independent review per pocket, and the review → new version ratchet | simplify | Each review round grew the code up to 2.8x and the tests 3-12x. Change: typed findings, a carve-out for risky pockets, a review at least every 400 lines, and committed findings. | cut-process/notes.md:34-36, :70-73; refute-process/notes.md:31 | reviews 3,330 → about 555 plus the carve-out pockets | D-NEW-8 |
| 7 | A planted-defect runner per pocket | simplify | One runner, run by the reviewer and judged on assertions. | cut-process/notes.md:20; cut-tooling/notes.txt:35 | 5-7 runner copies → 1; runs 3,330 → 555 | D-NEW-9; P005-A.X |
| 8 | Full-suite before and after logs copied into every pocket | simplify | The same log was recorded 3 times at 75c1b25, and only for the harness layer. Change: one file set per commit, every layer, kept in git, because Actions logs live at most 90 days in a public repository. | cut-process/notes.md:22-23; refute-process/notes.md:17-18 | 1-2 files and 200-900 lines per pocket → 0 | D-NEW-4 |
| 9 | Tests-first gate and its red-log ledger | simplify | One way to record, with numbered entries; today 13 of 15 entries carry hand-made suffixes. | refute-process/notes.md:23; cut-process/notes.md:67-68 | the id bookkeeping → 0 | D-NEW-10 |
| 10 | simplify.txt per pocket, measured with four tools | cut | Commit at green, simplify in the next commit, and write one report line with one meter (lizard is the candidate). | cut-process/notes.md:57; refute-process/notes.md:38 | 1 file of 9-45 lines per pocket → 1 report line; 4 meters → 1 | D-NEW-13; T4 |
| 11 | version-N evidence folders and pre-simplify copies | cut | They copy what git holds. Change: push rework branches and never squash them. | `git ls-files evidence` at 673e2a0: version-1 folders hold 25 files and 2,057 lines; the pre-simplify copies are 343 lines | about 2,400 lines now; 10+ files per future rework | D-NEW-6 |
| 12 | Tools and source trees kept inside `evidence/` | cut (cutter: simplify) | CLAUDE.md:373 keeps helper scripts in `scripts/`, and each output names the commit of the tool that made it. Change: the spike tree is deleted, not moved into `apps/android`. | at 673e2a0: 12 tool files with 1,243 lines, and the spike tree with 18 files and 3,839 lines | 1,243 + 3,839 lines leave `evidence/` | D-NEW-6; P001-A.W |
| 13 | A report section per pocket in `reports/<phase>.md` | simplify | Sections run to about 2,300 characters, with lines up to 681 characters, and the numbers lint fails on them. Change: one line of at most 160 characters per pocket plus a unit summary of at most 5 lines, and the numbers lint runs on `reports/`. | `wc -c reports/P001-A.md` = 13,896; longest line 681 characters; "(measured" 26 times, "[measured]" 0 times; numbers-lint `numbers_ok` false | about 2,300 → about 600 characters per pocket | D-NEW-13; T17 |
| 14 | HANDOFF.md and NOTES.md as two session notes | simplify (merge) | Two notes, and one is stale (NOTES.md:10). Stands. | `wc -l HANDOFF.md NOTES.md` = 54 total; cut-process/notes.md:58-59 | 2 files, 54 lines → 1 file of about 25 lines | D-NEW-13; T16, T21 |
| 15 | BLOCKERS.md | cut | It repeats OWNER-ACTIONS.md's Needed by column and the ledger's `blocked` status. Change: that column already exists, so the cut is a deletion only. | BLOCKERS.md:7 (B-001 needs OA-02 and OA-03); OWNER-ACTIONS.md:7 | 1 file and 1 id series → 0 | D-NEW-13; T3 |
| 16 | `plan/repo-map.md` and its test in the permanent suite | cut (after S4) | The test reads the frozen commit dc64176, and D-MAP is in no register. Partly refuted: check 3 did not force this test. Change: the Lightness list moves into a register entry. | refute-process/notes.md:8, :31-33 | 191 lines (the map and its test) and 17 planted defects → 0 | D-NEW-14; P001-A.S4 |
| 17 | CLAUDE.md section 10, the first-session steps | simplify | Steps 4 to 8 are one-time and done, or done once S4 merges. Change: write "treat the repository as public". | CLAUDE.md:476-485 | about 9 lines and 900 characters read at every session start | T22 (after P001-A.S4) |
| 18 | OWNER-ACTIONS.md (ready-to-sign sheets) | keep | It holds the owner-only actions (CLAUDE.md:381) and absorbs BLOCKERS.md. Stands. | OWNER-ACTIONS.md:7-9 | none | none |
| 19 | PROGRESS.md and the 3-hour Hinglish update | keep | It is the owner's rule (CLAUDE.md:401). Stands. | CLAUDE.md:401, :411 | none | none |
| 20 | Decision register | keep | CLAUDE.md:379. Stands. | plan/02-decision-register.md:1-9 | none | none |
| 21 | plan/conflicts.md | keep | It applies the order of truth (CLAUDE.md section 0). Stands. | plan/conflicts.md:3-12 | none | none |
| 22 | Owner restatement for money, sign-in, permissions or deletion | keep | CLAUDE.md:286; posted once per unit. Stands. | CLAUDE.md:286 | fewer posts per feature | D-NEW-7 |
| 23 | B-phase prove pockets and `gates/<phase>.md` | keep | CLAUDE.md:405, :458. Stands. | CLAUDE.md:405, :458 | none | none |
| 24 | Owner preview (`previews/<pocket>/`, PREVIEW.md, an APK per phase) | keep | Partly refuted: goldens per pocket in `previews/<pocket>/` would make one pocket edit another's images, against D8. Goldens live in the feature's test folder and are read from the commit. | CLAUDE.md:430, :445-455 | avoids a second set of images | D-NEW-13; T19, T20 |
| 25 | Lean context rules (section 7) | keep | They save credits and keep the work accurate. Stands. | CLAUDE.md:361-375 | none | none |
| M1 | Two layers of process tools, with the first build's still wired into `make verify` against the old tree | simplify | numbers-lint and the scans read only `memory/product/try`; strikes.mjs defaults to `/app`; evidence-pack, founder-check, rehearsal-report and context-overhead have no users. | Makefile:33-40; refute-process/notes.md:35 (233 lines of inherited process scripts, 214 test lines) | keep only the tools with a real input | D-NEW-11; P001-A.S4 |
| M2 | A self-declared "Changes a screen: yes or no" line in spec.md | cut | The rule fails open, and all four specs say no. Derive it from the pocket's commit instead. | scripts/progress.py:316 | the line, its regex and the way around the preview rule → 0 | D-NEW-3 |
| M3 | Reviews and planted defects leave no committed record | gap | Check 5 cannot verify that a review happened, and unpushed rework branches die with the session. | 1,298 lines of findings untracked (refute-process/notes.md:36); HANDOFF.md:18 | none (adds evidence/<unit>/review.md) | D-NEW-8 |
| M4 | `plan/maps` (D-156): 30 files, 6.2 MB, 18,054 lines, untracked | simplify | These are second-hand summaries outside the order of truth, and the guide already names the exact book pages. Keep an index of about 111 lines and move the conflict candidates into conflicts.md. | `git status --porcelain` shows `?? plan/maps/`; plan/02-decision-register.md:31-37 | 18,054 untracked lines → about 111 tracked lines | D-NEW-14 |
| M5 | The guide's per-feature artifacts have no mapping to CLAUDE.md's records | gap | Without one conflicts row, each feature would produce both sets. | restatement.md 111 times, an approval file 112, a founder-check script 112, STATUS.md 112 mentions (refute-process/notes.md:37) | avoids duplicate records per feature | C-NEW-8 |
| M6 | Per-phase gate re-base (D-163) | cut | Every change since a627e97 is already gated, and gate.mjs judges each file by its earliest red log. A re-base costs about 200 config commits and can move the base past an unflagged violation. | plan/02-decision-register.md:125; scripts/gate.mjs:17-23; memory/product/try/VISIT-LIST.md:57 | about 200 config commits → 0 | D-NEW-10 |
| M7 | The slug in spec folder names (D-155) | cut | It forces a glob and a "found N specs" branch. | scripts/progress.py:312-314; plan/02-decision-register.md:19-29 | the glob and one branch → 0 | D-NEW-7 |

## 2. Decisions the orchestrator can take now (CLAUDE.md D13)

These are draft register entries. Number them from D-165 when recording; plan/02-decision-register.md ends at D-164.

- **Statuses** follow the register's own: decided, planned or superseded.
- **Shape of each entry:** status, then evidence, then choice, then undo.
- **Owner questions:** D-NEW-21 waits for Q1. The Deploy-button part of D-NEW-26 waits for Q2.

### D-NEW-1 · Test evidence is the test runner's JUnit XML (Node 24 only)
- **Status:** decided; applies from P001-A.PROG version 4.
- **Evidence (measured):**
  - The run: `node --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit --test-reporter-destination=out.xml a.test.mjs`, on Node v24.22.3.
    - It exits 1 on a failing test and still prints the spec report.
    - The XML holds `<testcase name="R1 passes">` and `<testcase name="R2 fails">`, with `<failure type="testCodeFailure">` (synthesis/junit-check/out.xml).
  - Node gives every failure that one type; only the failure body says AssertionError (refute-process/notes.md:12).
  - Gradle 8.14.3 writes one XML per class and leaves the old XML when the task is UP-TO-DATE (refute-process/notes.md:13).
  - Node 24 writes absolute `file=` paths (refute-process/notes.md:39).
  - 11 scripts parse human test output today (cut-process/notes.md:50-51).
  - package.json:14-15 already pins Node ">=24 <25".
- **Choice:**
  - `evidence/<pocket>/tests/` holds the runner's XML, unedited, plus `run.txt` with the command, its start time and its exit code. The spec reporter stays on stdout for people.
  - `judge()` works per runner:
    - Node: the failure body contains AssertionError or ERR_ASSERTION.
    - JUnit: the failure type is AssertionError, AssertionFailedError or ComparisonFailure.
    - pytest: a `<failure>`, not an `<error>`.
  - Gradle runs use `--rerun`, and every testsuite timestamp must be later than the start time.
  - Record in the main checkout, so `file=` never holds a scratch path.
  - Node 22 and TAP support are dropped.
- **Undo:** re-record `tests.txt` with the spec reporter; version 2's reader is on `tribe`.

### D-NEW-2 · progress.py version 4: about 280 typed lines, and a 4-column ledger
- **Status:** decided. P001-A.PROG version 4 carries it and replaces the unmerged version 3 (branch rework-PROG3).
- **Evidence (measured):**
  - Size today:
    - Version 3 at bdcf5d4: 849 code lines, 312 decision points, 92 functions, and a 1,154-line test (commands in section 5).
    - Version 2 on `tribe`: 483 lines, 195 decision points, 46 functions, and a 296-line test.
  - The cutter's sketch has 270 lines, 106 decision points and a highest function complexity of 5. It gives the same check 2 and 3 verdicts on all 4 committed runs (cut-tooling/notes.txt:23-25).
  - Command checking:
    - A whitelist regex refuses 10 of 10 forgeries, while v3's grammar accepts 6 (refute-tooling/notes.txt:38-39).
    - The extended regex below accepts both real command shapes, and refuses all 12 forgeries I tried: `;` chains, `$(...)`, backticks, `||`, `--import`, `NODE_OPTIONS`, `PATH=fakebin`, `fakebin/node`, `/tmp` and `../` test files, a reporter module, and an XML destination outside `evidence/`.
  - `git rev-parse --git-path progress.lock` gives a different file in each worktree (cut-process/notes.md:30).
  - A detached worktree takes 0.36-0.44 s to add (refute-tooling/notes.txt:46).
  - Dropping the two derived columns saves 29,855 of 186,229 bytes (refute-process/notes.md:29).
  - Node 24 has no XML parser: `node -p "[require('module').builtinModules.filter(m=>/xml|sax|dom/i.test(m)), typeof DOMParser, process.version]"` prints `[ [ 'domain' ], 'undefined', 'v24.22.3' ]`. Python 3.13.18 has `xml.etree.ElementTree`.
- **Choice:**
  - Rewrite from the sketch in typed Python, checked by mypy `--strict` and ruff `ANN` and `C901`.
  - Check 4 (the re-check) runs in one `git worktree add --detach <tmp> HEAD` per run, with a minimal environment and a timeout that kills the whole process group.
  - Check 1 is one `git log --full-history --format=%x00%H --name-only HEAD -- evidence`, and a shallow clone is refused.
  - A recorded command must fully match:
    `(PATH=/opt/node24/bin:\$PATH )?node --test( --test-reporter=(spec|junit)| --test-reporter-destination=(stdout|evidence/[\w.-]+/tests/[\w.-]+\.xml)| --test-concurrency=\d+| --test-timeout=\d+)*( [\w-][\w.-]*(/[\w-][\w.-]*)*\.test\.m?js)+`
  - Ledger writes:
    - A 3-line flock on a lock file in `git rev-parse --git-common-dir`.
    - The ledger is re-read before each write, written to a unique temp file, and moved into place with `os.replace`.
  - The pocket's kind comes from D-NEW-3.
  - A 2-line file-level skip-marker check stays until the ESLint skip rules run in CI (D-NEW-12).
  - The ledger columns are `id, title, status, commit`.
- **Undo:** merge rework-PROG3 at bdcf5d4.

### D-NEW-3 · The done-check depends on the pocket's kind, and the script computes the kind
- **Status:** decided; P001-A.PROG version 4 carries it; CLAUDE.md T19.
- **Evidence (measured):**
  - 961 of the 3,730 rows (561 document steps and 400 prove pockets, 25.8%) have no natural test (cut-process/notes.md:47).
  - scripts/progress.py:303-323 asks every done row for `tests.txt` and spec-named tests.
  - The self-declared "Changes a screen" line (scripts/progress.py:316) fails open, and all four specs say no.
- **Choice:** the kind is computed, never chosen:
  - code: the pocket's commit changes anything under `apps/`, `packages/`, `db/` or `scripts/`. Checks 1 to 3 apply.
  - run: the title is Converge, Evidence and close, Speed and lightness, or a prove pocket. Check 1 applies, plus the committed raw output of its step, linked from the report or `gates/<phase>.md`.
  - doc: anything else. Check 1 applies to the committed document.
  - A commit that changes a screen file must also change that screen's goldens. The "Changes a screen" line goes.
- **Undo:** every row needs a tests file again.

### D-NEW-4 · The full-suite proof compares test names, without verify-steps or compare-steps
- **Status:** decided. P001-A.B version 3 carries it (it retires verify-steps and B's R4), and so does P001-A.S4 (it drops compare-steps). CLAUDE.md T2.
- **Evidence (measured):**
  - Sizes (commands in section 5):
    - verify-steps version 2 at wt-B2 a805ded: 201 code lines and 49 decision points; its test, 619 and 37.
    - compare-steps at wt-S4: 86 lines and 23 decision points.
  - The 42-line sketch brought back both review blockers (refute-tooling/notes.txt:12-17).
  - `make -k` keeps going and prints one `make: *** [Makefile:N: target] Error N` line per failing target (refute-tooling/notes.txt:57-59).
  - Makefile:24-25 chains five test layers with `&&`.
  - Makefile:5 lists every verify step.
  - The baseline is not green: 83 tests and 7 inherited failures at 75c1b25 (refute-process/notes.md:17).
  - GitHub keeps Actions logs at most 90 days in a public repository (refute-process/notes.md:18).
- **Choice:**
  - Every test layer writes JUnit XML into `evidence/suite/<commit>/`. The `test` recipe loops over the layers instead of chaining them.
  - Run it once per commit, in the main checkout, with `make -k -s verify` (add `-o testdb` when the disposable database is already running). Keep the XML in git.
  - The proof is `comm -23` of the sorted names of passing tests at the two commits. `scripts/progress.py names <dir>` uses the same XML reader. The result must be empty, or explain each name.
  - Inherited failures are listed by name, each with the pocket that will fix it.
- **Undo:** restore both scripts from git (wt-B2 a805ded, wt-S4 d4ed0ff).

### D-NEW-5 · Platform facts are raw command output
- **Status:** decided. P001-A.A version 4 carries it, after the review of version 3 that is running now. It supersedes D-164 and changes D-157's Undo (plan/02-decision-register.md:49).
- **Evidence (measured):**
  - scripts/p001/platform-facts.mjs at 673e2a0: 467 code lines, 176 decision points and 118 functions; its test has 826 code lines (section 5).
  - A 36-line shell sketch gives the same memory limit and CPU quota as `facts.md`, prints no cgroup identifier, and scans clean (cut-tooling/notes.txt:29-30).
  - `yarn --version` writes 3 files under `/tmp/v8-compile-cache-0`, against A's R6 "creates no file anywhere" (refute-tooling/notes.txt:32-33).
- **Choice:**
  - A shell script of about 40 lines prints the facts. Versions come from package.json and the lock files, never from running npm, yarn or pnpm. The raw output and the command are committed.
  - No JSON renderer, and no `FACTS_PROC` or `FACTS_HOSTS` seams.
  - About 60 test lines check that a planted secret variable and the `JAVA_TOOL_OPTIONS` banner are never printed, that no cgroup path appears, and that every section is present.
- **Undo:** restore platform-facts.mjs from a5677c0.

### D-NEW-6 · evidence/ holds outputs only
- **Status:** decided. The next version of each owning pocket carries it (P001-A.A, P001-A.B, P001-A.I, P001-A.PROG), and P001-A.W deletes the spike tree.
- **Evidence (measured, at 673e2a0):**
  - version-1 folders: 25 files and 2,057 lines.
  - Tool files in `evidence/`: 12 files and 1,243 lines, including the 343 lines of pre-simplify copies.
  - The spike tree: 18 files and 3,839 lines.
  - android-sdk.pre-simplify.sh is byte-identical to scripts/p001/android-sdk.sh at 0a19040 (refute-tooling/notes.txt:64).
  - CLAUDE.md:373 says "Keep helper scripts in `scripts/`".
  - `android-sdk.sh --check` has no caller except its tests and counts.sh (refute-tooling/notes.txt:43).
  - HANDOFF.md:18: rework branches are not pushed.
- **Choice:**
  - Delete version-N folders, pre-simplify copies and one-off tools once their outputs are committed. Each output names the commit and path of the tool that made it, and `git show <commit>:<path>` brings the tool back. Only a tool with a second real user moves to `scripts/`.
  - Drop `android-sdk.sh --check`. Keep the SDK manifest check that D-161 cites.
  - Push every rework branch, without squashing, before a report cites its commits.
- **Undo:** `git revert` the deleting commits.

### D-NEW-7 · A spec unit is one guide feature
- **Status:** decided. It supersedes D-155's naming of specs and reports (plan/02-decision-register.md:19-29). CLAUDE.md T13.
- **Evidence (measured):**
  - The 3,330 build rows are 111 features (2,886 step rows) plus 444 standalone pockets, which makes 555 units (cut-process/notes.md:43-46).
  - 1,482 feature rows have ids made of letters only, so the unit key has to come from the title's feature code (refute-process/notes.md:28).
  - The guide writes one restatement of 5-10 lines, one change plan, one converge and one evidence pack per feature (P020.md:72-84, :142-150).
  - The lean preset is still three files (refute-process/notes.md:10).
  - The slug forces a glob and a "found N specs" branch (scripts/progress.py:312-314).
- **Choice:**
  - The unit key is the phase plus the feature code, for example `P007-A02`, or else the pocket id.
  - `specs/<unit>/` holds spec.md, plan.md and tasks.md, lean.
  - The ledger keeps one row per pocket, so the percent is computed exactly as before.
  - The owner restatement is posted once per unit; CLAUDE.md:286 is kept.
- **Undo:** one spec folder per pocket.

### D-NEW-8 · An independent review per unit, with a carve-out
- **Status:** decided. CLAUDE.md T13, step 7.
- **Evidence (measured):**
  - Every P001 review so far failed, and each rework grew the code: platform-facts went 174 → 278 → 496 lines and its test 77 → 425 → 890; the progress.py test went 324 → 1,182 (refute-process/notes.md:31).
  - 1,298 lines of review findings are untracked (refute-process/notes.md:36).
- **Choice:**
  - When: once per unit at Converge; at least every 400 changed lines inside a unit; and for every pocket that touches money, sign-in, permissions, deletion, a shared contract or a migration.
  - Findings are typed:
    - breaks R<n>;
    - new requirement, accepted only with the rule that needs it, otherwise "not needed, D15";
    - cut.
  - The findings are committed in `evidence/<unit>/review.md`, and a rework reports its net change in lines.
  - In the 57 phases with a single feature, the B-phase review does not review the same diff a second time.
- **Undo:** a review per pocket.

### D-NEW-9 · One planted-defect runner
- **Status:** decided. P005-A.X carries it, pulled forward to now.
- **Evidence (measured):**
  - Four mutations.py copies: 158 harness lines with 41 decision points, and 374 data lines (cut-tooling/notes.txt:56-57).
  - A 31-line `mutate.mjs` sketch catches the defect and restores the file on a fixture (cut-tooling/notes.txt:35).
- **Choice:**
  - One runner, `scripts/mutate.mjs`, with a timeout on each run.
  - A defect counts as caught only when a run fails on an assertion (the judge from D-NEW-1).
  - The reviewer writes and runs the defect list at Converge, and commits it with the findings.
  - The data moves to JSON unchanged.
- **Undo:** the per-pocket copies are in git.

### D-NEW-10 · Gate trims, and one fixed base
- **Status:** decided; it amends D-163 (plan/02-decision-register.md:122-127).
- **Evidence (measured):**
  - Every `at_base` and `at_record` in `evidence/redlogs` is a 40-hex id or null, so the `id()` fallback at scripts/gate.mjs:20 is dead code (cut-tooling/notes.txt:48).
  - redlog.mjs refuses a second log per pocket, so 13 of 15 entries carry hand-made suffixes (refute-process/notes.md:23).
  - `judge()` rejects JUnit 5's AssertionFailedError (cut-process/notes.md:54).
  - gate.mjs judges each file by its earliest red log (scripts/gate.mjs:17-23), so a per-phase re-base adds about 200 config commits and can move the base past an unflagged violation.
- **Choice:**
  - Drop `id()`.
  - redlog numbers each pocket's entries itself.
  - `judge()` works per runner.
  - One fixed base, a627e97, for every phase.
  - gate.mjs and redlog.mjs stay separate.
- **Undo:** a new decision moves the base, as D-163's Undo says.

### D-NEW-11 · One scanner, pointed at this build's files
- **Status:** decided. P005-A.U carries it, pulled forward to now.
- **Evidence (measured):**
  - secret-scan.sh reads `/app` paths that do not exist and reports "preview host mentioned in: 3277 file(s)" and 1 hit, a PostgreSQL URL, so `make scans` already fails (refute-tooling/notes.txt:29).
  - A 37-line merged sketch catches 3 of 3 self-test plants and finds 13 hits to triage in the tracked tree (cut-tooling/notes.txt:32-34).
  - Makefile:33-40 checks only `memory/product/try`.
  - `node scripts/numbers-lint.mjs reports/P001-A.md` prints `"numbers_ok":false`.
  - planted.mjs's 8th row proves nothing and writes a file into the repository root (refute-tooling/notes.txt:60-63).
- **Choice:**
  - One scanner file. It reads git history and stdin, and matches:
    - values of generic secret variables, 8 characters or longer;
    - FCM server keys.
  - It skips names ending in `_FILE` or `_PATH`, and `GIT_CONFIG_KEY_*`.
  - Triage the 13 hits.
  - `make numbers` runs on `reports/*.md`, and `make scans` on `evidence/` and `reports/`.
  - Drop briefing-check, planted.mjs and its test, and update tools.test.mjs.
- **Undo:** restore from git.

### D-NEW-12 · "Lint is the law" gets a pocket: P001-A.LINT (new)
- **Status:** decided; P001-A.LINT is a new pocket.
- **Evidence (measured):**
  - Today there are no `.github/workflows`, no git hooks and no ESLint skip rules (refute-tooling/notes.txt:41), while CLAUDE.md:127 says lint runs at pre-commit and in CI.
  - The first build's engine is 2,070 raw lines and 4,422 after prettier (printWidth 100) (cut-product/working-notes.md:8-9), so a line target needs a formatter.
  - progress.py version 2 has 128 ruff ANN findings (cut-tooling/notes.txt:9).
  - lizard 1.26.1 (MIT) reads Kotlin, TypeScript, JavaScript and Python (refute-process/notes.md:38).
- **Choice:**
  - A pre-commit hook and a CI workflow run:
    - typescript-eslint `strict-type-checked` and `switch-exhaustiveness-check`, ESLint `complexity` and `max-depth`;
    - the skip, only and todo rules, each with a fix message;
    - the boundary rules and knip;
    - prettier with printWidth 100;
    - ruff (ANN, C901) and mypy `--strict` for Python.
  - detekt, compose-rules, Android Lint and ktlint join when Kotlin lands.
  - Thresholds are recorded in the register.
  - The size meter is chosen under D1; lizard is the candidate.
  - CLAUDE.md T5 and T6.
- **Undo:** remove the hook and the workflow.

### D-NEW-13 · Records: one report line per pocket, one session note, no BLOCKERS.md
- **Status:** decided. CLAUDE.md T3, T4, T16, T17, T20 and T21.
- **Evidence (measured):**
  - reports/P001-A.md is 13,896 bytes, and its longest line is 681 characters.
  - It says "(measured" 26 times and "[measured]" 0 times, and numbers-lint prints `"numbers_ok":false` for it.
  - HANDOFF.md and NOTES.md together are 54 lines, and NOTES.md:10 is stale.
  - OWNER-ACTIONS.md:7 already has a Needed by column, and BLOCKERS.md:7 (B-001) repeats OA-02 and OA-03.
  - No script reads simplify.txt (cut-process/notes.md:57).
- **Choice:**
  - Reports: one line of at most 160 characters per pocket, plus a unit summary of at most 5 lines. `make numbers` checks the labels.
  - The simplify numbers go in that line, so simplify.txt goes.
  - HANDOFF.md absorbs NOTES.md and stays at about 25 lines.
  - BLOCKERS.md becomes the ledger status `blocked` plus OWNER-ACTIONS.md's Needed by column.
  - Goldens live in the screen's feature test folder.
- **Undo:** restore the files from git.

### D-NEW-14 · The repo map and the deep-read maps
- **Status:** decided. P001-A.S4 and P001-A.B version 3 carry it; it amends D-156 (plan/02-decision-register.md:31-37).
- **Evidence (measured):**
  - The map test grew from 100 to 189 lines and reads the frozen commit dc64176.
  - D-MAP is cited, but no register records it (refute-process/notes.md:31-33).
  - plan/maps is 30 files, 6.2 MB and 18,054 lines, and git does not track it (`?? plan/maps/`).
- **Choice:**
  - Take the map test out of `test:harness` now.
  - Move the Lightness list (plan/repo-map.md:63-80) into one register entry.
  - Record D-MAP, or drop it together with the test.
  - Delete plan/repo-map.md after S4 merges.
  - For plan/maps: commit a feature-to-pages index of about 111 lines, move the checked conflict candidates into conflicts.md, and do not commit the summaries. D-156's own undo is to delete them.
- **Undo:** restore from git.

### D-NEW-15 · C-006: the first build's engine is reference only
- **Status:** decided; it closes C-006 (plan/conflicts.md:20, pending today).
- **Evidence (measured):**
  - The engine has 3,510 formatted production lines and 484 decision points (cut-product/working-notes.md:11, :17).
  - Structure alone reaches about 2,065-2,312 lines (1.5-1.7x) and about 288 branches (1.7x).
  - Of 101 test cases, about 12 retire and about 20 need adapting (refute-product/working-notes.md:13-19).
- **Choice:**
  - P002 to P007 are rebuilt test-first.
  - A first-build file comes back only through its pocket's red test, and is simplified on formatted code.
  - The rest of the 2-4x comes from each pocket's simplify pass.
- **Undo:** a new decision adopts the engine as it is.

### D-NEW-16 · Android: one app module and one baseline-profile module (amends D-162)
- **Status:** decided; P001-A.S and P006-A.1B carry it. CLAUDE.md T8.
- **Evidence (measured and documented):**
  - The spike has 4 modules, and `shared/` holds only coroutines (cut-product/working-notes.md:40-44).
  - KMP brings quirks (plan/02-decision-register.md:110, :113).
  - The owner asked for an Android app (CLAUDE.md:36); iOS comes later (CLAUDE.md:474).
  - Android's Baseline Profile template module holds both the generator and the benchmarks (developer.android.com, fetched 2026-12-08).
  - In the maps, KMP pulls in SQLDelight, Ktor and a twin reducer (plan/maps/books/C-B.md:24, G-S.md:910).
- **Choice:**
  - `:app` and one `com.android.test` module, `:baselineprofile`.
  - No KMP plugins.
  - One HTTP stack: OkHttp with the generated Kotlin client.
  - No Room or SQLDelight until a need is measured.
  - One package per book part, with the boundaries checked by Konsist or detekt (chosen under D1).
- **Undo:** re-add the KMP modules as D-162 had them.

### D-NEW-17 · One server process; the outbox only for remote calls
- **Status:** decided. It is carried by:
  - P002-A.L, retitled "periodic loop inside the API";
  - P004-A.H to P004-A.M, moved to the first pocket with a remote supplier call;
  - P004-A.N, P004-A.O and P007-A.P.
  - CLAUDE.md T8 and T14.
- **Evidence (measured):**
  - apps/worker/src/main.ts:19-24: `platform.jobs` with one `sleep` handler, plus heartbeats.
  - All three production topics only insert audit rows (apps/worker/src/a02.ts:15-18).
  - 577 formatted lines and 76 branches in the worker (section 5).
  - 13 worker and outbox config keys (packages/policy/src/config.ts).
  - The books' "one API and one worker" was written for three TypeScript apps (plan/maps/books/G-front-back.md:331).
- **Choice:**
  - The worker package, `platform.jobs` and the heartbeats go.
  - Audit rows are written inside the command's own transaction.
  - The outbox engine, its table and its policies arrive with the first remote call, and its 13 tests are ported first.
  - A webhook stores its evidence before projecting it:
    - insert the evidence, set a SAVEPOINT, and apply;
    - on failure, roll back to the savepoint and commit the evidence as 'accepted';
    - answer 200 once the evidence is stored.
  - One loop inside the API applies 'accepted' rows again, and sweeps expired idempotency keys through a SECURITY DEFINER function.
  - One login (`app_user`) and one connection pool, until the first remote call.
- **Undo:** restore `apps/worker` from git.

### D-NEW-18 · Sessions and idempotency
- **Status:** decided; P003-A.J, P004-A.B to P004-A.F and P007 (A02) carry it.
- **Evidence (measured on a scratch PostgreSQL 16 loaded with migrations 0001-0007):**
  - Routing revoke through runCommand ends in `UPDATE 0`, because the idempotency_owner policy hides the row (0003:100-102). The retry then gets 409 (refute-product/epoch-idem-scenario.out).
  - When `epoch_ok()` reads `accounts.session_generation`, it fails with "stack depth limit exceeded" (policy 0005:96; refute-product/epoch-single-counter.out).
  - session_generation is written only at 0005:243 and read by no code.
- **Choice:**
  - Keep `app.session_epochs` and `epoch_ok()`.
  - Drop `accounts.session_generation`: the column, its grant (0005:104) and its UPDATE (0005:243).
  - Inline `logout_everywhere` into `revoke_other_sessions`, its only caller (0005:239), and retire the epoch_admin role.
  - runCommand serves commands that have an actor. Sign-in replays by its consumed nonce.
  - Revoke finalizes its key before the epoch moves, with a test that a retry returns the first result.
- **Undo:** restore the column and the function from git.

### D-NEW-19 · Production code: no test code, about 8 config keys, a thin NestJS router, an IP limit on do-connecting-ip
- **Status:** decided. It is carried by P002-A.B, P002-A.K, P002-A.N, P004-A.Q (retitled) and each re-adopting pocket.
- **Evidence (measured and documented):**
  - Test code sits in production at apps/api/src/main.ts:19-23, app.module.ts:7, http.ts:61, commands.ts:56-65 and outbox.ts:60.
  - The config has 36 keys: 4 deploy, 21 tuning, 5 test and 6 issuer keys (packages/policy/src/config.ts:5-43).
  - There are 0 `@Injectable` classes.
  - The SQL already uses `now()` 15 times in migration 0005.
  - `trust proxy` is "loopback", and the client IP arrives in `do-connecting-ip` (refute-product/working-notes.md:41-42).
- **Choice:**
  - Tests build their own module. Production has no probe route, header or switch.
  - Config keeps the deploy and supplier keys (about 8). Tuning values become constants.
  - NestJS is a thin router with one folder per book part (7 folders).
  - Stored instants use database time. Tests set timestamps directly, and use `mock.timers` for in-process timers.
  - The IP bucket comes from `do-connecting-ip`, with a test that a value the client sends is replaced. The account bucket comes from the validated session.
- **Undo:** restore from git.

### D-NEW-20 · Contracts and packages
- **Status:** decided. It is carried by:
  - P002-A.C;
  - P002-A.F, retitled "committed contract and drift check";
  - P002-A.H, P002-A.I, P003-A.U and P005-A.P.
- **Evidence (measured):**
  - Importers: 0 for contracts, 2 API files for validators, and API tests plus one worker test for fixtures.
  - The pipeline is 585 formatted lines, while the 7 surviving operations are 347 lines of YAML (refute-product/contract-estimate.yaml).
  - The generator is response-only with `as T` (first-build-audit.md:267).
  - draft_probes (0005:80-86) and `_spine_probe` (db/test-migrations 9001-9003) are test stand-ins.
- **Choice:**
  - Fold policy, validators and fixtures into `apps/api`.
  - `packages/contracts/` is a plain folder with the contract file.
  - A D1 spike, with an acceptance test, picks one schema source: zod-first or YAML-first.
  - The Kotlin client is generated. The web gets its types from openapi-typescript and calls the API with openapi-fetch.
  - The drift check is `git diff --exit-code` after generation.
  - No runtime `/api/openapi.json`.
  - draft_probes and `_spine_probe` go; their tests move to real tables.
- **Undo:** restore the packages from git.

### D-NEW-21 · Sign-in with a Google ID token (planned; the owner first)
- **Status:** planned. It waits for Q1 and for the restatement that CLAUDE.md:286 requires. P007 (A02) carries it, and it answers P001-A.Q.
- **Evidence (measured):**
  - auth.ts is 459 formatted lines with 83 branches, and the issuer double is 213 lines with 57.
  - auth_transactions (0005:32), auth_tx_open (0005:139) and auth_tx_consume (0005:153).
  - 6 issuer config keys (config.ts:28-33).
  - Today the age verdict rides in a custom ID-token claim (auth.ts:31, :84-85).
  - The books decide age in A03, where "unknown is never adult" (plan/maps/books/C-A.md:41, :44-48).
- **Choice:**
  - Android Credential Manager returns a Google ID token.
  - The API verifies the token and consumes a one-time nonce from a slim table.
  - There is no issuer service.
  - Account creation waits for A03's age decision (the 18+ pilot, CLAUDE.md:15).
  - 6 config keys become 1.
- **Undo:** the OIDC path is in git.

### D-NEW-22 · Suppliers: one file per capability
- **Status:** decided. CLAUDE.md T10, T11, T12 and T15.
- **Evidence (measured):**
  - The maps name about 20 adapters (cut-product/working-notes.md:32-33).
  - Cloudflare is a backup, and the confirmation test compares it with Mux (CLAUDE.md:259-260).
  - Books E11 rejects hosted viewer analytics (plan/maps/books/C-E.md:207).
  - Exodus has no Mux signature.
  - The books name IVS and MediaMTX (C-D1.md:185, G-M.md:169), and Cashfree (C-C.md:345, :513).
- **Choice:**
  - One file each for video, live, payments, store billing, identity and storage. Each exports supplier-neutral `kind` unions.
  - Feature tables keep opaque references.
  - Lint lets features import only these files.
  - Video: Mux only. Cloudflare is measured by the confirmation test.
  - No Mux Data SDK: metrics 3 and 5 come from Media3's PlaybackStatsListener.
  - DRM: Widevine on Android.
  - Live: LiveKit only.
  - Payments: Razorpay plus Google Play Billing, with one entitlement path. No Cashfree.
- **Undo:** add a second implementation when a measurement asks for one.

### D-NEW-23 · Drafts: one encrypted file per draft
- **Status:** decided; P006-A.1K and P012 (B01) carry it.
- **Evidence (from the books):**
  - "private drafts in encrypted local storage with platform-protected keys" (plan/maps/books/G-S.md:548).
  - "disable durable drafts if encryption init or transaction recovery fails" (G-S.md:559).
  - "no merged document" (C-B.md:21).
- **Choice:**
  - A draft is saved with a whole-draft PUT that carries If-Match and an Idempotency-Key.
  - On the phone, each draft is one AES-GCM file, with a key made in AndroidKeyStore.
  - The key is deleted on sign-out.
  - Drafts stay in memory only when the key cannot be made.
- **Undo:** the books' journal design.

### D-NEW-24 · No extra self-run services or trackers
- **Status:** decided.
- **Evidence:**
  - The books' services and where they are named:
    - Keycloak (plan/maps/books/C-A.md:30);
    - Zammad (C-C.md:237);
    - Alertmanager (C-G1.md:47);
    - OpenTelemetry (C-G2.md:64);
    - ClickHouse (C-B.md:239-240);
    - tusd (C-B.md:61, against CLAUDE.md:262).
  - The media workers and the rest: cut-product/working-notes.md:34-36.
  - Exodus lists Crashlytics (27) and Firebase Analytics (49).
  - CLAUDE.md:178 (metric 13: Play vitals) and :182 (metric 17: zero trackers).
- **Choice:**
  - None of these services until a measured need is recorded.
  - No crash SDK. Metric 13 comes from Play vitals and Play Console crash reports. If crash-free sessions must be counted per session, count them first-party at session start.
  - FCM (firebase-messaging only) only after an Exodus scan of a test build finds 0 trackers.
  - Images and files: one object store with presigned direct uploads, as one more capability file (P001-A.N). Mux thumbnails for video.
  - Alerts: DigitalOcean's built-in alerts.
  - Support cases: rows behind the staff pages.
- **Undo:** a register entry with the measurement.

### D-NEW-25 · Web: only the pages a browser requires
- **Status:** decided; the first pocket with a browser page carries it.
- **Evidence (measured):**
  - The maps name 25 routes, about 10 of them phone features (cut-product/web-routes.txt; CLAUDE.md:474).
  - `clubs/[handle]` must open from a share link without signing in (plan/maps/books/C-F.md:46-47).
- **Choice:**
  - About 16 routes:
    - `share/[token]`, `series/[id]`, `videos/[id]`, `clubs/[handle]`, `verify/[token]`;
    - `help/progress`, `help/report`, `help/under-18`;
    - `rules`, `takedown`, `status`, `link`;
    - `staff/cases`, `staff/outcomes`, `staff/recovery`, `staff/release`.
  - A static site first. Next.js arrives with the first page that must render on the server.
  - The public landing pages use one server component over a `kind` union.
  - The pages call the API with openapi-fetch.
- **Undo:** add routes when a page needs one.

### D-NEW-26 · DigitalOcean: one API, one migration job, one database, one static site
- **Status:** decided, except the Deploy button, which waits for Q2. CLAUDE.md T9 waits for Q2 too.
- **Evidence (documented and measured):**
  - DigitalOcean's docs say the Deploy button "only supports public repositories and Dev Databases" and "can't connect to managed databases" (fetched 2026-12-08; refute-product/working-notes.md:38-40).
  - No planned component runs the migrations, and the role model (scripts/pg-bootstrap.sh:114-122) appears in no owner action.
  - The shim serves only the Emergent platform (apps/shim/server.py:1-2).
- **Choice:**
  - `.do/app.yaml` holds:
    - one API service;
    - a PRE_DEPLOY job that runs the migrations as `owner_migrator`;
    - the managed PostgreSQL database in Bangalore;
    - a static site.
  - No worker component and no shim; P002-A.R is retired.
  - Supplier keys are declared by name as `SECRET`.
  - Creating the database and the roles becomes ready-to-sign steps in OWNER-ACTIONS.md.
- **Undo:** add components when a need is measured.

### Conflict rows to add to plan/conflicts.md

Number them from C-007. Also set C-006 to decided, by D-NEW-15.

| ID | Sources | Winner and why | Decided by |
|---|---|---|---|
| C-NEW-1 | Books G p003 (one API plus one worker, with shared TypeScript packages for three TypeScript apps) vs D15 and D16 | The owner's rules: with D14 only one TypeScript app is left | D-NEW-17, D-NEW-20 |
| C-NEW-2 | Books A02 (Keycloak, PKCE, one issuer across clients, an age claim in the token) vs CLAUDE.md:246 and D15 | The best existing service, and age moves to A03 | D-NEW-21 (planned, Q1) |
| C-NEW-3 | Books B01 (an operation journal with twin reducers) vs D15 | One encrypted file per draft; the books' encryption protections are kept | D-NEW-23 |
| C-NEW-4 | Books E11 (no hosted viewer analytics) vs CLAUDE.md:253 (the Mux Data SDK) | The stricter privacy rule | D-NEW-22 |
| C-NEW-5 | The books' media workers, tusd and Sharp vs CLAUDE.md:246, :249 and :262 | CLAUDE.md, because the stack follows CLAUDE.md | D-NEW-24 |
| C-NEW-6 | The books' extra services, IVS and MediaMTX, and Cashfree vs D15 and CLAUDE.md:246 | D15: no measured need | D-NEW-22, D-NEW-24 |
| C-NEW-7 | Guide order (P002-A.L worker skeleton, P002-A.F runtime contract, P004-A.H to P004-A.M outbox before any remote call, P004-A.Q controllable clock) vs D15 | D15: these pockets are re-sequenced or retitled | D-NEW-17, D-NEW-19, D-NEW-20 |
| C-NEW-8 | The guide's per-feature artifacts vs CLAUDE.md's records | Map them: restatement.md is spec.md; an approval file is a register entry (D1); a founder-check script is the previews plus the owner's phone checklist; STATUS.md is PROGRESS.md and the ledger; the 1Y task list is tasks.md, appended only | D-NEW-7, D-NEW-13 |
| C-NEW-9 | Guide map: "feature/<pocket>/ is a Gradle module" (plan/maps/guide/phases-P041-P060.md:51) vs D15 | Packages in one module, with lint boundaries | D-NEW-16 |
| C-NEW-10 | Books web routes for phone features vs CLAUDE.md:474 | CLAUDE.md | D-NEW-25 |
| C-NEW-11 | CLAUDE.md sections 1.2, 3, 4, 5, 7, 9 and 10 vs owner rules 15 and 16 | The owner's rules | section 4 of this report (T1 to T22) |

## 3. Questions for the owner

These two are owner-only under CLAUDE.md section 8, or change what the owner was told his job is:

- **Q1 (sign-in).** CLAUDE.md:286 requires the sign-in restatement, and creating a Google sign-in client is owner-only under CLAUDE.md:382. The question: may Tribe's sign-in be only "Sign in with Google" on Android, so that people without a Google account cannot join and the 18+ check moves to the separate age step, and will you create the Google sign-in client in your Google account when that step arrives?
- **Q2 (hosting).** CLAUDE.md:239-240 describe the owner's job, and creating the managed database is owner-only under :382-383. The question: DigitalOcean's "Deploy" button can make only a test database, not the paid Bangalore database we planned, so may we replace the button with short ready-to-sign steps in OWNER-ACTIONS.md that create the database and the app from the repository's spec file?

For the owner's information only. None of these needs an answer, is owner-only, or changes his words:

- There is no Kotlin Multiplatform, so the iOS app will later need some code moved.
- The Mux Data SDK is dropped; the player measures itself.
- Cloudflare Stream stays only as a measured alternative.
- DigitalOcean has fewer parts, with no separate worker.
- The progress percent is still computed by the script, per pocket, unchanged.
- No proposal changes section 1.1 (CLAUDE.md:34-56).

## 4. CLAUDE.md text changes outside section 1.1

Old text is copied by script from `CLAUDE.md` at tribe 673e2a0 (unchanged since 502ef28: `git diff --stat 502ef28 HEAD -- CLAUDE.md` is empty). No change touches section 1.1 (CLAUDE.md:34-56). Line numbers are before any edit; apply from the bottom up.

### T1 · CLAUDE.md:3 · apply now

Why: nit: line 3 announces two ways that the file never lists.

Old (CLAUDE.md:3):
~~~text
Use this in one of two ways:
~~~
New: (deleted)

### T2 · CLAUDE.md:88-90 · apply now

Why: D-NEW-7 (feature owns files), D-NEW-16 (one :app module), D-NEW-4 (suite proof by name); owner rule 8 (CLAUDE.md:45) is kept.

Old (CLAUDE.md:88-90):
~~~text
- It owns its folders: `apps/api/src/<module>/`, `apps/android/.../feature/<pocket>/`, `apps/web/app/<route>/`, plus its own tests and migrations.
- It reads other pockets only through their public contract in `packages/contracts`. It never edits another pocket's files. If another pocket must change, open a new pocket for that change.
- Proof that nothing else was disturbed: the full test suite is green before you start (the baseline) and green after you finish, with both outputs in the report.
~~~
New:
~~~text
- A feature owns its files: in `apps/api/src/<part>/`, in `apps/android/app/src/main/kotlin/<package>/<part>/<feature>/` and in `apps/web/app/<route>/`, plus its own tests and migrations. Each pocket works only inside its feature's files.
- It reads other features only through their part's public API file or the contract in `packages/contracts/`; lint enforces this. It never edits another feature's files. If another feature must change, open a new pocket in that feature.
- Proof that nothing else was disturbed: every test that passes at the commit you start from still passes at your commit, compared by name in the full-suite JUnit XML of both commits (`evidence/suite/<commit>/`, written once per commit for every layer and kept in git). Inherited failures are listed by name, each with the pocket that will fix it. The report gives both commits and both summary lines.
~~~

### T3 · CLAUDE.md:101 · apply now

Why: D-NEW-13 (BLOCKERS.md retired; OWNER-ACTIONS.md already has a Needed by column).

Old (CLAUDE.md:101):
~~~text
- When a pocket is blocked, write the blocker in `BLOCKERS.md`: exactly what is needed from the owner, and why. Then move to the next pocket that does not depend on it.
~~~
New:
~~~text
- When a pocket is blocked, set its ledger status to `blocked`. If only the owner can unblock it, add the pocket to the Needed by column of its item in `OWNER-ACTIONS.md`, with exactly what is needed and why. Then move to the next pocket that does not depend on it.
~~~

### T4 · CLAUDE.md:113-114 · apply now

Why: D-NEW-13 (simplify as a report line, no pre-simplify copies), D-NEW-12 (one meter on formatted code).

Old (CLAUDE.md:113-114):
~~~text
- **Simplify pass** (pocket step 6): once the tests pass, cut branches and lines, aiming for 2 to 4 times fewer.
  - Record before and after numbers in the evidence report: lines of code, and cyclomatic complexity (detekt for Kotlin, ESLint `complexity` for TypeScript).
~~~
New:
~~~text
- **Simplify pass** (pocket step 5): once the tests pass and are committed, cut branches and lines in the next commit, aiming for 2 to 4 times fewer.
  - The pocket's report line gives lines of code and cyclomatic complexity (total, and the highest function) at both commits, measured on formatted code with one meter chosen under D1 (candidate: lizard). detekt and ESLint `complexity` stay as lint gates.
~~~

### T5 · CLAUDE.md:131 · apply now

Why: D-NEW-12 (formatter makes line counts comparable; typed Python tooling).

Old (CLAUDE.md:131):
~~~text
    - TypeScript: typescript-eslint `strict-type-checked` and `switch-exhaustiveness-check`; ESLint `complexity` and `max-depth`; knip for unused files, exports and dependencies.
~~~
New:
~~~text
    - TypeScript: typescript-eslint `strict-type-checked` and `switch-exhaustiveness-check`; ESLint `complexity` and `max-depth`; knip for unused files, exports and dependencies; prettier with printWidth 100, so line counts compare like with like.
    - Python (tooling only): ruff with the `ANN` and `C901` rules, and mypy `--strict`.
~~~

### T6 · CLAUDE.md:136 · apply now

Why: D-NEW-16 and D-NEW-19 (part boundaries by lint), D-NEW-12 (skip rules).

Old (CLAUDE.md:136):
~~~text
    - no import across pocket boundaries except through `packages/contracts` (Gradle module dependencies on Android);
~~~
New:
~~~text
    - no import across feature boundaries except through a part's public API file or `packages/contracts/` (Konsist or detekt on Android, ESLint on the server);
    - no skipped, focused or todo tests (`test.skip`, `it.only`, `describe.todo`, `{ skip: true }`, `{ todo }`);
~~~

### T7 · CLAUDE.md:141 · apply when the D-NEW entries are recorded

Why: this audit is that simplicity audit.

Old (CLAUDE.md:141):
~~~text
- **Question the big picture too.** The next B phase includes a simplicity audit of every large abstraction, in this file and in the code: the Kotlin Multiplatform `shared/` module, the supplier adapters, the separate worker, the outbox, the generated clients and the monorepo packages. Each one gets keep or cut, with the reason, in the decision register.
~~~
New:
~~~text
- **Question the big picture too.** The first simplicity audit (8 Dec 2026) is recorded in the decision register. Every B phase repeats it for each large abstraction added since, in this file and in the code: keep or cut, with the reason, in the decision register.
~~~

### T8 · CLAUDE.md:220-227 · apply now

Why: D-NEW-16, D-NEW-17, D-NEW-20, D-NEW-25.

Old (CLAUDE.md:220-227):
~~~text
- `apps/android`: a Kotlin Multiplatform project.
  - `shared/`: data, networking, storage and screen state, written in common Kotlin so it can run on iOS later.
  - `androidApp/`: the Jetpack Compose UI, Media3 video, and the `baselineprofile` and `macrobenchmark` modules.
  - The iOS app comes later, from the same `shared/` code with Compose Multiplatform. It is not part of phase one.
- `apps/web`: Next.js with TypeScript.
- `apps/api`: one NestJS API.
- `apps/worker`: one worker, in the same repo, sharing the API's code.
- `packages/contracts`: the OpenAPI contracts. A TypeScript client is generated for web and a Kotlin client for Android. Never hand-write a client.
~~~
New:
~~~text
- `apps/android`: one Android app in Kotlin, without Kotlin Multiplatform.
  - `app/`: the Jetpack Compose UI, screen state, networking (OkHttp with the generated Kotlin client), storage and Media3 video, in one package per book part, with the boundaries checked by lint.
  - `baselineprofile/`: one test module that generates the Baseline Profile and holds the Macrobenchmark tests.
  - The iOS app comes later. It is not part of phase one; what it shares with Android is decided then, with measurements.
- `apps/web`: only the pages a browser requires. A static site first; Next.js with TypeScript arrives with the first page that must render on the server.
- `apps/api`: one NestJS API, the only server process. Its periodic jobs run inside it.
- `packages/contracts`: the OpenAPI contract file, in a plain folder. A Kotlin client is generated for Android, and the web uses types generated by openapi-typescript with openapi-fetch. Never hand-write a client.
~~~

### T9 · CLAUDE.md:238-241 · apply only after the owner answers Q2 (it changes the owner's job)

Why: D-NEW-26; the Deploy button supports only Dev Databases.

Old (CLAUDE.md:238-241):
~~~text
- **Hosting (decided 8 Dec 2026):** DigitalOcean App Platform in the Bangalore region. The API, the worker and the database are all described in one file, `.do/app.yaml`, so the owner never configures a server by hand.
  - Add a "Deploy to DigitalOcean" button to the README.
  - The owner's whole job: sign up with Google, add a payment method, click the button, click Create.
  - The database connection string is wired into the API and the worker by the app spec. Nothing is copied by hand, and no key ever goes into the repository.
~~~
New:
~~~text
- **Hosting (decided 8 Dec 2026):** DigitalOcean App Platform in the Bangalore region. The API, its migration job and the database are all described in one file, `.do/app.yaml`, so the owner never configures a server by hand.
  - The owner's whole job: sign up with Google, add a payment method, and follow the ready-to-sign steps in `OWNER-ACTIONS.md`, which create the managed database and the app from `.do/app.yaml`.
  - A PRE_DEPLOY job runs the migrations as `owner_migrator`; the API runs as `app_user`.
  - The database connection strings are wired into the API and the migration job by the app spec. Nothing is copied by hand, and no key ever goes into the repository.
~~~

### T10 · CLAUDE.md:248 · apply now

Why: D-NEW-22; adds a line under the owner's supplier rule and changes none of its words.

Old (CLAUDE.md:248):
~~~text
  - Keep every supplier behind one adapter, so it can be swapped without touching features.
~~~
New:
~~~text
  - Keep every supplier behind one adapter, so it can be swapped without touching features.
  - One adapter is one file named by capability (video, live, payments, store billing, identity, storage). It exports supplier-neutral `kind` unions; feature tables keep only opaque references such as `video_ref`; lint lets features import only these files.
~~~

### T11 · CLAUDE.md:253-254, 264 · apply now

Why: D-NEW-22 (no Mux Data SDK; metrics 3 and 5 from Media3 player events, as CLAUDE.md:168 and :170 already say).

Old (CLAUDE.md:253-254):
~~~text
    - The Mux Data SDK for Media3 measures time to first frame and stalls on real phones, which are Benchmark Law metrics 3 and 5.
  - Sources: mux.com/blog/protect-your-video-content-with-drm-now-ga, mux.com/docs/guides/protect-videos-with-drm, mux.com/docs/guides/monitor-androidx-media3, mux.com/pricing, developers.cloudflare.com/stream.
~~~
New:
~~~text
  - Sources: mux.com/blog/protect-your-video-content-with-drm-now-ga, mux.com/docs/guides/protect-videos-with-drm, mux.com/pricing, developers.cloudflare.com/stream.
~~~

Old (CLAUDE.md:264):
~~~text
  - The Android player is Media3, which is open source.
~~~
New:
~~~text
  - The Android player is Media3, which is open source.
  - Time to first frame and stalls (Benchmark Law metrics 3 and 5) come from Media3's own `PlaybackStatsListener` on real phones, with no third-party player SDK.
~~~

### T12 · CLAUDE.md:259 · apply now

Why: D-NEW-22 (no second video implementation; the confirmation test at CLAUDE.md:260 stays).

Old (CLAUDE.md:259):
~~~text
  - Cloudflare Stream stays as the backup, behind the same video adapter.
~~~
New:
~~~text
  - Cloudflare Stream is the measured alternative, not a second implementation: the confirmation test below compares it with Mux, and a switch is a change to the one video file.
~~~

### T13 · CLAUDE.md:282-294 · apply now

Why: D-NEW-7, D-NEW-8, D-NEW-9, D-NEW-13; every old step is still there (restate, plan, tasks, failing tests, smallest code, simplify, converge, review, report).

Old (CLAUDE.md:282-294):
~~~text
This is the Spec Kit flow, in this order:

1. **Restate.**
   - Write `specs/<pocket>/spec.md`: what a person can do; numbered requirements of what the system must enforce; what is out of scope; how success is measured; your assumptions.
   - For pockets that touch money, sign-in, permissions or deletion, also post the restatement for the owner, and work on other pockets until the owner has seen it.
2. **Plan.** List the tables, the endpoints (one OpenAPI contract per operation), the screens and the exact files.
3. **Tasks.** Write the tasks, one line each: `- [ ] T001 [P] [US1] action with the exact file path`.
4. **Failing tests first.** Run them and show them failing.
5. **Smallest code that passes.** Run the tests and show them passing.
6. **Simplify pass (D15, D16)**, with the tests still green: cut branches and lines, aiming for 2 to 4 times fewer, and record the numbers before and after.
7. **Converge.** Compare the code with the spec and the plan. For anything missing, append a new task and repeat from step 4.
8. **Independent review.** A separate reviewer (a subagent, or a second model, that did not write the code) reads the diff against the spec and tries to break it. The reviewer also names any abstraction, branch or line that could go.
9. **Evidence report** (section 9).
~~~
New:
~~~text
This is the Spec Kit flow (lean preset), in this order. A spec unit is one guide feature, whose lettered steps are its pockets (one ledger row each), or one pocket where a phase has no features. The unit key is the phase plus the feature code from the pocket's title (for example `P007-A02`), or the pocket id.

1. **Restate** (once per unit).
   - Write `specs/<unit>/spec.md`: what a person can do, in the guide's 5 to 10 lines; numbered requirements of what the system must enforce; a Tests list with one backticked test name per line, under the pocket that adds it; what is out of scope; how success is measured; your assumptions.
   - For units that touch money, sign-in, permissions or deletion, also post the restatement for the owner, and work on other units until the owner has seen it.
2. **Plan** (once per unit). `specs/<unit>/plan.md`, about 10 lines: the tables, the endpoints (one OpenAPI operation per endpoint), the screens and the exact files. `specs/<unit>/tasks.md`: one line per task, `- [ ] T001 <pocket> action with the exact file path`.
3. **Failing tests first** (every pocket that changes code). Run them and record the failure with `scripts/redlog.mjs`.
4. **Smallest code that passes.** Run the tests, record them with `scripts/progress.py record`, and commit at green.
5. **Simplify pass (D15, D16)** in the next commit, with the tests still green: cut branches and lines, aiming for 2 to 4 times fewer, and give the numbers at both commits in the report line.
6. **Converge** (once per unit). Compare the code with the spec and the plan. For anything missing, add a requirement (and a ledger row if it is new work) and repeat from step 3.
7. **Independent review**: once per unit at Converge, at least every 400 changed lines inside a unit, and for each pocket that touches money, sign-in, permissions, deletion, a shared contract or a migration. A reviewer that did not write the code reads the commits against the spec, tries to break them, and plants defects with `scripts/mutate.mjs` (a defect counts as caught only when a test fails on an assertion). Every finding is typed: breaks R<n> (fix it test-first), new requirement (accepted only with the owner rule, decision or protection that needs it; otherwise recorded as not needed under D15), or cut (an abstraction, branch or line that could go). The typed findings and the defect list are committed in `evidence/<unit>/review.md`, and a rework reports its net change in lines.
8. **Evidence report** (section 9).
~~~

### T14 · CLAUDE.md:316 · apply now

Why: D-NEW-17 (local effects in the command's transaction; outbox only for remote calls).

Old (CLAUDE.md:316):
~~~text
- Work after a commit goes through the outbox. The worker re-reads the current rows before acting.
~~~
New:
~~~text
- Effects inside our own database are written in the command's own transaction. A call to a remote supplier after a commit goes through the outbox, which is built with the first such call; its loop runs inside the API and re-reads the current rows before acting.
~~~

### T15 · CLAUDE.md:332 · apply now

Why: D-NEW-22 (Cloudflare is not a live supplier).

Old (CLAUDE.md:332):
~~~text
  - Supplier keys (LiveKit, Mux or Cloudflare, Razorpay) are declared by name in `.do/app.yaml` as `type: SECRET`, with no value. The owner pastes the value once in the DigitalOcean app settings, which store it encrypted.
~~~
New:
~~~text
  - Supplier keys (LiveKit, Mux, Razorpay) are declared by name in `.do/app.yaml` as `type: SECRET`, with no value. The owner pastes the value once in the DigitalOcean app settings, which store it encrypted.
~~~

### T16 · CLAUDE.md:365 · apply now

Why: D-NEW-13 (HANDOFF.md absorbs NOTES.md).

Old (CLAUDE.md:365):
~~~text
  - Never re-read a file you already read in this session unless it changed. Keep short notes in `NOTES.md`.
~~~
New:
~~~text
  - Never re-read a file you already read in this session unless it changed. Keep short notes in the "How to work here" part of `HANDOFF.md`.
~~~

### T17 · CLAUDE.md:394-399 · apply now

Why: D-NEW-13 (one line per pocket, labels checked by make numbers).

Old (CLAUDE.md:394-399):
~~~text
**After every pocket** (under 15 lines):
- What changed: files, tables, endpoints and screens.
- How it was checked: the exact command and its result, including the full-suite baseline and the after run.
- Benchmark changes, if any.
- Every claim labelled measured, inferred or guessed. Anything guessed is not done.
- The next pocket.
~~~
New:
~~~text
**After every pocket** that changes code or runs a check: one line of at most 160 characters in its unit's section of `reports/<phase>.md`:
- what changed; the tests file and the red log; the full suite at both commits; simplify before and after; benchmark changes, if any.
- Each unit's section opens with a summary of at most 5 lines, which ends with the next pocket.
- Every claim is labelled [measured], [inferred] or [guessed], and `make numbers` checks `reports/*.md`. Anything guessed is not done.
- Numbers live in their evidence file, and the report links it.
~~~

### T18 · CLAUDE.md:408 · apply with P001-A.PROG version 4

Why: D-NEW-2 (phase and evidence are derived from id).

Old (CLAUDE.md:408):
~~~text
- **Ledger.** `plan/progress.csv` has one row per pocket: `id, phase, title, status, commit, evidence`.
~~~
New:
~~~text
- **Ledger.** `plan/progress.csv` has one row per pocket: `id, title, status, commit`. The phase is the id's prefix, and the evidence folder is `evidence/<id>/`.
~~~

### T19 · CLAUDE.md:428-431 · apply with P001-A.PROG version 4

Why: D-NEW-1 (JUnit XML), D-NEW-3 (kind computed), D-NEW-13 (goldens read from the commit).

Old (CLAUDE.md:428-431):
~~~text
2. **The evidence is saved, not described.**
   - `evidence/<pocket>/tests.txt` holds the real test command and its unedited output, showing a pass and exit code 0.
   - A pocket that changes a screen also has its screenshots in `previews/<pocket>/`.
3. **The tests match the spec.** Every test named in `specs/<pocket>/spec.md` exists in the test files (checked with grep), and none is skipped or disabled.
~~~
New:
~~~text
2. **The evidence is saved, not described.**
   - `evidence/<pocket>/tests/` holds the test runner's own JUnit XML, unedited, and `run.txt` with the exact command, its start time and exit code 0. A failure counts only as an assertion failure, judged per runner.
   - A pocket whose commit changes a screen also commits that screen's changed golden images, in the feature's test folder.
3. **The tests match the spec.** Every test named for the pocket in `specs/<unit>/spec.md` is a passed test case, by name, in the pocket's own XML and in the newest full-suite XML; none is skipped, disabled or missing.
   - Checks 2 and 3 apply to a pocket whose commit changes code or tests (anything under `apps/`, `packages/`, `db/` or `scripts/`). A run pocket (Converge, Evidence and close, Speed and lightness, and the four prove pockets) is proven by check 1 and the raw output of its step, committed and linked. Any other pocket is a document pocket, proven by check 1 on its committed document. `scripts/progress.py` computes the kind; it is never chosen.
~~~

### T20 · CLAUDE.md:447 · apply now

Why: D-NEW-13 (goldens per pocket in previews/<pocket>/ would make one pocket edit another's images, against D8).

Old (CLAUDE.md:447):
~~~text
  - Commit them under `previews/<pocket>/` and link them in the report.
~~~
New:
~~~text
  - Commit them as golden images in the screen's own test folder, owned by the feature that owns the screen, and link them in the report and in `PREVIEW.md`.
~~~

### T21 · CLAUDE.md:460 · apply now

Why: D-NEW-13 (one session note), D-NEW-6 (cited commits must be reachable).

Old (CLAUDE.md:460):
~~~text
**At the end of every session:** update `HANDOFF.md` with where things stand, the exact next pocket, the blockers and the owner actions waiting. The next session starts by checking the real repository against this note.
~~~
New:
~~~text
**At the end of every session:** update `HANDOFF.md` (about 25 lines at most) with where things stand, the exact next pocket, the blocked pockets, the owner actions waiting (by OA number) and the short notes on how to work here. Push every branch a report cites. The next session starts by checking the real repository against this note.
~~~

### T22 · CLAUDE.md:466, 476-485 · apply after P001-A.S4 merges (step 4 is still open until then)

Why: steps 4 to 8 are one-time and done; the owner's public-repository choice and the Hinglish reports are kept.

Old (CLAUDE.md:466):
~~~text
## 10. First session: start here
~~~
New:
~~~text
## 10. Every session: start here
~~~

Old (CLAUDE.md:476-485):
~~~text
**Steps:**
1. Make sure you are on branch `tribe` (`git checkout tribe`). All work happens on this branch.
2. Print the model name. If it is not Opus 5.5, say so in the first line.
3. Note whether the repository is public or private. The owner chose to keep it public for now; never commit secrets, keys or real user data to it.
4. Move the old Emergent folders (`backend/`, `frontend/`, `mobile/`, `test_reports/`) into `legacy/emergent-v1/` with `git mv`. Never build on or copy their code. Their lessons are in guide Part 4.
5. Read only this file, `docs/books/README.md`, `memory/product/TRIBE-BUILD-GUIDE/START-HERE.md` and the table of contents of `GUIDE.md`.
6. Create `plan/02-decision-register.md`, `plan/conflicts.md`, `BLOCKERS.md`, `OWNER-ACTIONS.md`, `HANDOFF.md` and `benchmarks/metrics.md`, if they do not exist.
7. Tell the owner, in simple Hinglish and in under 10 lines, what you found and what you will do next.
8. Start Phase P001-A, as the guide describes it: measure the platform facts again yourself.
9. Continue pocket by pocket. Never skip a B phase. Report to the owner in simple Hinglish; he is not an engineer.
~~~
New:
~~~text
**Steps:** work on branch `tribe`. Print the model name; if it is not Opus 5.5, say so in the first line. Treat the repository as public: never commit secrets, keys or real user data. Read `HANDOFF.md` and check it against the repository. The old Emergent folders are in `legacy/emergent-v1/`: never build on or copy their code; their lessons are in guide Part 4. Continue pocket by pocket, never skip a B phase, and report to the owner in simple Hinglish; he is not an engineer.
~~~

## 5. The five changes with the largest cut in lines and branches

**How each part was measured:**
- **Code lines:** `grep -v -E '^\s*$|^\s*(#|//)' <file> | wc -l`.
- **Decision points:**
  - Python: `python3 cut-tooling/pybranches.py <file>`.
  - JavaScript: `node cut-tooling/eslint/branches.mjs <file>`.
- **Server TypeScript:** prettier copies with printWidth 100, counted with `node cut-product/branches.cjs`.
- **Targets:** marked [inferred]; they come from the working sketches named in the rows.

None of the five removes a protection:
- checks 1 to 4 stay, and check 3 gets stronger;
- A's R6 and its no-secret tests stay;
- the suite proof by name is stricter than two summary lines;
- audit rows become atomic with their command;
- sign-in keeps a one-time nonce and the 18+ gate.

| Rank | Change | Before [measured] | After | Cut |
|---|---|---|---|---|
| 1 | progress.py version 4 (D-NEW-2) | version 3 at wt-PROG3 bdcf5d4: 849 code lines, 312 decision points, 92 functions; its test, 1,154 code lines | about 280 lines and about 110 decision points; test about 400 lines [inferred, from the 270-line, 106-point sketch plus the XML reader, flock, worktree and skip check] | about 1,320 lines (3.0x on the script); about 200 decision points (2.8x) |
| 2 | Platform facts as raw output (D-NEW-5) | tribe 673e2a0: scripts/p001/platform-facts.mjs 467 code lines, 176 decision points, 118 functions; its test, 826 code lines | about 40 lines and about 19 decision points; test about 60 [inferred, from the 36-line sketch] | about 1,190 lines (11.7x on the script); about 157 decision points (9.3x) |
| 3 | Retire verify-steps and compare-steps (D-NEW-4) | verify-steps.mjs 201 code lines / 49 decision points and its test 619 / 37 (wt-B2 a805ded); compare-steps.mjs 86 / 23 (wt-S4 d4ed0ff). That is 906 lines and 109 decision points. compare-steps' own tests are inside scripts/test/p001-legacy-move.test.mjs and are not counted | two shell lines, `make -k -s verify` and `comm -23` on passing names, plus about 8 lines in progress.py's existing XML reader [inferred] | about 896 lines; about 107 decision points |
| 4 | One server process (D-NEW-17) | apps/worker/src: main.ts 211 formatted lines / 33 branches, outbox.ts 283 / 31, ops.ts 46 / 12, a02.ts 37 / 0. That is 577 lines and 76 branches, plus migration 0001 (26 SQL lines), 13 config keys, 1 package and 1 DigitalOcean component | about 75 lines and about 10 branches now: the loop, health and drain inside the API. About 265 lines once the first remote call brings the outbox back (about 190) [inferred] | now about 500 lines and 66 branches (7.7x lines); long term 2.2x; the migration, 13 keys, 1 package and 1 component → 0 |
| 5 | Sign-in with a Google ID token (D-NEW-21, planned after Q1) | apps/api/src/auth.ts 459 formatted lines / 83 branches, plus apps/issuer/src/main.ts 213 / 57. That is 672 lines and 140 branches, plus auth_transactions, 2 SQL functions and 6 config keys | about 220 lines and about 32 branches; one slim nonce table and 1 config key [inferred] | about 450 lines (3.1x); about 108 branches (4.4x) |

**Not ranked, for scale:**
- **The first build's engine,** from structure alone: 3,510 → about 2,065-2,312 formatted lines (1.5-1.7x), and 484 → about 288 branches (1.7x) (D-NEW-15).
- **The P001 tooling as a whole** (the cutter's count): 1,843 code lines and 555 decision points → about 515 lines (3.6x) and about 238 decision points (2.3x), with 374 data lines moved to JSON (cut-tooling/notes.txt:59-60).
- **Spec units:** 3,330 → 555 for specs, reviews and defect lists, which is 6.0x (D-NEW-7). This is process, not code.
- **Copies in `evidence/` at 673e2a0:** 2,057 version-1 lines plus 1,243 tool lines, 3,300 lines in all, plus the 3,839-line spike tree that P001-A.W deletes (D-NEW-6). These are copies, not code.
