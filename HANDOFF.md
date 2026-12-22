# HANDOFF (read this first; check it against the repository, CLAUDE.md section 9)

## Where things stand (13 Dec 2026)
- Work resumed on the owner's word of 10 Dec (GODS-PLAN.md Annex A10). `GODS-PLAN.md` version 2 is the one rulebook (D-204, D-205): Opus 5.5 builds 28% to 32% of the code, Sonnet 5.5 the rest after its trial; every reviewer is Opus 5.5. `docs/GODS-PLAN.pdf` is the owner's copy.
- `CLAUDE.md` is the 116-line always-on core; the old text is `docs/CLAUDE-DETAIL.md`, same line numbers, so old citations resolve (D-206). Classes, live rooms and course sales are built as one separable block (D-207).
- Progress 0.72% (27 of 3,738 pockets): P001-A.PROG, P001-A.D, P001-A.I, P001-A.A, P001-A.B, P001-A.C, P001-A.E, P001-A.F, P001-A.N, P001-A.O, P001-A.P, P001-A.Q, P001-A.R, P001-A.S, P001-A.V, P001-A.W, P001-A.X, P001-A.RIV and P001-A.COST are done, and P001-A.G, H, J, K, L, M, T and U are retired and counted done with no work (D-195). Next ids D-232, C-128. N chose the object store: two DigitalOcean Spaces buckets in BLR1 (D-225); the documented-read trial failed, so those reads stay with Opus (D-224). P chose the payment routes: Play Billing in the app for digital purchases, Razorpay for physical goods and unrecorded live 1:1 calls (D-227); the payments double is designed for P021-A.B to build, and OA-05 lists the owner's payment accounts. R read DigitalOcean's managed PostgreSQL facts: 18 is offered in BLR1 (D-201 stands), the preview's database costs $15.15 a month (Standard, 1 GiB) and one with a standby about $271.50 (Advanced, whose offer in BLR1 is not documented), both now in OA-05; five repository mismatches go to named pockets (P002-A.Q writes OA-08's steps), and no fact forced a register entry. F measured the API on NestJS here: its cold start is 0.41 s median, RSS 127 MiB after 1000 requests, build peak 458 MiB (warm disk cache; the run at the fixed tool c2b16e1); NestJS 11 and TypeScript 5.9 support not documented; Express 5.2.1's reason line is with P001-A.X. Q measured PIN hashing here, not on the instance, in two runs: Argon2id 48.88 and 34.71 ms per hash (not settled against D-196's band; about 26 to 29 ms of compute), 69.5 and 76.2 checks a second with at most 2 in flight, and a pool wait of 3.11 and 1.39 ms with the cap, so the cap of 2 and D-196's parameters stand with no register entry; P007-A.PIN re-runs at the instance size once V and P002-A.Q choose it. O ran LiveKit 1.14.0's dev server here, built from the Go module proxy: a subscribe-only token subscribes, its publish is refused and its data is not delivered, another room's token cannot reach room A, and an expired token still joins for 59 s (leeway 60.0 s in 10 runs) while a joined viewer holds refreshed tokens of at least 10 minutes, so D-228 caps our tokens at 10 minutes and cuts access by removal with a revocation time, never by expiry; LiveKit Cloud's leeway and revocation will be tested by the first live-rooms pocket on the owner's sandbox. V decided the wiring (D-229): here, `make testdb`, migrations as `owner_migrator`, then the API on loopback 8002; on App Platform, `/api` with its prefix kept, migrations as the PRE_DEPLOY job and never at start, `/api/health` as a readiness check only, verify-full TLS on a private connection from `DATABASE_PRIVATE_URL`'s parts, the API at $5.00 a month (OA-05); P002-A.Q writes `.do/app.yaml` from it and makes the trust-proxy hop count configurable, P002-A.Y sets the count and checks it all live, then, at L2, deletes `.emergent`, the supervisor programs, and the shim and its two scripts. RIV wrote OnlyFans and Classplus into the three benchmark files (D-198): OnlyFans has no app on Google Play, so it is measured on mobile web on 7 of rows 1 to 19 and compared from its terms, privacy policy and fan-creator contract on rows 20 to 26 (its help centre refuses automated reads); Classplus reaches learners through each educator's own app, measured on 16 rows and compared on rows 8, 24 and 27 to 30; of 28 reads, 25 are answered and 3 not documented, each documents cell with its line in `evidence/P001-A.RIV/sources.txt`; OnlyFans' tips sit in `benchmarks/gaps.md` with Tribe's own target; no register entry. S built a debug-signed release App Bundle here with R8 really running (an unused class listed as removed and in no dex, `MainActivity` kept): cold 159.7 s, warm 33.3 to 44.6 s on a quiet machine, peak at most 62.6% of C's headroom (41.6% of a cgroup limit within 92 KiB of C's), so no register entry; P006-A.1B takes I's release block as it is and the metadata alignment (Kotlin Gradle plugin 2.5.0, `profileinstaller` 1.4.1). X checked every finding of C to W (`specs/P001-A.X/spec.md`, 109 rows, each with one home): C-008 holds; the storage owner of D-225 is the new P002-A.STORE (after P002-A.P, before P002-A.Q); and the ledger gains P007-A.OTP (after P007-A.P) and P007-A.PIN, both before P007-A.Y, and P100-A.SMS before P100-A.J, as D-196 carries them, so 3,738 pockets (appended by `progress.py add`; this line keeps their order); no register entry. The app is dark only (D-218); the owner's 11 UI videos are in `GALAXY-GLASS.md` §12. P001-A.GP (the tools, with follow-ups F1 to F7) and P001-A.SUITE version 3 (defect lists suite 80, lint 80, rest 5) are merged. D-208 (four tags), D-210 (tool scripts stay with Opus), D-211 (a proof tool's fix check blocks only for findings normal work can cause), D-213 (adaptive reviews, smart expense) and D-214 (the band is judged on the finished build) govern the work. Unmerged P001 work is kept in `evidence/paused-2026-12-10/` (its README says how to rebuild it).
- Open follow-ups (minor, each one later pocket): P001-A.PROG T077 to T079; P001-A.SUITE's list in its card; P001-A.GP's G1 to G7 in its card; P001-A.SUITE has no ledger row yet: add it once its spec's `## Tests` names every test exactly; `scripts/secret-scan.sh` reads any argument as a path, so the `--staged` form scanned nothing (the tree and the history since 1 Dec were re-scanned at d5f0d26 and hold no real secret, only test strings): it must refuse an unknown flag (a `scripts/` change, L2); P002-A.Q refuses the `x-probe-actor` header unless the test mode is on, with a test (V3-12, `specs/P001-A.V/spec.md`); `evidence/P001-A.A/mutations.py` and `evidence/P001-A.I/mutations.py` are deleted from an exact list (D-170; D-173's `scripts/mutate.mjs` replaced them), and `evidence/P001-A.PROG/mutations.py` after PROG's T079 (P001-A.X); P007's A02 unit deletes the issuer double `apps/issuer/` and `scripts/test/p007-issuer.test.mjs` and every reference to them (`package.json:18`, `apps/api/test/auth.test.ts:19` (the test that starts the double), `scripts/suite.mjs:16-17` and `scripts/test/suite.test.mjs:40`, the second entry of `scripts/test/known-red.json`, `scripts/test/test-names.json:267`, `gate.config.json:7`, `plan/repo-map.md:26`) (C-008: "V-07 needs no issuer double"; D-220 does not list them); `plan/tools/builders-plan.py` lists `--check` in its usage, but `main()` ignores it and always rewrites plan 05 (P001-A.X fold).
- The owner paused the work on 11 Dec 02:45 IST and resumed it the same day at 15:59 IST (D-212). `gp-fu` (P001-A.GP follow-ups) and `rework-I3b` (P001-A.I) are merged; `rework-A4b` (P001-A.A version 4e) is merged with D-216 and the amended D-157, D-158, D-159, D-164 and D-169. `gp-crucial2` (P001-A.CRUCIAL, the hands boundary) is in its fourth fix pass (rulings X34 to X39), the last round under D-214; its saved copy of 11 Dec is in `evidence/paused-2026-12-11/`.

