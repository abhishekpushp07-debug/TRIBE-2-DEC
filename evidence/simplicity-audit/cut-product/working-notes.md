plan/maps citations in this file refer to the tree at bab9f46; D-178 removed the maps later.
# cut-product working notes (read-only audit, repo /home/user/tribe-2-dec @ 502ef28, branch tribe)

Scope: CLAUDE.md sections 0-5 and 8 (planned product architecture) + the first build's engine (apps/, packages/, db/), C-006.
Nothing in the repository or the worktrees was edited. Tools installed only under ./tools (prettier 3, typescript 5).

## Measurements (commands re-runnable)

1. Formatted vs raw lines of the first build's engine (TS + MJS; apps/api/src, apps/worker/src, apps/issuer/src, packages/*/src,
   packages/contracts/scripts, db/*.mjs). Copies under ./copy, formatted with prettier printWidth 100:
   raw 2,070 lines -> formatted 4,422 lines (2.1x denser than standard formatting).
   Production files only (no test/, .test., testing/, fixtures): 3,510 formatted lines; + apps/shim/server.py 230 (Python).
   Per file (formatted): auth.ts 459, openapi.ts 294, outbox.ts 283, probe.module.ts 226 (test), issuer main 213, worker main 211,
   lint.mjs 217, migrate.mjs 199, commands.ts 185, rehearse.mjs 179, testdb.mjs 144, db.ts 126, http.ts 118, client.gen.ts 115,
   faults.ts 106 (test infra), config.ts 76, lib.mjs 70, main.ts 63 ...
   => a LOC target (D16 2-4x) is only meaningful on formatter-normalised code; line packing alone "wins" 2x.
2. Decision points (if, ?:, case, catch, loops, &&, ||, ??) via TypeScript AST, ./branches.cjs:
   total 517 (production 484 + 33 in testing/). auth.ts 83, issuer 57, db/lint 53, migrate 35, worker main 33, outbox 31,
   probe.module 30, http 24, commands 23, contracts scripts 28, db.ts 17, testdb 15, ops 12, rehearse 12, log 9, config 8.
3. Importers of the monorepo packages (git grep "@tribe/<pkg>"):
   policy: apps/api/src (6 files) + apps/worker/src (3) + tests -> 2 apps today, 1 if the worker merges into the API.
   validators: apps/api/src/auth.ts:9 and apps/api/src/testing/probe.module.ts:9 only (its 2nd user, the Expo app,
     is retired: packages/validators/src/index.ts:1 "one validator source for the API and the Expo app").
   fixtures: apps/api/test/api.test.ts:4 (+ faults tests via require) and mobile/src/app-state.tsx (moves to legacy).
   contracts: ZERO importers (the generated TS client packages/contracts/src/client.gen.ts is unused).
4. NestJS runtime closure from package-lock.json: @nestjs/common+core+platform-express+rxjs+reflect-metadata = 90 of 239
   packages in the lockfile (pg = 13, zod = 1). NestJS decorators used only on 4 controllers + the test probe; 0 @Injectable.
5. Web routes the books name (grep apps/web/app/... in plan/maps): 25 unique routes (./web-routes.txt):
   phone features (CLAUDE.md:474 sends them to the Kotlin app): create, studio/{club-insight,review,seasons/[id],
   series/[id]/insight,series/new}, classes/[id]/{learn,check}, broadcasts/[id], clubs/[handle]  (~10)
   browser-required: share/[token], series/[id], videos/[id], verify/[token], help/{progress,report,under-18}, rules,
   takedown, status, link, staff/{cases,outcomes,recovery,release}  (~15)
6. Adapter names in the books' maps (grep "<word> adapter"): payment 16, live 16, video 13, provider 13, room 8, export 6,
   check 5, cashfree 5, broadcast 5, sharing 4, opa 4, billing 4, payout 3, oidc 3, mux 3, media 3, livekit 3, identity 3 ...
7. Extra services floated by books/guide (maps): Keycloak (C-A.md:30,38,247 self-operated), OPA/OpenFGA, TigerBeetle,
   Temporal (evaluation only), OpenSearch (deferred), Amazon IVS / MediaMTX (C-D1.md:185, G-M.md:169), FFmpeg worker
   (261 mentions), Whisper (38), ClamAV (28), OTIO (434), Cashfree (C-C.md:345,513).

## Facts with file:line

- KMP: CLAUDE.md:220-223 (shared/ "so it can run on iOS later"; iOS "not part of phase one"); owner CLAUDE.md:36 "build an
  Android app"; :474 "Android first ... iOS comes later". Spike: wt-I2 evidence/P001-A.I/spike-project/settings.gradle.kts
  include(":shared", ":androidApp", ":baselineprofile", ":macrobenchmark"); shared/build.gradle.kts has only coroutines.
  KMP quirks: plan/02-decision-register.md:97-98; host tests for shared/ deferred as a problem (wt-I2 specs/.../spec.md:30).
  Maps: KMP pulls SQLDelight/Ktor choices and a Kotlin reducer twin (books/C-B.md:24, G-V.md:216, G-S.md:910).
- Worker: CLAUDE.md:226, :238, :241, :316; books G p003 "One deployable API and one worker" (books/G-front-back.md:331).
  Worker main: platform.jobs loop with one handler `sleep` (apps/worker/src/main.ts:19-21), heartbeats (:22-24),
  outbox loop beside it (:66-90); probe handlers by computed import (:70-73).
- Outbox topics in production code: account.created, session.revoked, recovery.opened (apps/worker/src/a02.ts:15-18):
  each `apply` only inserts an audit_log row, none has `remote` -> local effects pushed through an async hop.
  inbox.apply (apps/api/src/commands.ts:78) also local. Test hooks in the engine: crash point outbox.ts:60,
  `beforeCommit` barrier hook outbox.ts:38, runBackfill hard-codes _spine_probe (outbox.ts:110-123).
- Two queues: db/migrations/0001_platform_jobs.sql (23 + 3 lines) vs app.outbox_events (0003:106).
- Two epoch sources: app.session_epochs (0003:15) + epoch_ok (0003:28) + logout_everywhere (0003:64) vs
  accounts.session_generation (0005:12, :243). Audit defect 7 (first-build-audit.md:341).
- Sign-in: auth.ts 173 raw / 459 formatted / 83 branches; auth_transactions (0005:32), auth_tx_open (0005:139),
  auth_tx_consume (0005:153); issuer double apps/issuer (96 raw, 213 formatted, 57 branches); 6 issuer config keys
  (packages/policy/src/config.ts:28-36). Books: Keycloak realm, PKCE, "Keep one issuer across clients" (books/C-A.md:30).
- Contract: code-first OPERATIONS with hand-written JSON schemas (apps/api/src/openapi.ts:1-12) duplicating zod
  (packages/validators/src/auth.ts); generator lib.mjs:22-38 response-only with `as T` (first-build-audit.md:267).
- Config registry: 36 keys (packages/policy/src/config.ts:5-43): ~20 tuning knobs, 6 test knobs.
- Test code in production paths: main.ts:27-31, app.module.ts:7 (DynamicModule only for the probe), http.ts:61
  (x-probe-actor fallback), commands.ts:56-65 (test-double signer), outbox.ts:60.
- Mux Data SDK: CLAUDE.md:253; books E11 rejects hosted analytics "It would copy viewer data outside our database"
  (books/C-E.md:207); metric 17 "zero third-party trackers" (CLAUDE.md:182).
- Web: CLAUDE.md:224, :474; apps/web is a 2-line README today.

## Projection for the first-build engine (C-006), structural cuts only (before any per-pocket simplify pass)

Before: 3,510 formatted production lines (+230 Python shim) and 484 branches.
Removed or replaced: shim 230; issuer 213/57; openapi.ts 294/1; contracts scripts+client 224/32; latest.ts 52/5;
auth.ts 459->~180 (83->~30); worker main 211->~40 (33->~6); a02 37->0; outbox 283->~190 (31->~24);
config 76->~25 (8->2); ops 46->~35; app.module/main/http small trims; rehearse 179->~120 (portable rewrite).
After: ~1,965 formatted lines, ~288 branches = about 1.9x lines and 1.7x branches from structure alone.
The rest of the 2-4x must come from each re-adopted file's own simplify pass, measured on formatted code.

## Commands used (all read-only on the repository)

- Formatted LOC: copy engine TS/MJS into ./copy, `prettier --write "**/*.{ts,mjs}"` with {"printWidth":100}, then `wc -l`.
- Branches: `node ./branches.cjs ./tools/node_modules/typescript <files>` (decision points via the TypeScript AST).
- Importers: `git grep -n "@tribe/" -- apps db scripts mobile packages`.
- NestJS closure: python over package-lock.json "packages" -> dependency closure of @nestjs/common, core, platform-express,
  rxjs, reflect-metadata = 90 of 239 entries (pg 13, zod 1).
