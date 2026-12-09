plan/maps citations in this file refer to the tree at bab9f46; D-178 removed the maps later.
# refute-product working notes (skeptic for group cut-product; read-only on the repo @ 502ef28 and the worktrees)

Nothing in /home/user/tribe-2-dec or any worktree was changed. Scratch PostgreSQL 16 cluster under ./pg (port 55871,
unix socket only, started inside `unshare --user --map-user=1000`), loaded with db/migrations/0001-0007 as owner_migrator.

## Measurements re-run
- Formatted LOC (cutter's prettier copies): 47 files raw 2,070 -> formatted 4,422 (confirmed). Production subset (35 files):
  raw 1,693 -> formatted 3,510 (confirmed). Branch counter (cutter's branches.cjs, TypeScript AST): production 484 (confirmed).
- Contract that must survive the "contract pipeline" cut: packages/contracts/openapi.json minus draft-probes, auth/start and
  openapi.json ops = 7 ops; as OpenAPI 3.1 YAML with problem responses as $ref = 347 lines (./contract-estimate.yaml).
  openapi.ts 294 + contracts 224 + zod 67 = 585 formatted lines. Honest cut: 585 -> ~150 (zod-first source + generator
  config) = ~3.9x, or 585 -> ~377 (YAML source) = ~1.6x. Not "about 30 lines, 15x".
- C-006 ratio corrected: before 3,510 TS/MJS (shim is Python, excluded); after ~1,965 + contract (~100 zod .. 347 YAML)
  = ~2,065 .. 2,312 -> 1.5x .. 1.7x lines from structure (cutter: 1.9x). Branches 484 -> ~288 (1.7x) unchanged.
- Old tests: 101 test cases (api 15, auth 11, commands 11, faults 3, isolation 10, a02 3, outbox 13, worker 7,
  accounts 9, spine 19). Target designs the cutter itself retires: ~12 (auth I state/return route, K auth/start retry,
  issuer down; commands D-144 logout-everywhere probe; a02 P x2; worker L heartbeats + 2 platform.jobs SIGTERM;
  accounts F sign-in attempt, O issuer verdicts, G draft probes). ~20 more need adapting (spawned worker env,
  x-probe-actor, signProbe, config scopes).
- Importers (git grep @tribe/): contracts 0; validators apps/api/src/auth.ts:9 + testing/probe.module.ts:9; fixtures
  apps/api/test/api.test.ts:4, faults.test.ts:10 AND apps/worker/test/outbox.test.ts:170 (cutter said API tests only).
- NestJS closure re-count incl. peers: 97 of 239 lockfile packages (cutter 90; same order).

## Proofs on the scratch DB
1. ./epoch-idem-scenario.sql -> ./epoch-idem-scenario.out: routing revoke_other_sessions through the runCommand key path
   (cutter's "keep" item). epoch_ok_before t; revoke moves generation 1->2; epoch_ok_after_revoke f; the final
   `update app.idempotency_keys set status='done'` -> UPDATE 0 (row hidden by idempotency_owner policy, 0003:100-102);
   the retry with the rebound epoch 2 sees status 'pending' -> commands.ts:49-51 {pending} -> 409 IDEMPOTENCY_CONFLICT.
2. ./epoch-single-counter.out: epoch_ok() rewritten to read accounts.session_generation (cutter's surviving counter) ->
   `select count(*) from app.accounts` as app_user: ERROR stack depth limit exceeded (accounts_self policy 0005:96 calls
   epoch_ok(), which reads accounts). Original function restored afterwards.
3. accounts.session_generation: written only at 0005:243, granted at 0005:104, read by no code (git grep). The live
   counter is app.session_epochs: session_actor joins it (0005:222), every app_user policy checks it via epoch_ok().

## Web / docs facts (fetched 2026-12-08)
- developer.android.com/topic/performance/baselineprofiles/create-baselineprofile: the template module "contains tests to
  both generate and benchmark the Baseline Profile" (StartupBenchmarks.kt in the same module).
- docs.digitalocean.com .../add-deploy-do-button: "The Deploy to DigitalOcean button only supports public repositories and
  Dev Databases." "App Platform creates a Dev Databases during deploy, but it can't connect to managed databases." File:
  .do/deploy.template.yaml.
- docs.digitalocean.com support page: App Platform puts the client IP in `do-connecting-ip`; X-Forwarded-For carries the
  ingress IP. apps/api/src/main.ts sets `trust proxy` = "loopback" -> on App Platform req.ip is the ingress address.
- Exodus tracker list (reports.exodus-privacy.eu.org/api/trackers, 432 trackers, ./exodus-trackers-excerpt.json): no Mux, litix,
  Razorpay, LiveKit or Google sign-in signature; it does list Google CrashLytics (27) and Google Firebase Analytics (49,
  signature includes com.google.android.gms.measurement.).
- npm: openapi-fetch 0.17.0 (MIT, 1 dependency, modified 2026-06-15); openapi-typescript 7.13.0 (MIT).

## Book facts used
- Sign-in: R2 "State, nonce and PKCE S256 are bound to one attempt and consumed once" (plan/maps/books/C-A.md:31);
  A02 out of scope "A03 (age checks)" (C-A.md:41); A03 age_decisions + AgeEvidenceAdapter, "unknown is never adult"
  (C-A.md:44-48). First build reads the verdict from a custom ID-token claim (apps/api/src/auth.ts:31, :84-85).
- Inbox: books p003 "store provider evidence before projecting a result" (plan/maps/books/G-front-back.md:331);
  "get access repaired at once when payment is verified and the grant is missing" (C-C.md:237).
- Drafts: "private drafts in encrypted local storage with platform-protected keys" (G-S.md:548); test "disable durable
  drafts if encryption init or transaction recovery fails" (G-S.md:559); "no merged document" (C-B.md:21 test 7).
- Club page: "can open a club page from a share link without signing in" (C-F.md:46), "the club page in web and mobile"
  (C-F.md:47).
- Extra services the cutter's list omits: Zammad (C-C.md:237), Prometheus Alertmanager (C-G1.md:47), OpenTelemetry
  (C-G2.md:64), ClickHouse (C-B.md:239-240), tusd (C-B.md:61, :63).

## Verdict summary (30 items)
stands (15): worker, platform.jobs, config registry, test probes, shim, NestJS layout, Gradle-per-pocket, Cloudflare backup,
  media workers, Media3 keep, LiveKit, payments keep, extra services, DB protections keep, DB tooling keep.
stands-with-changes (15): C-006 engine (ratio 1.5-1.7x; ~12/101 tests retired; D-145 files rewritten), KMP (merge
  baselineprofile+macrobenchmark -> 2 modules), packages (keep packages/contracts as a plain folder), contract pipeline
  (15x claim deletes the contract; openapi-fetch for web), sign-in (slim nonce table survives; no age claim in Google
  tokens -> A03), outbox (with the cutter's own cuts no topic remains -> defer engine + table to the first remote topic),
  inbox (evidence must commit before projection), epochs (wrong survivor; proven recursion), idempotency keep (proven
  UPDATE 0 -> 409 on revoke; sign-in has no actor), drafts (keep Keystore encryption), web (clubs/[handle] is
  browser-required; no hand-typed fetch), adapters (name by capability; opaque refs), Mux Data (Exodus has no Mux
  signature; cut rests on E11 + D15), DO components (Deploy button = dev DB only), rate limiter (do-connecting-ip).
refuted: none outright.
Line refs corrected: test probe import is apps/api/src/main.ts:19-23 (cutter: 27-31); forged-epoch assertion is
  db/test/accounts.test.mjs:129.
Scratch PostgreSQL stopped after the runs (pg_ctl stop).