## The exact next step (GODS-PLAN.md, "When work resumes")
0. Paused by the owner on 12 Dec at 09:25 IST, to resume on Sunday 13 Dec at 13:31 IST. First restore the unmerged branches (CRUCIAL, F, O, S4) from their bundles, as `evidence/paused-2026-12-12/README.md` says; its table gives each unit's next step.
   - D-226 (13 Dec) sets the method: three check levels (Rules 63 and 69 kept for all code), the cap on every pocket (`high` in `plan/05-builders-all.csv`), one unit per phase, a budget stop at $10,000 (now D-230: $17,000 hard limit, $15,300 for work, date 4 Jan 2027; D-231 order: W0-W3, W8, then W4-W7, W9), the Sonnet trials K1 (P002-A.M, P003-A.T, P006-A.1F) and K2 (P001-A.W, Y, Z). Every brief states its pocket's level, builder and cap. Follow-up FU-D226-GP: GODS-PLAN.md version 4 and its PDF before P002. K2 job 1 (P001-A.W, a deletion from an exact list) passed on 13 Dec.
   - The whole build's plan is `plan/05-builders-all.md` (every row in `plan/05-builders-all.csv`, the owner's workbook `plan/05-builders-all.xlsx`): minimum $11,302, practical $19,662, maximum $30,795 against $8,997 left (after D-226). Rerun `python3 plan/tools/builders-plan.py --xlsx plan/05-builders-all.xlsx` after each wave.