- Web routes: grep -o -h -E 'apps/web/app/[^ `"),;]*' plan/maps/books/*.md plan/maps/guide/*.md | sort -u -> ./web-routes.txt
- Config files: git ls-files 'apps/*/package.json' 'apps/*/tsconfig*.json' 'packages/*/package.json' 'packages/*/tsconfig*.json'
  -> 15 files, 8 of them belong to the 4 packages.

## Corrections and extra facts

- Config registry: 36 keys = 4 deploy (DATABASE_URL, PORT, HOST, CORS_ALLOWLIST) + 21 tuning (rate limit 3, idempotency TTL,
  outbox 8, session/auth TTL 3, shutdown grace, worker 5) + 5 test knobs (PROBE_WEBHOOK_SECRET, PROBE_MERCHANT,
  PROBE_PROVIDER_URL, WORKER_CRASH_AFTER_REMOTE, API_ENABLE_TEST_PROBE) + 6 issuer keys (config.ts:28-33).
- session_epochs cut also drops the epoch_admin grants (0003:58-63) and logout_everywhere (0003:64-75).
- Guide map reads `feature/<pocket>/` as "(Compose, Gradle module)" (plan/maps/guide/phases-P041-P060.md:51); the guide's
  pockets are "sequential test steps inside one feature module ... Decision needed on how to map"
  (plan/maps/guide/phases-P021-P040.md:1204).
- Books G p003 is the source of both apps/worker and the shared TS packages: "Share contracts, typed validators,
  authorization decisions and test fixtures through packages" for Next.js + React Native + NestJS (G-front-back.md:331).
  With the phone client in Kotlin (D14), the packages lose their second and third TypeScript users.
- Books A02: Keycloak "if the team can cover patches, rotation and emergency recovery"; managed OIDC as fallback;
  "Keep one issuer across clients" (plan/maps/books/C-A.md:30).
- Tests of the first build (reusable as red suites): apps/api/test 726 + apps/worker/test 363 + db/test 331 + package
  tests 147 = 1,567 raw lines.