1. CRUCIAL is merged (970d06b, 14 Dec): the gate runs `scripts/crucial.mjs check`, which judges every commit after the anchor `9ce8179` (X52). A `[head]` task line names only paths in `plan/crucial-paths.txt` (other work is `[head-band]` or `[overview]`); a path outside the repository or a URL stays outside backticks. LINT's fold adds its paths to the list (T011). Lists at 4532ec1: crucial.json 331 of 331, the gate's list 247 of 247. Ordinary pockets go to Sonnet 5.5 only as trial jobs of kinds not yet failed, in this plan's order (D-214); documented reads stay with Opus (D-224).
2. Measure the reviewer turn cap and shared cached packs (Rules 42 and 44).
3. P001: A, B, C, D, E, I, N and PROG are done (I T093 and A T086 merged), and G, H, J, K, L, M, T and U are retired and counted done; the rest of P001-A follows D-195's table, S4 with D-219's name proof. E's follow-up T014 (N1, N2: rewrite a password only on SQLSTATE 28P01) is one `[head]` pocket. In a new container, run `make testdb` first (it installs 18 once, D-201, D-223); the first new container after E's merge records that run's time in `evidence/P001-A.E/new-container.txt`.
4. P002 onward, in the order of Rule 28.

## Owner actions waiting
- OA-07 answered (8 Dec): mobile number and PIN, forgot PIN; OTP by SMS before launch, pipeline built now. OA-08 decided (D-198). Phones OA-02 and OA-03. Also OA-01, OA-04 to OA-06. See `OWNER-ACTIONS.md`.

## How to work here
- Node 24: `PATH=/opt/node24/bin:$PATH` (the default is 22); pass `--test-reporter=spec`. Push: `git -c push.negotiate=true push origin tribe`.
- Before a commit: delete log lines that start `Picked up ` (the JVM's start-up banner), run `node scripts/scan-logs.mjs <files>`, grep for scratch paths and UUIDs, and run `node scripts/gate.mjs check`.
- Android: `bash scripts/p001/android-sdk.sh` (it prints the SDK terms' link; the CLI leaves an empty `/tmp/hsperfdata_<user>` and needs a writable java.io.tmpdir, R7). Java ignores `$HOME`: builds set `ANDROID_USER_HOME`, `GRADLE_USER_HOME`, `-Duser.home` and `-Djava.io.tmpdir` in scratch (D-161, D-162). No emulator here (D-157).
- Maven Central rate-limits this container; Gradle uses Google's mirror first and verifies checksums (D-158).
- Lint (D-200): `make lint-tools` once per checkout (pinned tools into `node_modules` and `.venv-lint`; it does nothing while both locks' stamps match, and it replaces a linked `node_modules` with its own `npm ci`), then `make lint` before a commit.
- Progress: `python3 scripts/progress.py status`. Every 3 hours and at a pause: `update --now --blocked --next` and commit; the owner gets only D-232's format (pockets, work done, satisfaction out of 2,000, spend).
- Books by page: `pdftotext -f N -l M <pdf> -`. Book index: `docs/books/CROSSWALK.md` (phases, features and units by page; D-192).

## Local work after D-233 · 22 December 2026 UTC

Use the five lanes in `plan/queue.md`. The sections above are historical.
The newer rulebook is GODS-PLAN.md v5. Read current branch tips and uncommitted
edits before starting work. These are local checkpoints based on tribe at
73ae061. No additional unit has passed its integration review. The accepted
count is 27 of 3,738. The local P002 register now ends at D-235.
Read D-234 before replacing the first build's P003 and P004 controls
and D-235 for fresh installations. The owner requests checks scoped to the pocket or phase
being changed. Do not repeat unchanged suites or start duplicate long runs.

| Unit | Local work | Next |
|---|---|---|
| P001 | p001-platform at c5c5c3d records the five Plan 05 checks. The existing X row points to f83a099. All 3,738 statuses match the ledger. A.PROG refuses a symlink at both report checks. S4 at 20edeab checks the seven build files. Lint at 57e6d35 caught 172 defects. | S4 T008 needs the integrated parent. Keep D-230's budget separate from Plan 05's historical rates. The legacy folders are intact. |
| P002 | p002-health at 2825cdbd rejects GET inputs the generated health client cannot send. Public contract and Kotlin output are unchanged. A.L at c36cfa94 shares the API pool. A.STORE at d8b4512a retires one public copy. | Bind committed claims and the real SDKs only with the approved supplier. Keep D-234 and D-235. Install 0015 before starting the loop. |
| P003 | p003-pg18 at c7899c7 rejects ambiguous migration arguments before database access. The session resolver reads only exact data fields. Local rehearsal and event counts work without a worker login. | Keep 0008 from p003-epoch at 92976a8 before 0009 and 0010. Use fresh roles only for new installs. Reconcile P002 db.ts and migrate.mjs and refresh their proofs. Keep the older API and worker command tests separate until D-234 replacement. |
| P004 | p004-commands at 778339dc builds on p003-pg18 at c7899c7. Migrations 0011 to 0016 add command receipts, event recovery, a 500-key audited sweep and role checks. The 0016 policies resolve both lint findings recorded at b9b75642. | Read specs/P004/usage.md. Wire the real session lookup, audit and revoke ordering. Keep raw verified events separate from ordinary JSON. Only trusted server adapters may register recovery. No provider in production yet. |
| P006-1 | p006-android at 1bc94acc deducts request time and upstream age from public reuse. At d3437d9b the generated client gained a bounded health decoder. Home remains offline. | Pass all Age fields when attaching transport. Replay apps/android/test/HealthBodyCases.kt with P002. Keep T038 for CI. Check routes, keyboard, process death, startup, TalkBack and key storage on devices. |
| P006-2 | p006-glass at bfafb04 adds a bilingual upload example to the five Home states. The host verified 28 upload states, 48 Home observations and 18 mini player gestures. | Use design/galaxy-glass.md. Recheck width flags, focus, feedback, TalkBack and performance on physical devices before choosing a direction. |
| P007 A02 | p007-a02 contains the first feature spec and the Node 24 generator in `scripts/unit-new.ts` (D-200). | Implement sign-in after P002 and P003 S1. Keep SMS off. |

The 0010 policies require a lowercase validated actor and its exact
current epoch. An API role cannot create its own epoch. In 6555191 the
three direct inserts by worker fixtures moved to synthetic sign-in.
Keep the legacy P004 command probe separate. Its operation-specific JSON
must be reconciled before replacing any live caller. The local adapter
accepts only an empty acknowledgement or one canonical UUID. It rejects
unexpected historical data on read. The test chain included 0008 from
p003-epoch. Preserve P003 withActor, the fixed 24-hour database lifetime,
the 8 to 128 character P002 key contract and both sides of the lock test.
Q-1301 passed 500 retries and 500 blocked concurrent requests with zero
duplicate writes. Keep the remote double-delivery case open.
No remote work belongs in that transaction. Follow D-181 and D-182.
The D-146 sweeper now reads fixture time from PostgreSQL. A swallowed
SQL error can end COMMIT with a ROLLBACK tag. Return a failure to the
caller and never automatically rerun that callback.

Only a verified server lookup can supply the identity. At 57e62c0
the adapter rejects extra session fields, accessors and proxies before a
connection. At cfeba51 the test helper accepts an API-only configuration.
At 9809a2b local account event counts use read-only worker permissions.
The test launcher needs the same local cluster as the clone. Never
enable LOGIN on the production worker. For production-only migration
checks, leave MIGRATE_DIRS unset so that fixtures stay separate.
The migration CLI refuses non-integer rollback counts, unknown options
and extra arguments before opening the ledger.

After a public listen the first sweep runs immediately. A short batch
waits an hour. A full batch yields 25 ms. Only a failed sweep retries
in one minute. Do not launch a worker or run migrations at API startup.
In a private PostgreSQL 18.7 rehearsal through 0016 a single app_user
pool connection removed 501 expired keys in batches of 500 and 1.
The audit matched and the original live row survived. A synthetic signed
event survived a failed projection. A registered callback applied it
once. The next turn found no work and redelivery was a duplicate.

A retired copy has its own permanent opaque key. Confirm origin removal
and persist it before purging that path. A receipt means the purge
was accepted. The edge may still have a copy for the one-hour TTL.
Use separate public and private buckets with versioning off.

For supplier deliveries, preserve exact raw bytes. Reject unverified
events before opening a database transaction. After migration 0014
only pending_since marks a new event for recovery. Earlier accepted
rows do not belong to this loop. The projection savepoint must follow
the evidence write. A 200 confirms durable evidence only. Reconcile
payments using authoritative records before any grant. Keep the live
adapter and shared JSON route separate until integration. Clock storage
uses PostgreSQL time. Display Indian minutes at the boundary only.

For P006-A.1O, use the generated HealthClient. Bound uncompressed
responses to 16 KiB during reading and again in the Android decoder.
Unknown-length input may consume one more byte to detect overflow.
Reject duplicate headers before building a HealthResponse. Never send
server text directly to the failure screen. In an isolated host the
JVM transport, Android reader and generated client worked together
for an exact-limit body, invalid input, a typed 503 and an overflow.
The app has no new networking dependency. The Android library itself
needs the D1 decision and a manifest review before integration.

P006-A.1J and A.1N at 1bc94acc use a monotonic request start.
A public minute with 59 seconds of age and 250 ms in flight has
750 ms left. Bad or repeated Age clears the old disk value.
See evidence/P006-1/queries/delay.log. The API still sends no-store.

The Settings host now exercises XML preferences. See evidence/P006-1/settings.
The selected PNG prefix identifies the starting phone language. The local
gallery groups captures by the language displayed after the selection.
P006-1 uses one session owner across activities.
Account switches revoke calls before cleanup. The upload queue contains
whole-draft revisions. P007 must verify identity and P012 must perform the
actual transfer. The 200 interleavings are local fixtures only. Pending live
checks remain recorded in the unit. The launcher observes network status
while visible. It does not have Android Internet permission.

The signed Android debug build uses a local application ID. Reproduce it in
`apps/android` with the pinned SDK, isolated JVM, JDK 21 and
`./gradlew :app:assembleDebug :app:lintDebug :app:bundleDebug`.
The 1R checkpoint passed 47 JVM cases. Four more checked local problem
mapping in 1O. The narrow Home pass covered eight language taps and four Retry taps.
The debug bundle disables language splitting. Its APK contains Hindi
and English. See `evidence/P006-1/header/` on the Android branch.
Keep T006 open until a real phone has been checked.

The 1Q startup code compiles. Device timing is still open.
The R8 export is unsigned. The installable APK is a debug build. The reconnect
guard in dcb7032 uses an injected sender. The Android client in P002 needs
the approved transport and contract integration before a live request.
The two historical P001 lint validations are distinct from the 1b receipt.
The interrupted lint runs finished in 15 groups. Inspect the committed
receipts before resuming work. Avoid starting the old queues. Database defect evidence is in the P003 and P004 branches.

Use `./gradlew --offline -PtribeCompare=true :app:assembleDebug` in
p006-glass for the separate offline comparison. Its app ID ends in
`.compare`. Earlier Class Demo installations share that ID. The launcher
opens a music lesson. Tap the design name to choose a screen, language
or direction. The design guide opens from the same menu. Below the
timeline, Next state previews Loading, Empty, Ready, Access changed
and Failed. Try again returns the example to Ready. Below that,
Upload preview starts at 2 of 8 MB. Pause and Resume keep the count.
Next part confirms 2 MB. At 100%, Start over restores 25%. No file
leaves the device. The player
shows a still frame. Minimize leaves a card on Feed. Reopen through the
card or the episode to recover time and speed. Tap × or swipe at
least 40% of the card width to the left or right and release to dismiss.
No sign-in, media call, money movement or access grant takes place.
The P001-A.E scanner CLI patch was checked separately against a432e35.
It remains outside Git pending the two bound PostgreSQL 18 proofs.
Do not use the unsupported staged option. Use the normal tree scan.
Keep current local evidence and queued work separate from accepted pockets.
