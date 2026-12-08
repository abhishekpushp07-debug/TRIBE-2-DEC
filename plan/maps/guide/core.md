# Guide core map (reader: core)

Scope: GUIDE.md lines 1-835 (Parts 1-7) and 19596-19619 (appendices); DIAMOND-RULES.md; golden-rules.md; try/VISIT-LIST.md; try/ARCHITECTURE-VERDICT.md (differences from Part 3 only); plan/02-decision-register.md D-122..D-153 only.
Labels: [guide] = GUIDE.md text; [book] = other memory/product files; [code] = repository code; [inferred] = my reading.
CLAUDE.md = /home/user/tribe-2-dec/CLAUDE.md (354 lines on disk, read in full first).
Paths below are relative to /home/user/tribe-2-dec unless absolute.

## 0. Working notes (appended while reading)
### Notes on GUIDE.md L1-140 (header, contents, Part 1)
- L1-3 [guide]: title "TRIBE: the complete build guide (new-project edition)"; "One engine, four features (the shared engine, Classes, Micro-drama, Fan club), Android first. 100 phases, 3,328 pockets." Compiled by E3 on 2026-12-07 from four TRY books + first build's measured lessons.
- L5-15: new agent reads START-HERE.md first; zip adds four books (PDF + page-marked text), verbatim digests of all 111 features and 180 V3 units, skills, UI refs, proven platform scripts.
- L17-28 contents: Part 1 golden+Diamond rules; Part 2 product; Part 3 architecture; Part 4 Emergent playbook; Part 5 decisions; Part 6 visit list; Part 7 phase method; Part 8 Galaxy Glass; Part 9 100-phase roadmap; Part 10 every phase/pocket; Appendix sources map + what first build proved.
- L32-45 golden rules verbatim (2026-12-07): four features focus; both ChatGPT and Claude frameworks; edit 100 phases; each phase "at least A-to-Z pockets"; architecture "at the level ChatGPT and Claude suggested"; timing doesn't matter; "Do not stop ever. Do not ask me any question."; golden rules list: sensitive to what is built; very small perfect pockets; do not rush; do not stop under guise of asking; ask when I come back for a visit. Second quote: write rules into every memory/fork; "If our architecture is bad, just tell me. We will start from zero."; better than YouTube, Classplus, OnlyFans and Instagram at once; 100 pages each with 26+ buckets. Third quote: "An Android app is needed, nothing else for now, and maybe iOS [later]."
- L47-58 "How E3 applies them (D-122)": never stop to ask -> VISIT-LIST.md with safe default; work blocks only if owner's own account, money, legal sign-off or real data needed -> ready-to-sign sheet, next independent phase continues. Books' "restate and wait for my OK" (ED03 rule 1, V3 p997): E3 is the approver under full delegation (golden rule 7); restatement written to phase folder for owner to read at visit. Pockets: >=26 per phase (A-Z), two-feature phase 52 (1A-1Z, 2A-2Z); one pocket = one red->green step or one bounded deliverable with evidence. Sensitive: legacy Tribe 1-21 app (FastAPI+Mongo+CRA+Expo) frozen, tagged, restorable; 2 real Mongo accounts never touched; nothing deleted without tested way back.
- L64-86 DIAMOND RULES header (owner 2026-12-07): read try/README.md first; TRY books received in sources/books/ (ED03 Product+Engineering; V3 Mission+Engineering); rules identical in substance to ED03 p017-018 and V3 p997-1000. Read FIRST every session/fork, before golden-rules.md and HANDOFF.md; these rules win over older; conflicts surfaced to owner, never silently resolved. Skills supplied: test-driven-development, supabase-postgres-best-practices, vercel-react-best-practices. Conflict status D-120 (code is FastAPI+MongoDB+CRA React+Expo).
- L90-134 Diamond Rules text ("Tribe rules for Emergent"): source TRY_01_Product_V2 + TRY_02_Engineering_V2; one capability at a time (e.g. A02 Sign-up and account recovery) via Brief/Reference/Task pages; STACK FIXED: Next.js (TS) web, React Native app, one NestJS API, one worker same repo, PostgreSQL for all business facts, media outside API. 
  - Rule 1 spec first: restate 5-10 lines (user can do / system enforces / out of scope), WAIT FOR MY OK; list tables, endpoints (one OpenAPI contract per operation), screens; tests first then code then evidence.
  - Rule 2 tests before code: failing test first, show failing; smallest code; show passing; clean up; code before test -> delete, restart from test; every promise tested to break incl. second account same device, retry same request, lost connection, expired/revoked permission, two actions racing.
  - Rule 3 DB: RLS on every table with user, campus, work or money data; test with real app role (not owner, no bypass) + forged/expired claim; idempotency key on every money, gift, order, upload action; retry returns original result, never second charge, gift or completion; payments, rights and recognition ticks append-only, corrections new rows; outbox after commit, worker re-reads; every schema change a migration with written rollback tested both ways; index every FK + filter/sort column, EXPLAIN; connection pool, no per-user state on pooled connection.
  - Rule 4 web+app: no waterfalls; light first screen; server fetch; media bytes straight to private media edge never through API; loading/empty/failure states; on sign-out/account switch clear pending uploads, drafts, cached private data.
  - Rule 5 done means proven: change list; migration + rollback; test record (every test name pass/fail, how run); visible failure state per failure; proof second account on same device cannot see/reuse first account's data; never "done/fixed/working" without command output; test fails 3 times on same point -> stop and explain.

### Notes on GUIDE.md L136-330 (Part 2 product: core value, personas, features, phases, UI/UX, integrations, edge cases start)
- L136-141 [guide]: Part 2 "Requirements: Tribe (focused edition: one engine, three products)"; source = owner's four TRY books (sources/books/); rules = README.md golden rules; legacy requirements in overview-legacy-2026-12-07.md (frozen).
- L143-147 Core value: one Android app where Indian student creators earn three ways on one engine; "Each sale is a promise the system proves." Classes = recorded course or live batch (learner gets exactly what was promised); Micro-drama = vertical series, episodes about 90 seconds, first episodes free, rest open with season pass or single unlock; Fan club = monthly memberships, paid single videos, members' live.
- L149-153 Lines that never move: adults 18+ only; no adult/explicit content; no paid private chat and no DMs; NO PAYMENT OUTSIDE THE APP.
- L155-159 Progress (ED03 p005): learner finishes a paid course; viewer finishes a season; member stays a second month; creator statement matches bank transfer.
- L161-167 Personas/roles: Guest (shared link -> approved cover+summary only, A01); Learner/viewer/member (adult 18+; one account, one private Library and receipts); Creator (one creator page across three products; creator mode, age and permission to earn are three separate decisions); Studio delegate (TA or editor; scoped, expiring assignment; never sees payouts; V3 S08); Staff reviewer/finance/support (reads only via assigned case; every read audited; G15, G16); Owner (founder; runs founder checks on two phones, decides gates).
- L169-284 Features table: 111 rows (verified by awk: A12 B15 C15 D24 E11 F10 G24). Persona by family: A=Everyone (guest, learner, viewer, member, creator); B=Creator (teacher, series maker, club creator); C=Buyer and creator (money); D=Teacher and learner; E=Viewer and series creator; F=Fan and club creator; G=Everyone, plus staff reviewers. Feature rows use 84 distinct phases; phases with no feature row: P001-P006 (foundation), P019/P029/P037/P046/P057/P066/P076/P086/P099 (wave gates W1-W9, headings at L3760, 5565, 7298, 9200, 11561, 13588, 15654, 17449, 19475), P100 (launch readiness, L19539).
  - Guide text truncations (in the guide itself): F-A08 "Search across creators, classes and:", F-F10 "Fan club insight: joins, churn and:", F-F04 "...audience of teaser, members or" (cut), F-F06 "...join by membership or a one-time" (cut), F-A11 "...as separate" (cut).
- L286-294 Phases: P001 "Preview proof and a safe freeze (POC)": proves NestJS, worker, PostgreSQL, the NEW EXPO ANDROID APP, media edge, FFmpeg, token-checked playback "in this pod" without disturbing anything built; freezes legacy app; spec P001/requirement.md + P001/journeys.md. P002-P006 foundation spines (monorepo+contracts, database, commands+jobs, test+evidence, Android shell). P007-P099 feature phases + wave gates W1-W9 per ROADMAP-100.md; each later phase gets its own P0NN/requirement.md + journeys.md just before kickoff. P100 launch readiness, Android release candidate, owner go/no-go.
- L296-310 UI/UX rules: Android first = React Native (Expo) [CLAUDE.md: native Kotlin]; web (Next.js) deferred (D-126); iOS later "from the same code". Five designed states per screen: loading, empty, ready, failed, access_changed, with exact words from the Product book Screens pages. Language English+Hindi, fallback hi-IN -> hi -> en. Accessibility: TalkBack labels, 48dp targets, font scaling. Lightness: parallel fetches, heavy modules (player, editor, live room, charts) on demand, virtualised lists. Sign-out/account switch clears drafts, pending uploads, caches, signed links, push tokens; second account on same phone sees nothing of first. Prices: total, term, inclusions, remedy before payment; unlock wall shows price + cheapest route.
- L312-322 Integrations table: Database = PostgreSQL local in pod for dev/tests; owner item Supabase Mumbai preview+prod (V-06). API/worker hosting = preview pod; production near Mumbai (V-05). Identity = local OIDC issuer double (PKCE, nonce), adapter for Supabase Auth/Google OIDC/Keycloak (V-07). Media = private resumable edge, FFmpeg HLS, token-checked delivery; adapter for Mux or Cloudflare Stream (V-08). Live = LiveKit (dev server or double) behind one adapter (V-09). Payments = sandbox/test doubles only; live adapter disabled; Play Billing for in-app digital goods later (V-10). Push = Expo notifications (dev), no owner item. Android build = Emergent Publish to Play Store (EAS: AAB and APK); Play Developer account + package name (V-12).
- L324-330 Edge cases = books' five ways to break every promise: second account same device; retry with same Idempotency-Key; lost connection after server acted; expired/revoked permission refused at read time; two actions racing (exactly one wins).

### Notes on GUIDE.md L330-520 (edge cases end, seed data, Part 3, Part 4, Part 5 start)
- L332 [guide]: plus a row-security test with the real app role and a forged claim, and a migration up/down test.
- L334-338 Money cases: late capture after a seat hold expired opens a remedy, never takes another learner's seat; refund revokes only the right its order line created; dispute holds the payable; payouts only from reconciled balances.
- L340-348 Seed data: synthetic only (ED03 p041). Standard fixture: one creator; one buyer; second buyer on same device; one expired session; one staff reviewer. Synthetic test clips; house series "The 8:17" uses placeholder cuts until real episodes exist (V-16). No real people, no real money.
- L351-352 Part 3 preface: "In a new project there is no legacy app"; section 2 records why first build started engine from zero; section 4 target is what you build.
- L354-381 Architecture verdict (E3, 2026-12-07, D-124): books' architecture world-class, adopt unchanged. (1) one NestJS API, one worker, one PostgreSQL, media outside API; one transaction holds payment+seat+follow-up work (ED03 p036); no distributed coordination until measured. (2) PostgreSQL holds every business fact: forced RLS with actor bound via transaction-local set_config (V3 p006); idempotency keys scoped by actor and operation with body hash (V3 p007); transactional outbox with SKIP LOCKED workers re-reading (ED03 p029); append-only double-entry ledger in integer paise (ED03 p038); append-only grant history. (3) One access function decides every paid play (ED03 p037, V3 p005): checks publication, safety holds, age, current grant covering item; issues short-lived leases; client never decides. (4) Media plane: resumable direct upload to private edge -> quarantine -> conversion into immutable renditions -> conditional publish -> token-checked delivery (ED03 p039, V3 p008). (5) Live: rent transport (LiveKit), own the door: room-scoped, role-scoped, short-lived credentials (ED03 p040, V3 p009). (6) Promise modelling: work, edition, collection revision, placement; offer revision, quote, order line, source-bound grant (V3 p004); one engine serves classes, series, clubs "without three copies of the payment bugs". (7) Release discipline: one switch per product + per-action switches (view, sale, renewal, restore); fail-closed gates; recovery rehearsed before first paid class (V3 p019, p970, p996).
- L383-399 Why legacy is wrong foundation: table — RLS (Mongo none: cannot meet rule); multi-row atomic money/seat facts, CHECK, unique (Mongo no CHECK/FK, no SKIP LOCKED: weak for ledger); NestJS + one worker + shared TS contracts "with the RN app" (Python backend: wrong stack); three products/payments/ledger/media plane (not built; measured 2026-12 about 19.9k foundation lines, about 4.9k product lines). Decision: build engine from zero; legacy frozen: git tag legacy/tribe-21-final (created in P001); 2 real Mongo accounts never touched; restorable with one documented command; keep its specs and lessons (safety policies, moderation states, Hindi copy, evidence discipline, test ideas).
- L400-415 Platform realities: (1) preview pod runs legacy under supervisor: FastAPI :8001, CRA :3000, Expo :3001 from /app/mobile, MongoDB; Node 24 installed, PostgreSQL not (measured); P001 non-destructive POC proves NestJS, worker, PostgreSQL, new Expo app, media edge, FFmpeg in pod, then switches preview with tested rollback. (2) Emergent cannot deploy NestJS or separate worker (support, verbatim earlier); Emergent can build/publish Android app (EAS AAB+APK, Play flow); production API/worker/PostgreSQL hosted outside Emergent near Mumbai: Supabase Mumbai + AWS ap-south-1 or Google Cloud Mumbai; owner decision at visit; until then preview with test data. (3) Paths: RN app at /app/mobile (Expo preview + Play publishing read that path; books say apps/mobile; D-125); API /app/apps/api; worker /app/apps/worker; shared /app/packages/*; migrations /app/db/migrations; Next.js /app/apps/web deferred (D-126). (4) Outside providers (identity issuer, video service, live rooms, payment provider, Google Play Billing): each behind an adapter with test double first; real accounts = owner items, ready-to-sign, never faked as real.
- L416-431 Target architecture diagram: Android app (Expo RN, /app/mobile) --metadata--> NestJS API (/app/apps/api) --> PostgreSQL (RLS forced, ledger, outbox); API issues short leases; bytes (resumable) from app to private media edge (upload + token-checked delivery); Worker (/app/apps/worker) re-reads PostgreSQL; worker -> inspection, transcode, captions; -> payment adapters (sandbox), payouts; -> live-room adapter (LiveKit), notices. Quality bars as numeric Q-blocks per phase spec, measured not claimed: zero cross-account reads; zero duplicate debits; zero paid grants without verified evidence; first screen p95 under 1.5 s on mid-range Android over 4G; start-up and stall rates computed from attempted plays.
- L434-437 Part 4 preface: measured in first build (job tribe-campus-1, phases P001-P007) unless labelled; new project must RE-MEASURE in own P001, never assume; new measurement wins.
- 4.1 pod (L439-444): aarch64/arm64; nproc 16 but cgroup quota 4 CPUs (/sys/fs/cgroup/cpu.max = 400000 100000), label perf numbers with quota; 8 GiB memory limit; persists across restart only /app, /root, /data/db; apt installs (PostgreSQL, FFmpeg), /etc, /tmp, hand-added supervisor .conf lost; /app about 9.8 GB disk; Expo+NestJS+Playwright about 2 GB node_modules.
- 4.2 PostgreSQL (L445-460): PG 15 from Debian bookworm apt, data dir /app/.pgdata, 127.0.0.1 only, scram auth; run `sudo bash /app/scripts/pg-bootstrap.sh` first after restart (idempotent: reinstalls packages, recreates postgres OS user, starts cluster; proven from zero and after simulated pod loss; ref reference-glue/pg-bootstrap.sh). Roles: owner_migrator (DDL only); app_user (API); app_worker (worker); app_guest, app_staff reserved; auth_admin owns definer functions; test_provisioner preview/tests only never prod; none superuser or BYPASSRLS. Forced RLS hides rows even from migrator: backfill inside migration silently changes nothing -> run backfills as audited worker jobs (D-144). Disposable test DB clones from migrated template in about 29 ms.
- 4.3 /api shim (L461-475): ingress /api/* -> :8001; supervisor program backend runs `uvicorn server:app` from /app/backend; shim: backend/server.py = plain ASGI app with aiohttp stream proxy; runs pg-bootstrap, migrations (up only, idempotent), starts NestJS (:8002) + worker only if :8002 /health not answering (guard vs duplicate children under --reload), supervises with backoff, stream-proxies /api/*. Measured: recovery after restart/child kill/PG stop under 2.2 s; shim p95 49 ms; ref reference-glue/backend-server.py. Side ports (8002, 3002...) unreachable from outside. uvicorn access log leaked emails, phone numbers, signed links -> turn off or redact. Preview edge sends its own CORS headers (API allowlist only effective inside pod; matters for future browser client). Cold TLS to preview edge adds about 150-200 ms; judge API latency on warm connections; Android client keeps connections open.
- 4.4 Expo app (L476-484): Expo preview serves one folder (/app/mobile, port 3001; check supervisor conf). `npx expo export --platform android` fails in pod (bundled hermesc x86-64 only; pod arm64); use --no-bytecode; EAS compiles bytecode at publish (V-19). Do not create/edit eas.json; android.package can never change after first store build, decide before P100 (V-12, V-21). No Android emulator (arm64, no /dev/kvm); phones cannot reach pod; automated UI runner = Expo web in Chromium (Playwright) with Android phone profile; native-only behaviour on owner's real-phone checklist (Expo Go or internal APK): hardware back, keyboard, permission dialogs, push, background media, WebRTC. Measured: first screen 1.16 s on DevTools 4G preset (2.68 s on Lighthouse Slow 4G); no-bytecode bundle 1.73 MiB.
- 4.5 Media+live (L485-492): Emergent Object Storage not a private media origin (sign 405, presign 404, multipart 405, delete 405, range request returns full body) -> resumable (tus-style) edge outside API with own private storage, then provider (Mux or Cloudflare Stream) later (V-08). FFmpeg 5.1.9 packaged 60 s vertical clip into AES-128 HLS with 2 renditions in median 13.1 s on 4-CPU quota. Token-checking edge: 0 protected bytes on 500 refused requests (expired, foreign, missing, wrong-asset, forged tokens). LiveKit server v1.13.11 runs on arm64 in pod; accepts tokens up to about 60 s past exp; revoking access must also remove participant from room; phones cannot reach pod for WebRTC -> device tests need LiveKit Cloud sandbox (V-17).
- 4.6 Process lessons (L493-510): P004 wrote code before tests -> tests-first gate: gate.config.json names each phase + base commit; red-log ledger stores time, HEAD, dirty files, hash per covered file; `make verify` fails if production file changed without red log or before its first one; recorder refuses passing runs and runs that failed only on import/setup errors; caught builder 4 times in P005-P006; ref reference-glue/gate.mjs, redlog.mjs. Concurrency tests must prove overlap happened (barrier + recorded transaction IDs) else pass vacuously. Report hygiene: label numbers measured/inferred/guessed; redaction + secrets scanners over logs/evidence; fail on skipped, focused or quarantined tests; 3-strikes tracker that writes the visit list. Design references existed but unused -> every phase brief names design and skill files to read (D-152). Per-IP rate limits punish campus NAT -> per actor 300/min with per-IP ceiling 1200/min, sliding window or token bucket (D-143). Remote call with no timeout held a job until lease expired -> 10 s remote timeout (V-40).
- L512-514 Part 5 preface: "D-122 to D-152, from the first build"; decided under owner's delegation; owner may override; in a new project, decisions about legacy, shim or /app/mobile "apply in spirit: re-measure first".

### Notes on GUIDE.md L512-700 (Part 5 decisions D-122..D-152 as the guide states them; Part 6 start)
- D-122 [L515-525]: golden rules restated, never stop for questions; rules: sensitive to built, very small perfect pockets, never rush, never stop in guise of a question, ask at visit; ruling: questions to try/VISIT-LIST.md with default; books' "restate and wait for my OK" approved by E3 under delegation (golden rule 7); restatements kept in phase folders.
- D-123 [L526-528]: four features: shared engine (accounts, creator page, video, paywall and ledger, payouts, live rooms), Classes, Micro-drama, Fan club, with Part G safety underneath; source four TRY books in sources/books/; books park dating, gifts and leaderboards, houses, 30-skill system, events, campus verification, auditions, internships, DMs and group chats, campus channels and articles (ED03 p998); D-111..D-119 superseded where they conflict, content kept as parked.
- D-124 [L529-532]: books' architecture adopted unchanged; legacy FastAPI+Mongo wrong foundation (no RLS, no relational ledger guarantees, different language from RN client); engine from zero: NestJS API + one worker + PostgreSQL + Expo RN; legacy Tribes 1-21 frozen (tag legacy/tribe-21-final in P001), restorable, 2 real accounts never touched; P4c not resumed.
- D-125 [L533-537]: layout API /app/apps/api, worker /app/apps/worker, packages /app/packages/*, migrations /app/db/migrations, RN app at /app/mobile (Emergent Expo preview + Play publishing read that path; books' apps/mobile; path-only deviation); Next.js /app/apps/web deferred.
- D-126 [L538]: owner "An Android app is needed, nothing else for now, maybe iOS later."; web deferred; every web screen in books built first as Android screen; guest links (A01) open the app; minimal web share page deferred (V-15).
- D-127 [L539-546]: 100 phases (try/ROADMAP-100.md, generated by try/tools/gen_roadmap.py): 6 foundation; 84 feature phases covering all 111 ED03 features exactly once (27 phases hold two closely linked features, built strictly one after the other); 9 wave gates; 1 launch-readiness; 3,302 pockets, at least 26 (A-Z) per phase. Each feature phase carries verbatim from books: R1-R5, the nine tests, endpoints, tables, visible failure states, founder check. V3 units, steps and weekly reviews mapped into matching phases. NOTE: guide header L2 says 3,328 pockets; D-127 says 3,302 (discrepancy inside the guide; 26 more likely from P006G 26 pockets [inferred]).
- D-128 [L547-550]: order ED03 p947-955 with three safety moves from V3: G16 audit right after A02; product switches (V3 Step 06) in W2 via audited operator command until staff console exists; G03 urgent escalation + G08 minors response move to W5, before any real learner invited (V3 p960, p010).
- D-129 [L551-557]: reading record (E3 read in full): ED03 Engineering p001-062 (incl. whole A02 packet) and p941-1000; ED03 Product p001-018 and p055-062; V3 Engineering p001-040 and p941-1000 (all 36 steps, 8 weekly reviews, 4 guides, 8 decision checks, session contract); V3 Mission p001-020; V3 T15 in full. All 111 ED03 packets + 180 V3 units extracted verbatim to try/digest/; builder reads every page of its phase's packets before restating (pocket A of each phase).
- D-130 [L558]: every outside provider (identity issuer, video, live, payment, Play Billing) behind adapter with test double first; real accounts owner items (V-05..V-13); live money adapter stays disabled.
- D-131 [L559-562]: P001 resource budget (evidence try/P001/findings.md sections 0 and C): pod aarch64, 4-CPU cgroup quota (16 visible), 8 GiB; /app, /root, /data/db persist; /, /etc, /usr, /tmp do not. Budgets: PG data <= 1 GB; engine node_modules <= 700 MB; Expo app <= 600 MB; media scratch <= 500 MB (deleted end of each phase); /app free >= 3.5 GB; heavy jobs (FFmpeg, full suites) one at a time.
- D-132 [L563-567]: PG 15.20 from bookworm apt, data /app/.pgdata (git-ignored), 127.0.0.1 only, scram-sha-256, unix socket inside data dir; /app/scripts/pg-bootstrap.sh only way it starts (idempotent, proven from zero twice and after simulated pod loss); dev role password generated at bootstrap into /app/.pgdata-app.env (mode 600, git-ignored), never printed; PG 16 or Supabase = visit item (V-20, V-06).
- D-133 [L568-570]: NestJS 11.2 on Node 24 with pg 8.23: /health 200; cold start 252-254 ms; RSS about 73-89 MB; request body limit 64 KB at API.
- D-134 [L571-574]: worker claim (measured 2 workers x 100 jobs x 3 rounds, 0 duplicates, 0 left): claim = `update ... where id = (select ... for update skip locked limit 1)` (also reclaims expired leases); act = one transaction: re-read for update, check lease holder, effect, done; stale lease refused at re-read.
- D-135 [L575-579]: preview routing (ADR try/P001/switch-over-adr.md): P002 rung 2 = /app/backend/server.py reverse-proxy shim + process host for NestJS + worker, started by platform's backend program; rollback = restore that one file from legacy/tribe-21-final (rehearsed 678-700 ms with --reload); rung 1 (supervisor) does not survive restart; rung 3 (external) is production (V-05); P006 replaces /app/mobile in place with rehearsed rollback.
- D-136 [L580-584]: livekit-server v1.13.11 arm64 dev mode in pod; Node SDK mints room-scoped, subscribe-only, short-lived tokens; LiveKit accepts tokens about 60 s past exp -> revoke must remove/downgrade participant via server API, never rely on expiry; devices cannot reach in-pod server (V-17).
- D-137 [L585-588]: Emergent Object Storage not private origin (re-measured: no delete, no signed URLs, no range, no multipart); dev uses self-run upload edge (tus-style, offset from server; 5 of 5 resumes matched) + token-checked playback edge (500 refused, 0 protected bytes), both outside API behind media adapter; production origin V-08 or V-18 (Tigris keys).
- D-138 [L589-591]: FFmpeg 5.1.9 AES-128 HLS 2 renditions (1080x1920 at 5 Mbps, 540x960 at 1.2 Mbps, 4 s segments) median 13.1 s for 60 s clip on 4-CPU quota; production keys per asset with unique IVs (spike used one static key).
- D-139 [L592-596]: playback token bound to subject, asset, expiry (60 s in spike); checked on master playlist, every variant, every segment and key path; refusal sends zero body bytes; production subject binding = device session.
- D-140 [L597-600]: Expo SDK ~58.1.1 (React Native 0.88.1, React 19.3), same SDK as /app/mobile; in-pod checks `expo export --platform android --no-bytecode` (hermesc x86-64 only, pod arm64); bytecode at EAS build (V-19); spike bundle 960,126 B (240,908 B gzipped).
- D-141 [L601]: identity double ES256 ephemeral keys, PKCE S256 only (plain refused), one-time 60 s codes, nonce in id_token (replay -> 400; wrong verifier -> 400); real issuer V-07.
- D-142 [L602-603]: payments: scripted TestConnector double behind provider interface (createIntent, verifyWebhook, fetchStatus, refund; per-run HMAC webhooks; raw evidence stored before projection); Razorpay test mode + Play Billing license testing are visit items (V-10, V-12, V-21); no live keys.
- D-143 [L604-611]: E3 rules on P002 items: V-26 Q-1101 judged on warm connections (HTTP/2 keep-alive; cold TLS 310-348 ms informational; Q-1101 passes); V-22 test probe may stay on in preview (production build refuses flag); V-23 hoisting to /app/node_modules accepted (P006 replaces /app/mobile); V-24 per actor 300/min, per-IP ceiling 1200/min once identity exists (A02), done in P004; V-25 edge timeouts at 16-way concurrency are preview edge, load meters run in pod, edge numbers reported separately; V-27 edge CORS override only matters to browser client, web deferred, re-check when web built; V-28 limiter -> token bucket or sliding window (no 2x burst at window boundary), P004.
- D-144 [L612-615]: P003 items: V-29 backfills never in migrations; audited worker jobs: deterministic op key, small batches, re-read before each write, policy granted explicitly to app_worker; built P004. V-30 "log out everywhere" + session-epoch bumps via one trusted SECURITY DEFINER function: fixed search_path, acts only for bound actor, audit row; P004, used by A02. V-31 test_provisioner preview/test only; P100 adds production provisioning check failing if role exists.
- D-145 [L616-619]: process deviation in P004: most code written before tests; accepted only because mutation runs proved every guard's tests turn red on broken builds (try/P004/evidence/red-mutations.log) and tester passed JRN-1301..1316; from P005 enforced by machine: tests-first gate, each pocket's red log must have timestamp+commit state earlier than the production file it covers, else `make verify` fails; repeat breach = pocket redone.
- D-146 [L620-625]: P004 items: V-32 audited sweep of expired idempotency keys added to P005; V-33 per-actor header accepted until real sessions (A02, P007), then actor only from validated session; V-34 health exempt from limiter; V-35 CPU count conflict -> P005 measures cgroup quota, re-measure any 4-CPU figure with taskset or cgroup limit; V-36 test-only handlers + webhook secret preview only, P100 asserts absent from production.
- D-147 [L626-633]: P005 items: V-37 Expo web in Chromium with Android profile = automated runner; native-only (hardware back, keyboard, permission dialogs, push, background audio and video, WebRTC) -> owner real-phone checklist each gate (Expo Go or internal APK); V-38 per-file, per-pocket gate accepted, root of trust recorded; V-39 every phase sets its base first; V-40 10 s remote timeout accepted; V-41 accepted only via explicit allowlist of those evidence paths; V-42 E3 pastes verbatim founder-check text from digest/features/<ID>.md into each phase spec, generator output advisory; V-43, V-44 accepted.
- D-148 [L634-642]: W0 foundation closed; E3 independent e2e (iteration_61) 8/8 no bugs: API spine, shell, en/hi, five states, offline, second-account isolation, accessibility, legacy safety. Rulings P006: V-45 Q-1502 judged on DevTools 4G preset; Lighthouse Slow 4G (2.68 s) tracked as Plan target re-measured at each gate; V-46 accepted; V-48 into owner's visit packet; V-49 tribe:// scheme accepted; V-50 bundle meets Must, Plan target later. Home "campus feed" subtitle replaced in A07 (P036).
- D-149 [L643-646]: P007 (A02): local OIDC issuer double (dev+preview only, refused in production builds) behind issuer adapter until V-07; book routes /v1/... served as /api/v1/...; drafts in A02 test 3 + founder steps proven with probe row, re-run in B01.
- D-150 [L647-659]: owner 2026-12-07 "a transparent, lucid UI from the start... as beautiful as our galaxy"; supersedes DESIGN.md paper/ink/ink-green and tribe-design rules "no purple", "no gradients"; teal in P006 came from older E3 DESIGN.md; E3 failed to point P006 at owner's UI refs research/ui-inspiration-2026-12.md (Liquid Glass 10-direction workflow, 36 micro-interactions, Sky altitude palette) — E3's miss. New phase P006G "Galaxy Glass design language" right after P007 before more product screens: research world-best; 10 candidate directions as real Tribe screens scored on beauty, WCAG AA contrast on glass, fps, bundle cost; pick one (owner may override, V-52); one token system + glass primitives: expo-blur backdrop (Android 12+ dimezisBlurViewSdk31Plus, blur reduction factor 4, cropped areas only); Skia material + galaxy layer (shaders), static fallback for low-end and reduced-motion; 36-interaction kit on Reanimated 4 worklets each under 300 ms; re-theme in one place. Budgets: 60 fps scroll, under 100 ms tap feedback on Rs10-15k Android; no full-screen live blur.
- D-151 [L660-671]: legacy slimming (owner "unused old code makes the project heavy"): measured /app/frontend 546 MB (544 MB node_modules), /app/legacy/mobile 2.7 MB, legacy Python /app/backend about 5.8 MB, 21 legacy phase-doc folders. Plan (P006G pockets after owner's Save to GitHub): replace /app/frontend with tiny placeholder supervisor can start; reduce /app/backend to shim + requirements; remove /app/legacy/mobile (rollback `git checkout legacy/tribe-21-final -- mobile`); move legacy memory folders to memory/product/archive/. Everything recoverable from tag legacy/tribe-21-final; MongoDB with 2 real accounts never touched.
- D-152 [L672-676]: E3 tightens checks (owner "are we rushing?"): (1) E3 reads every pocket-A restatement before approving; (2) independent e2e_tester after EVERY feature phase, not only gates; (3) every phase dispatch names design and skill files to read; (4) deviation from tests-first = pocket redone.
- Part 6 preface [L679-684]: golden rule quote; each item has default E3 uses now; owner changes in one line; items marked (no-entry sign) need owner's own account, money or legal sign-off -> ready-to-sign sheets; block only the phase that truly needs them (no earlier than P100 unless stated).

### Notes on GUIDE.md L679-835 (Part 6 visit list table V-01..V-53; Part 7 operating method)
- Visit list table [guide L686-758] columns: #, question, default, needed by. Owner-account marker (no-entry sign) in guide on: V-05, V-06, V-07, V-08, V-09, V-10, V-12, V-13, V-17, V-18. V-22..V-36 and V-38..V-51 rows mostly lack default/needed-by cells (written as narrative findings). Rulings: V-22..V-28 decided by E3 (D-143) [L734]; V-32..V-36 ruled (D-146) [L742-748] incl. V-35 correction: cpu.max 400000 100000 = 4-CPU quota although 16 visible, P004's 1,235 jobs/s already under quota; from P005 every perf number names quota (scripts/cpu-quota.mjs); V-37..V-44 ruled (D-147) [L760-765].
  - V-01 app name Tribe or TRY -> default Tribe in app, TRY = books' code name; needed P006 (branding), changeable.
  - V-02 four features correct? -> yes (D-123).
  - V-03 parked (dating, gifts/leaderboards, houses/Hero Tribes, 30-skill system, events, campus/college verification, DMs, articles) until three products pass gates? -> parked, not deleted (ED03 p998).
  - V-04 preview shows new Android app from P006; legacy restorable (tag legacy/tribe-21-final), 2 real accounts untouched -> yes; P002/P006.
  - V-05 (owner) production hosting NestJS API + worker outside Emergent: AWS Mumbai (ap-south-1) or Google Cloud Mumbai -> preview only until decided; recommended AWS Mumbai (close to Supabase Mumbai); P100.
  - V-06 (owner) Supabase two projects (preview+prod) in Mumbai, keys in secure form -> local PostgreSQL in pod; P100 (earlier if preview on Supabase).
  - V-07 (owner) sign-in provider: Supabase Auth (phone OTP + Google), Google OIDC directly, or self-run Keycloak (books' first choice) -> local test issuer double (as ED03 A02 Emergent task says), adapter ready; P100.
  - V-08 (owner) video service Mux or Cloudflare Stream (books ask bake-off) or own FFmpeg pipeline -> self-run private edge + FFmpeg in pod for dev with provider adapter; before W6 (drama scale) for bake-off.
  - V-09 (owner) live rooms LiveKit Cloud (account) or self-hosted -> dev LiveKit in pod if P001 proves it, else test double; P041 (D10).
  - V-10 (owner) payments: Play requires Play Billing for digital goods in Android app; Razorpay can serve web or alternative billing later; "You said no Razorpay for now." -> sandbox + test doubles only, live adapter disabled (ED03/V3 rule); P100.
  - V-11 fee table: platform fee %, Professional (creator mode) fee if any, payout schedule -> kept in fee_schedules data with books' illustrative split (never in code); P024 (C08) uses test values.
  - V-12 (owner) Play Developer account + package name (never changes after first build), e.g. in.tribe.app -> not built yet; no release build before P100; P100.
  - V-13 (owner) legal: grievance officer, privacy policy, terms, refund policy, creator terms (lawyer + accountant) -> drafts prepared in P100 for lawyer; P100.
  - V-14 AI Creator Studio (AI UGC Studio material) not in the three products; park until gates pass? -> parked (ED03 p998: no number, no build).
  - V-15 web deferred; minimal public share page for guest links (A01) for people without app; build after W9? -> deep links open in app; web page deferred; after P100.
  - V-16 house series "The 8:17" (V3 R25-R30) needs real episodes (TRY produces first series itself); who makes them? -> synthetic test clips in dev; W6 gate.
  - V-17 (owner) livekit-server v1.13.11 runs in pod, room-scoped subscribe-only tokens; phones cannot reach it (media UDP 7882, TCP 7881; preview exposes only /api, / and Expo host); LiveKit Cloud sandbox (key+secret via secure form)? -> in-pod dev server for server-side tests (tokens, rooms, webhooks); device tests wait; P041 (D10).
  - V-18 (owner) secret inventory names TIGRIS_BUCKET + TIGRIS_ENDPOINT, keys empty; Tigris (S3-compatible: presigned URLs, multipart, delete) could be private origin; Emergent Object Storage cannot (no delete, signed URLs, range, multipart; re-measured P001); add Tigris keys or Mux/Cloudflare (V-08)? -> self-run edge with disk storage in pod behind media adapter; before W6.
  - V-19 Hermes bytecode cannot compile on arm64 pod (hermesc x86-64 only); release builds compiled by Emergent build machines on Publish; OK in-pod checks use expo export --no-bytecode? -> yes; bytecode checked on first EAS build; P006.
  - V-20 PostgreSQL 15.20 (bookworm) installed; 16 needs PGDG apt; keep 15 for preview? (Supabase uses 15 or 17; match production major when V-06 decided) -> 15; P002.
  - V-21 current Android package com.emergent.tribecampus.iqrp7l (from /app/mobile/app.json, measured); never changes after first Play upload (V-12); keep or choose own (e.g. in.tribe.app) before first build? -> keep current until decided; no store build before P100; P006/P100.
  - V-22 P002 preview API with test-only validation probe (API_ENABLE_TEST_PROBE=1, set by shim) so tester runs JRN-1104 via preview URL; production build (apps/api/tsconfig.prod.json) lacks probe and refuses to boot if flag set (measured); keep in preview until P003? (ruled D-143: accepted).
  - V-23 npm workspace hoists to /app/node_modules; legacy /app/frontend + /app/mobile resolve own node_modules first; legacy probe all-200; missing module falls back to engine copy; P006 makes /app/mobile a workspace member (ruled accepted).
  - V-24 rate limit 300 req/min per client IP (X-Forwarded-For from ingress; cannot be spoofed, measured); campus NAT shares budget; per-actor limits in P003 when sign-in exists (ruled: per actor 300/min, per-IP ceiling 1200/min, done P004).
  - V-25 Cloudflare/ingress edge timed out 47 of 330 requests at 16-way via preview URL, API had none; edge not ours (ruled: in-pod meters for API, edge separately).
  - V-26 Q-1101 p95 /api/health via preview URL at 50 concurrent: 142-155 ms warm (4 x 250 measured), 310-348 ms cold; Must 300 ms; in pod NestJS alone p95 32 ms, shim about +15 ms (ruled: warm counts; passes).
  - V-27 preview edge answers every CORS preflight 204 + access-control-allow-origin: *, overriding allowlist (NestJS 403 in api.log; on 127.0.0.1:8001 reaches client); native Android no CORS; matters only for browser client; production edge re-check before web ships.
  - V-28 fixed 60 s window -> up to about 2 x 300 at boundary (measured); sliding window small change in apps/api/src/http.ts (ruled: token bucket/sliding window in P004).
  - V-29 under FORCE RLS owner_migrator sees 0 rows (no policy by design) so backfill in migration silently changes nothing; proposal: worker job under explicit audited context (or SECURITY DEFINER owned by NOLOGIN role executable only by migrator), never blanket migrator policy (ruled D-144).
  - V-30 PG checks NEW row of UPDATE against SELECT policy when UPDATE reads row (WHERE or col = col + 1) -> account cannot move own session_epoch via normal policy (measured; tester confirmed); "log out everywhere" via one trusted server function after session check (ruled D-144).
  - V-31 test_provisioner TEST-ONLY (LOGIN, CREATEDB, member of pg_signal_backend so DROP DATABASE ... WITH (FORCE) clears clones), not superuser/BYPASSRLS, created by scripts/test-db.sh not runtime bootstrap, never in production (ruled D-144).
  - V-32 expired idempotency key reused on next request (tested) but rows never removed; app.idempotency_keys grows; worker sweep under explicit policy deleting only rows past expires_at in small audited batches (ruled D-146: built P005).
  - V-33 per-actor limiter key = Authorization header hash or preview x-probe-actor header (rotatable); per-IP ceiling 1200/min holds (measured); P005 binds to resolved session actor (ruled: OK until A02 P007).
  - V-34 /api/health no longer rate-limited (shim polls; 300/min starved restart checks); P002 JRN-1106 now runs against /api/openapi.json (accepted).
  - V-35 Q-1302 scale says 4-CPU pod; "this pod has 16"; 1235 jobs/s with 2 workers (Must >= 200); not pinned (correction: it was 4-CPU quota).
  - V-36 preview-only probe outbox handlers (OUTBOX_PROBE_HANDLERS=1) + test-double webhook secret in /app/.run/probe-webhook.secret (0600, gitignored); production has neither (P100 asserts absence).
  - V-37 Android UI runner Expo web in Chromium (Playwright 1.65.2, Chrome for Testing 159, arm64), Android phone profile 390x844, touch, Android UA; emulator impossible (aarch64, no /dev/kvm; phones cannot reach pod); proves screens/text/states, not native-only (hardware back, keyboard insets, permission dialogs, Hermes); founder check on two real phones + Publish build cover those -> Expo web + Chromium; P005.
  - V-38 tests-first gate per file, per pocket: first red log of a file must see it untouched since phase base; later edits not gated one by one; gate.mjs + redlog.mjs = root of trust, exempt, covered by manual red log P005-B-manual -> per file; P005.
  - V-39 each phase sets phase + base in /app/gate.config.json as first change; P006 dispatch expects this as first commit; P005.
  - V-40 P004 gap: remote call no timeout -> hung provider held job until 30 s lease expired; worker gives up after OUTBOX_REMOTE_TIMEOUT_MS (default 10 s) and backs off; 300 ms timeout test under 2 s [measured]; socket timeouts wall time; Clock port governs scheduling -> 10 s; P005.
  - V-41 redaction scanner covers engine logs (.run/), green logs, reports from P005; skips P002-P004 evidence + all red logs (planted fake emails/phones/tokens as redaction proofs); P005.
  - V-42 Product pages only flattened text; founder-check columns ("do this", "you should see") rebuilt by heuristic; A01, C13, G14 correct; some cells A05, B01 mixed [measured, read by eye]; check page number; clean source would fix; P005.
  - V-43 every worker sweeps expired keys at start then hourly (OUTBOX_SWEEP_EVERY_MS, batch 500); extra sweeps delete nothing (worker has no UPDATE right); operator: `ops.js sweep-keys --batch <1..10000>` -> hourly; P005.
  - V-44 only session expiry real (D-144 epoch via probe); grant, consent, staff access no tables yet; helpers byClock, byRevoke tested on in-memory stand-ins; P005.
  - V-45 Q-1502: production web export (gzip), Android profile, median of 5 cold starts; DevTools 4G (9 Mbps/1.5 Mbps/60 ms) first screen 1.16 s (Must <= 2.5 s, Plan <= 1.5 s met); Lighthouse Slow 4G (1.6 Mbps/750 kbps/150 ms) 2.68 s (0.18 s over Must); on phone JS bundle inside app, only health call crosses network -> 4G preset; P006.
  - V-46 web preview no keystore: fixture session (chosen account id or signed-out marker) in tab sessionStorage; Android in expo-secure-store; plain storage only preferences + versioned partitions with private fields removed (e.g. draft text), proven by storage sweep e2e; real-phone item: SecureStore on device; P006.
  - V-47 draft text private, kept in memory, not persisted; if drafts must survive restart, later phase needs encrypted draft store on device (keystore-wrapped key); P006. (No ruling recorded in D-148 list for V-47 [guide].)
  - V-48 owner real-phone checklist for shell in Expo Go: TalkBack each control; max font size; hardware back from Settings, Demo, Item; airplane mode on/off (NetInfo); open tribe://item/n-7 from another app; Hindi with system fonts -> checklist; P006.
  - V-49 deep-link scheme changed legacy `mobile` -> `tribe` (tribe://item/<id>); package com.emergent.tribecampus.iqrp7l + slug unchanged (V-21 pending) -> tribe; P006.
  - V-50 Q-1503 Android bundle without bytecode 1.73 MiB: Must <= 2.5 MB met, Plan <= 1.5 MB missed; mostly RN, expo-router, i18next; revisit: lazy routes, lighter i18n resolver; P006.
  - V-51 P006 gate covers mobile/app/, mobile/src/, mobile/app.json, mobile/package.json; gate caught builder three times (app.json, package.json, core tsconfig.json + storage.ts before red logs); each reverted/moved, red-logged, redone; three gate rules refined test-first: deleted files need no red log; [id] paths recorded as absent correctly (recorder bug); file absent when red log recorded passes; P006.
  - V-52 Galaxy Glass: E3 renders 10 directions, picks highest-scoring; owner wants to choose at visit? -> E3 picks by score, owner can override; P006G.
  - V-53 press Save to GitHub before legacy slimming (D-151) for off-pod backup -> slimming waits for P006G pocket order; tag keeps everything; P006G.
- Part 7 [guide L761-835]:
  - 7.1 roles: owner decides gates + answers visit list at visits, never stop to ask; orchestrator (E3 or equivalent) writes requirement.md + journeys.md just before kickoff, dispatches builder, reads every restatement, verifies claims with own commands, runs independent e2e tester after EVERY feature phase and every gate, records decisions; builder writes code one pocket at a time, tests first; tester runs journeys independently: at most 8 criteria per run + seed facts + declared deviations.
  - 7.2 phase steps: (1) set phase base: first commit sets gate.config.json {phase, base}; (2) pocket A read + restate: every page of phase's ED03 packets (Engineering + Product, 8 pages each) + mapped V3 units/steps; restatement.md 5-10 lines; orchestrator approves under delegation; (3) pockets B-Z: each behaviour RED (intended assertion fails, logged) -> GREEN (smallest code) -> full suite; two-feature phase runs 1A-1Z completely before 2A-2Z; (4) evidence pack per feature: evidence/<id>/{scope.md, contract.diff, red.log, green.log, restore.md, device.md} + screenshots of every failure state; (5) handback: pockets done/blocked/N/A + evidence paths; measured Q numbers; decisions + visit items; git log -1 + git status; (6) orchestrator verifies key claims, runs independent tester; fix loop max 2 rounds then visit list; (7) update STATUS + HANDOFF; next phase only when its "Build after" features are proven.
  - 7.3 gates W1-W9: freeze wave; re-run every suite + migration chains; RLS inventory + pool-of-one drill; V3 weekly review drills; ED03 gate on two phones; re-run second-account, lost-connection, race sweeps (races 50x); performance, accessibility, copy, security; drill switches; restore drill; independent tester; decision record (V3 p996); owner visit packet; tag wave-N-gate.
  - 7.4 stop rules: same point fails 3 times -> stop pocket, record blocker in VISIT-LIST.md, continue next independent pocket; never done/fixed/working without command output; no production deployment until owner explicitly says so; money only in sandbox.
  - 7.5 dispatch template: "This is an Expo (React Native, Android-first) app on a NestJS + worker + PostgreSQL engine. PHASE Pnnn"; read first: GUIDE Part 1, phases/Pnnn.md, Pnnn/requirement.md + journeys.md, book pages in pocket A, design rules (Galaxy Glass) + named skills; key rules: tests first (gate enforces), forced RLS every table, Idempotency-Key on every money/order/upload, outbox, migrations with rollback, five screen states with en/hi words, second-account purge, media never through API; tester runs JRN-xxxx..yyyy; never stop to ask owner; 3 strikes; handback: pockets with evidence, Q numbers, decisions, git log + status; do not start next phase.

### Notes on GUIDE.md L19596-19619 (appendices A and B)
- Appendix A sources map [guide L19596-19608] ("in the zip"): four books PDF: books/ED03_PRODUCT.pdf, books/ED03_ENGINEERING.pdf, books/V3_TRY01_MISSION.pdf, books/V3_TRY02_ENGINEERING.pdf; page-marked text books/*.txt ("=== BOOK PAGE nnnn ==="); ED03 feature's 8 pages verbatim digest/features/<ID>.md (index digest/ED03-index.json); V3 unit's 5 pages from both books digest/v3-units/<ID>.md (index digest/V3-index.json); V3 build step digest/v3-steps/STEPnn.md; skills/ (TDD, Supabase/Postgres, React performance, Expo engineering, design review, UI libraries, media, security); ui-references/ (Liquid Glass, 36 interactions, Sky palette); reference-glue/ (pg-bootstrap, shim, tests-first gate, scanners, evidence tools); first-build-lessons/ (findings, ADR, phase reports, example specs); tools/ (generators that produced the plan).
- Appendix B [L19610-19619] first build (job tribe-campus-1, 2026-12-07) proved: P001 preview proof; P002 monorepo+contracts (commit 1a2735b); P003 database spine (8cd6a0a); P004 command spine (2e02d2a); P005 test+evidence spine (39656e9); P006 Android shell (f31d811), independent e2e 8/8; P007 A02 half done (pockets E-Q, up to 914f680). Owner chose to build from zero in a new project; that repository remains a working reference.
- Context just before appendix [L19580-19592, P100 end, outside my range but adjacent]: P100 pocket Y go/no-go recorded, switches open only on owner's explicit word, one product at a time (classes, then drama, then club); pocket Z tag release/candidate-1; "Done means proven" list (change list; migration+rollback run both ways; test record with original red, green, full suite; screenshot of every failure state; second-account proof; independent tester's report read and every blocker resolved).

### Exact guide line anchors (computed with grep; use these, earlier working notes may be off by a few lines)
- Part 1 L31; "How E3 applies them (D-122)" L47; "DIAMOND RULES" header L62; "Tribe rules for Emergent" L83; rule sections 1-5 at L90, L96, L104, L115, L123.
- Part 2 L136; Core Value L143; Personas L161; Features L169 (rows L171-284, 111 rows); Phases L286; UI/UX L296; Integrations L312; Edge Cases L324; Seed Data L340.
- Part 3 L351; verdict L354; sec 1 L358; sec 2 L383; sec 3 L400; sec 4 L416.
- Part 4 L434; 4.1 L439; 4.2 L445; 4.3 L461; 4.4 L476; 4.5 L485; 4.6 L493.
- Part 5 L512; D-122 L515, D-123 L526, D-124 L529, D-125 L533, D-126 L538, D-127 L539, D-128 L547, D-129 L551, D-130 L558, D-131 L559, D-132 L563, D-133 L568, D-134 L571, D-135 L575, D-136 L580, D-137 L585, D-138 L589, D-139 L592, D-140 L597, D-141 L601, D-142 L602, D-143 L604, D-144 L612, D-145 L616, D-146 L620, D-147 L626, D-148 L634, D-149 L643, D-150 L647, D-151 L660, D-152 L672.
- Part 6 L679; V-01 L687 ... V-21 L707, V-22..V-28 L708-714, ruling note L716, V-29..V-36 L717-724, ruling note L726, V-37..V-44 L733-740, ruling note L742, V-45..V-51 L749-755, V-52 L757, V-53 L758.
- Part 7 L761; 7.1 L763; 7.2 L775; 7.3 L792; 7.4 L808; 7.5 L813-835.
- Appendix A L19596; Appendix B L19610.

### Copies and diffs (computed with diff)
- DIAMOND-RULES.md (72 lines) is byte-identical to GUIDE.md L62-133.
- try/VISIT-LIST.md (80 lines) = GUIDE.md Part 6 (V-01..V-53, same rulings notes) plus its own title line; no content difference.
- try/ARCHITECTURE-VERDICT.md (78 lines) is byte-identical to GUIDE.md L354-431. Only difference from Part 3: Part 3 adds the preface at L351-352 ("In a new project there is no legacy app. Section 2 below records why the first build started the engine from zero; the target architecture in Section 4 is what you build.").
- plan/02-decision-register.md L1147-1308 (D-122..D-152) is byte-identical to GUIDE.md L515-676. D-153 exists only in the register (L1309-1320); guide Part 5 heading says "D-122 to D-152". Register L1321-1332 (heading at L1321) adds "Approvals for specific actions": publishing, app-store submission, turning on a paid provider, running a load test, touching real student data, changing dating/identity/moderation policy, irreversible data moves always need written approval via founder approval sheet (04-pocket-method.md sec 6); "Reading a note, a passing preview or a calendar date is never approval (PB p.22)".
- golden-rules.md (66 lines) is NOT in the guide; it is an older index (owner rules 2026-12-03..06) whose enforcement section still assumes Emergent/Expo/Mongo (D-01).

### Pocket count check (computed)
- Pocket lines in GUIDE.md: 1,872 single-letter (A.-Z.) in 72 phases x 26 + 1,456 two-part (1A.-2Z.) in 28 phases x 52 = 3,328; 100 phase headings "## Pnnn · ".
- D-127 (L544) says 3,302 and 27 two-feature phases (= 73x26 + 27x52 = 3,302). The 28th two-part phase is P006 "Android app shell and the Galaxy Glass design language" (L1539): Section 1 shell (1A-1Z), Section 2 Galaxy Glass (D-150, 2A-2Z). So the new-project edition folded D-150's separate P006G into P006 (before P007, whereas D-150 placed P006G after P007). 3,328 is correct (header L2, Part 9 L1204, ROADMAP-100.md L122, CLAUDE.md sec 0).

### Book-set naming (docs/books/README.md L1-40, read for naming only) [book]
- Set G (ChatGPT) = docs/books/gpt/TRY_01_Mission_Focused_V3.pdf + TRY_02_Engineering_Focused_V3.pdf: 180 units (S, V, L, R, M, T), 36-step eight-week plan, named suppliers (LiveKit, Mux and Cloudflare Stream, Razorpay). README says "The build guide's 100 phases are built on these units."
- Set C (Claude) = docs/books/claude/TRY_01_Product_V3.pdf + TRY_02_Engineering_V3.pdf: 111 features A01-G24 with brief, nine tests first, RLS tables, endpoints, screens with every state, founder check on two phones, first task.
- Guide naming: "ED03" (Claude-style feature packets, 111 features) and "V3 Mission + Engineering" (ChatGPT-style units). [inferred] guide ED03 ~ set C and guide V3 ~ set G; guide page citations (e.g. ED03 p036-041, p947-955, p998; V3 p004-p009, p997-1000) must be re-checked against docs/books PDFs via CROSSWALK.md before use.
- README merge rules: stack -> CLAUDE.md wins (RN/Expo means native Kotlin); safety/privacy/money/access -> stricter wins; suppliers -> set G names are the starting point, a measured benchmark can overturn, decision recorded; anything else -> record in plan/conflicts.md.

### Repository reality check (read-only ls/git cat-file) [code]
- Repo top level has the FIRST BUILD itself, not a clean new project: apps/{api, issuer, shim, web, worker}; db/{LOCK-ORDER.md, lint.mjs, migrate.mjs, migrations, rehearse.mjs, sql-helpers.mjs, test, test-migrations, testdb.mjs}; packages/{contracts, fixtures, policy, validators}; gate.config.json (phase "P007", base f31d81180242f0b54e2cc711bcba3a4958a53523, production paths incl. apps/api/src/, apps/issuer/src/, apps/shim/, apps/worker/src/, db/..., mobile/app.json, mobile/app/, mobile/src/, packages/contracts/src/, packages/fixtures/src/...); Makefile; scripts/; specs/; tests/; evidence/; e1_test_reports/; test_reports/; .emergent/; legacy/mobile; backend/; frontend/; mobile/ (app.json package "com.emergent.tribecampus.iqrp7l").
- All Appendix B commits exist in this repo: 1a2735b, 8cd6a0a, 2e02d2a, 39656e9, f31d811, 914f680 (git cat-file -t = commit). No git tags in this clone (legacy/tribe-21-final not present locally).
- So guide L351 ("In a new project there is no legacy app") and Appendix B ("The owner chose to build from zero in a new project. That repository remains a working reference.") do not match this checkout; CLAUDE.md sec 3 calls the old code "FastAPI and MongoDB in tribe-2-dec" and sec 10 step 4 moves only backend/, frontend/, mobile/, test_reports/ - it is silent on apps/, db/, packages/, gate.config.json, Makefile, scripts/, specs/, tests/, evidence/, e1_test_reports/, .emergent/, legacy/mobile.

### Container probe (read-only commands, 2026-12-08; label [probe])
- x86_64 (not aarch64); kernel 6.18.44-fc-v1362; Ubuntu 24.04.5 LTS; nproc 4; cgroup v1 with cpu.cfs_quota_us = -1 (no quota) and memory.limit_in_bytes unlimited; MemTotal 16,473,388 kB (about 16 GB); /dev/kvm absent; disk / 252G total, 60G available.
- Tools: node v22.23.5 default (/opt/node22), node v24.22.3 at /opt/node24; PostgreSQL 16.15 client on PATH and server binaries in /usr/lib/postgresql/16/bin (initdb, pg_ctl; not on PATH); ffmpeg 6.1.1; OpenJDK 21.0.13.1; Gradle 8.14.3 (Kotlin 2.0.21 embedded); docker present; Playwright Chromium 1243 in /opt/pw-browsers; NO Android SDK (ANDROID_HOME unset, no adb, no sdkmanager); kotlinc not on PATH.

---

# FINAL MAP

## 1. Rules: how the guide states and enforces the owner's rules; every difference from CLAUDE.md section 1

### 1.1 What the guide states [guide]
- **Golden rules, verbatim (2026-12-07), L32-45:** focus on four features; use both ChatGPT and Claude frameworks; edit the 100 phases, "each phase has at least A-to-Z pockets"; architecture at the level both frameworks suggest; timing does not matter, quality does; "Do not stop ever. Do not ask me any question."; the five golden rules (be sensitive to what is built; very small, perfect pockets; do not rush; do not stop under the guise of a question; ask at the visit); copy the rules into every memory and fork; "If our architecture is bad, just tell me. We will start from zero."; better than YouTube, Classplus, OnlyFans and Instagram at once; 100 pages with 26 or more buckets each; "An Android app is needed, nothing else for now, and maybe iOS [later]."
- **"How E3 applies them (D-122)", L47-58:** questions go to `VISIT-LIST.md` with a safe default and work continues; only a phase that truly needs the owner's own account, money, legal sign-off or real data waits, as a ready-to-sign sheet; the books' "restate and wait for my OK" (ED03 rule 1, V3 p997) is approved by E3 under delegation (golden rule 7), with restatements kept in the phase folder; at least 26 pockets per phase (52 for a two-feature phase); one pocket = one red-to-green step or one bounded deliverable with evidence; legacy Tribe 1-21 frozen, tagged and restorable; the 2 real Mongo accounts are never touched; nothing is deleted without a tested way back.
- **"Diamond rules", L62-133 (= DIAMOND-RULES.md, byte-identical):** the owner's 2026-12-07 "Tribe rules for Emergent" (same in substance as ED03 p017-018 and V3 p997-1000). Fixed stack: Next.js web, React Native app, one NestJS API, one worker, PostgreSQL, media outside the API. Rule 1: restate in 5-10 lines and wait for the owner's OK. Rule 2: tests before code, no exceptions, plus the five break tests. Rule 3: database rules (RLS on user, campus, work and money tables; idempotency on money, gift, order and upload actions; append-only payments, rights and recognition ticks; outbox; migrations with a tested rollback; indexes; pool). Rule 4: web and app rules. Rule 5: done means proven, and stop after 3 failures on the same point.
- **golden-rules.md (older index, not in the guide):** rules 1-8 (pockets; no rush; sensitivity; lightest; perfect; world-class bar met by measured evidence; full delegation, with "one pause" for a resource upgrade; canonical form: opaque IDs, UTC ISO-8601 times, normalised emails, integer money, one schema per resource, RFC 9457 errors, one config registry). Its enforcement section: pocket folders `mobile src/features/<pocket>/` and backend `modules/<module>/` with records "collections or tables, per decision D-01"; a pocket may read shared contracts but never edit them; a change to a shared contract is its own pocket with an impact list and a regression run; list files first; targeted edits; one git commit per pocket; additive `/api/v1/<module>/...` endpoints; "Do not trust" (E3 spot-checks the commit, paths, `contract check` = `[]` and evidence numbers); every new dependency needs a reason; lean context; YAGNI; "perfect" = all journeys pass, design review at least 16/20 with no P0 or P1, no console errors, security checklist done, every earlier pocket still green.

### 1.2 How the guide enforces them [guide]
- Visit list with a default for every item (Part 6), and ready-to-sign sheets for owner items, which block only the phase that needs them (no earlier than P100 unless stated).
- A tests-first gate enforced by machine (4.6, D-145, V-38, V-39): `gate.config.json` holds `{phase, base}` as each phase's first commit; a red-log ledger records the time, HEAD, dirty files and a per-file hash; `make verify` fails if a production file changed without a red log, or before its first one; the recorder refuses passing runs and runs that failed only on import or setup errors; the gate's own files are the root of trust. It caught the builder 4 times in P005-P006 (4.6); V-51 records it catching the builder "again, three times" in P006 (whether these overlap the 4 is not stated). A repeat breach means the pocket is redone (D-145, D-152).
- A 3-strikes tracker that writes the visit list (4.6, 7.4); a fix loop of at most 2 rounds, then the visit list (7.2 step 6).
- An independent e2e tester after every feature phase and at every gate (D-152, 7.1): at most 8 criteria per run, plus the seed facts and declared deviations.
- An evidence pack per feature (7.2 step 4); wave gates W1-W9 (7.3); report hygiene (label every number measured, inferred or guessed; redaction and secret scanners; fail on skipped, focused or quarantined tests); concurrency tests must prove the overlap happened.
- Every dispatch names the design and skill files to read (D-152, 7.5). No production deployment until the owner says so, and money only in sandbox (7.4).

### 1.3 Every difference from CLAUDE.md section 1 (CLAUDE.md wins unless noted)
| CLAUDE.md rule | Guide position | Difference |
|---|---|---|
| Naming: "Diamond Rules" = the owner's 14 rules (1.1) and their enforcement D1-D14 (1.2) | "Diamond rules" = the 2026-12-07 Emergent build rules (L62-133); "golden rules" = the 2026-12-07 quotes | The same name covers two different texts. CLAUDE.md section 0 ranks its own section 1 first. Most of the guide's Diamond text was absorbed into CLAUDE.md sections 4 and 5 (rules 1-5). |
| 1.1 preamble and section 3: "coded by Opus 5.5 everywhere"; print the model at session start | Builder is E3 on Emergent; no model rule | New in CLAUDE.md. |
| D1: the owner's 9 skills (spec-kit, test-driven-development, supabase-postgres-best-practices, vercel-react-best-practices, lean-context, grill-then-build, ship-safety-check, motion-films, agent-toolkit); vet every outside skill, library or repo (active in the last 6 months, commercial licence, open security issues, size and speed measured, at least 2 alternatives compared, install scripts read, recorded) | 3 skills (TDD, Supabase/Postgres, React performance; L76); the zip's `skills/` adds Expo engineering, design review, UI libraries, media and security (App. A); golden-rules: "every new dependency needs a reason" | The guide has no vetting procedure. Its Expo and React skills no longer apply to Android [inferred]. |
| D2-D4, D12: quality only; never close a pocket early; speed never justifies skipping a test, gate, review or measurement | Same spirit ("Timing doesn't matter"; never rush). golden-rules rule 7 allows "one pause at a clean checkpoint" for a resource upgrade. | CLAUDE.md has no planned pause (D13: never stop). |
| D5, D9, D14 plus section 2 Benchmark Law: rivals are YouTube (with Shorts) and Instagram (with Reels); 19 metrics; 3 phone tiers; 4 networks; at least 10 runs; Tribe must beat the best rival's median and not lose on p90; a loss is recorded, never hidden | Rivals in the owner's quote: YouTube, Classplus, OnlyFans, Instagram (L43). Absolute Q-blocks only: zero cross-account reads, zero duplicate debits, zero paid grants without evidence, first screen p95 under 1.5 s on a mid-range Android over 4G, start-up and stall rates (L426-431). No rival is ever measured. | CLAUDE.md adds relative, real-phone rival benchmarks. Its rival set leaves out Classplus and OnlyFans. The guide's absolute bars stay as additional limits [inferred]. |
| D6 and section 6: Galaxy Glass, native, with a blur budget | D-150 and D-153: Galaxy Glass with expo-blur, Skia and Reanimated; "no full-screen live blur" | Implementation and budget differ; see section 8, C16. |
| D7: 200 phases (NNN-A Build, NNN-B Prove) | 100 phases, at least 26 pockets each, 3,328 pockets; 9 wave gates are the only proof phases | Each guide phase gains a Prove phase (benchmark run, design gate, independent review, full regression on real devices). |
| D8: a pocket is one user-visible behaviour or engine capability, about 300 changed lines or fewer; it owns `apps/api/src/<module>/`, `apps/android/.../feature/<pocket>/`, `apps/web/app/<route>/`; it reads others only through `packages/contracts`; the full suite is green before and after, with both outputs in the report | A pocket is one red-to-green step or bounded deliverable (letters A-Z); golden-rules uses `mobile src/features/<pocket>/` and `modules/<module>/` (per D-01) and re-runs earlier pockets' saved checks by name | Size cap, folders and contract boundary are new; a full-suite baseline replaces selective re-runs. |
| D9, D10: read the pocket's spec, register entries and tests first; never clean up outside the pocket; a shared contract change gets its own pocket, tests and register note | Sensitive to what is built; legacy tag; never touch the 2 real accounts; nothing deleted without a tested way back | Consistent. CLAUDE.md adds the read-first step; the guide adds "tested way back" for deletions (keep it, as the stricter rule). |
| D11: budgets are hard limits, not targets | Must and Plan targets; a missed Plan target was accepted (V-50, D-148) | Stricter in CLAUDE.md. |
| D13: blockers go to `BLOCKERS.md`; owner-only items become `OWNER-ACTIONS.md` sheets; 3 failures of the same check stop the pocket; never end a session while an unblocked pocket exists; record every decision | Questions go to `VISIT-LIST.md`; the 3-strikes tracker writes `VISIT-LIST.md`; the fix loop stops after 2 rounds; ready-to-sign sheets | Different files and thresholds; CLAUDE.md's owner-only list (section 8) is longer and more exact. |
| Section 4 step 1: a pocket touching money, sign-in, permissions or deletion waits until the owner has seen its restatement (work continues elsewhere) | E3 approves every restatement under delegation (D-122); Diamond rule 1 said "wait for my OK" | CLAUDE.md sits between the two and is stricter than the guide for sensitive pockets. |
| D14: native Kotlin (Compose, Media3) in a Kotlin Multiplatform project; no React Native, Flutter or WebView screens; Baseline and Startup Profiles from the first release; Macrobenchmark on every hot path | React Native (Expo SDK ~58.1.1) at `/app/mobile`; "iOS later, from the same code" | Client stack replaced; iOS later from the KMP `shared/` code with Compose Multiplatform. |
| Section 0, order of truth: CLAUDE.md section 1 and the owner's messages, then the V3 book sets G and C, then the guide, then the V2 books, then skills; conflicts go in `plan/conflicts.md` | DIAMOND-RULES.md: "these rules win" over anything older; golden-rules.md: Diamond above golden; sources are ED03 and V3 in `sources/books/` | CLAUDE.md's order replaces the guide's. The guide is level 3. |
| Never-move lines (section 0): no adult or explicit content; no paid private chat or DMs; pilot 18+ only | Same, plus a fourth line: "no payment outside the app" (L149-153) | The guide's extra line is a stricter money rule. Keep it, subject to current Play policy (see section 8, C11). |

## 2. Product (Part 2, GUIDE.md L136-349) [guide]

### 2.1 Core value and lines that never move
- One Android app where Indian student creators earn in three ways on one shared engine. "Each sale is a promise the system proves." (L143-144)
  1. **Classes:** a recorded course or a live batch; the learner gets exactly what was promised.
  2. **Micro-drama:** vertical series with episodes of about 90 seconds; the first episodes are free, the rest open with a season pass or a single unlock.
  3. **Fan club:** monthly memberships, paid single videos and members' live.
- **Lines that never move (L149-153):** adults 18+ only; no adult or explicit content; no paid private chat and no DMs; no payment outside the app.
- **What counts as progress (ED03 p005, L155-159):** a learner finishes a course they paid for; a viewer finishes a season; a member stays a second month; a creator's statement matches their bank transfer.

### 2.2 Personas and roles (L161-167)
- **Guest:** opens a shared link and sees only an approved cover and summary (A01).
- **Learner, viewer or member** (adult, 18+): one account, one private Library and their receipts.
- **Creator:** one creator page across all three products. Creator mode, age, and permission to earn are three separate decisions.
- **Studio delegate** (teaching assistant or editor): a scoped, expiring assignment; never sees payouts (V3 S08).
- **Staff reviewer, finance or support:** reads only through an assigned case; every read is audited (G15, G16).
- **Owner (founder):** runs the founder checks on two phones and decides the gates.

### 2.3 Features (L169-284): all 111 ED03 features, each built once in the phase shown
- **Personas by family:**
  - A: everyone (guest, learner, viewer, member, creator);
  - B: creator (teacher, series maker, club creator);
  - C: buyer and creator (money);
  - D: teacher and learner;
  - E: viewer and series creator;
  - F: fan and club creator;
  - G: everyone, plus staff reviewers.
- **Counts:** A 12, B 15, C 15, D 24, E 11, F 10, G 24, for a total of 111 (counted in code).
- **Phases:**
  - 84 phases hold features; 27 of them hold two features each.
  - The phases with no feature are P001-P006 (foundation), P019, P029, P037, P046, P057, P066, P076, P086 and P099 (wave gates W1-W9), and P100 (launch).
- **The rows below are cut mechanically from the table:** ID | name: the first capability | phase.
  - Some names were already truncated in the guide itself: F-A08, F-A11, F-E11, F-F04, F-F06 and F-F10.

**Family A:**
- F-A01 | Guest discovery: Resolve a share token to a public preview as an anonymous visitor. | P027
- F-A02 | Sign-up and account recovery: Start and finish a sign-in through the approved issuer with PKCE. | P007
- F-A03 | Age and pilot eligibility: Read their own coarse eligibility status and allowed next steps. | P009
- F-A04 | Profile identity and handles: Claim and rename one handle with a conditional update. | P010
- F-A05 | Switching on professional mode: Turn the creator workspace on or off for their own account. | P011
- F-A06 | Public profile and privacy controls: Set an audience for each configurable profile field. | P010
- F-A07 | Home navigation and return paths: Resume the saved lesson question or episode from one strip above the tabs. | P036
- F-A08 | Search across creators, classes and: Search creators, classes and series by original text and reviewed spelling variants. | P087
- F-A09 | Private saves and collections: Save one reference to a visible creator, class, series or work. | P088
- F-A10 | Notifications and quiet hours: Set topic switches and quiet hours with an expected revision. | P036
- F-A11 | Accessibility and interface language: Store app language, caption languages, autoplay and reduced motion as separate | P089
- F-A12 | Limited data and offline use: Request one offline download after seeing its exact size in bytes. | P090

**Family B:**
- F-B01 | Creation menu and drafts: Create a private draft with a first revision from a shot list or blank. | P012
- F-B02 | Camera and recording permissions: Record or pick a clip and keep it private on their own device. | P091
- F-B03 | Photographs and carousels: Create a photo set and add frames that point to owned media assets. | P071
- F-B04 | Resumable media uploads: Reserve one upload for a draft and send bytes in resumable chunks. | P013
- F-B05 | Reels and short videos: Create a short from an authorised source revision with a start, end and crop. | P014
- F-B06 | Long vertical and horizontal video: Save a chapter map and close-up windows for their own video revision. | P035
- F-B07 | Media inspection and quarantine: Read a safe inspection status for their own upload. | P015
- F-B08 | Video conversion and packaging: See the preparation state of their own video and its checks. | P016
- F-B09 | Adaptive playback and orientation: Open one playback session for one edition they are allowed to watch. | P017
- F-B10 | Captions and transcripts: Create a caption track for a video in a chosen language. | P035
- F-B11 | Covers and discovery previews: Request a private cover candidate from a frame and crop for each placement. | P027
- F-B12 | Music permission and attribution: Declare a music use on a work revision for a named surface. | P059
- F-B13 | Scheduling and publishing: Schedule one release intent for an exact work revision and time. | P026
- F-B14 | Corrections, editions and deletion: Hide a work they have removal authority over. | P092
- F-B15 | Creator studio and audience insight: Read daily views, plays and unlocks for a work they own or co-manage. | P093

**Family C:**
- F-C01 | Permission to earn: Read their own earning decision for a channel: can draft, can sell, next step. | P020
- F-C02 | Price catalogue and quotes: Request a quote for an offer on their channel. | P020
- F-C03 | One-time sales and season passes: Buy a fixed pass or one-time bundle from a confirmed quote. | P060
- F-C04 | Checkout by channel: Create one pending order from an open quote. | P021
- F-C05 | Receipts and restoring purchases: Read their own receipts with amount, date and item. | P023
- F-C06 | Access grants and locked media: Request a short playback lease for an item they hold a right to. | P022
- F-C07 | Renewal, pause and cancellation: Read renewal state, access end and management route for their plan. | P069
- F-C08 | Creator money and payables: Read payables by month with gross, deductions, pool and own share. | P024
- F-C09 | Payout holds and disbursement: Read their own payouts, their states and masked destination from any device. | P047
- F-C10 | Refunds and affected rights: Open one refund case for chosen order lines of their own order. | P048
- F-C11 | Disputes and chargebacks: See their own disputes with deadline, stage and held amount. | P049
- F-C12 | Payment reconciliation: Run a scoped reconciliation for one provider, environment, merchant and currency interval. | P025
- F-C13 | Creator statements and fees: Read their own issued statement revisions for a month in INR. | P050
- F-C14 | Spending limits and voluntary pauses: Set, read and change their own monthly limit in INR. | P050
- F-C15 | Financial support and corrections: Open one case for a purchase in their own order history. | P049

**Family D:**
- F-D01 | Ask a peer to teach: Post an anonymous step request with one obstacle and a topic. | P094
- F-D02 | Instructor profiles and evidence: Compare two approved explanations of one problem version in a stable order. | P032
- F-D03 | Proposing and publishing a class: Save a class draft with versioned terms. | P031
- F-D04 | Curriculum and mobile micro-lessons: Read the outline of their enrolled class at one fixed curriculum version. | P033
- F-D05 | Batches and timetables: Preview a bounded weekly timetable without reserving anything. | P038
- F-D06 | Seat inventory and fair waitlists: Hold one seat per batch for a bounded time without a charge. | P039
- F-D07 | Free and paid enrolment: Create one enrolment for a class or batch from a seat hold or a current offer. | P034
- F-D08 | Reminders and calendar export: Choose packing and join reminders for each enrolled session. | P040
- F-D09 | Classroom equipment checks: Run a local task sample with no network media connection. | P040
- F-D10 | Small interactive classrooms: Enter the live room of a session they are enrolled in, as a listener. | P041
- F-D11 | Large broadcasts and the live stage: Start a passive viewing session for a live broadcast they hold a grant for. | P067
- F-D12 | Questions and hand-raising: Queue one private question per intent for the teaching team of a live session. | P042
- F-D13 | Screen sharing and a teaching board: Freeze a copy of the shared board and draw privately on it. | P042
- F-D14 | Live classroom moderation: Pause their own participation and keep a booked review owed to them. | P043
- F-D15 | Weak connections and rejoining: Resume a class visit after a drop and see what changed in words. | P043
- F-D16 | Recording choices and consent: Record their own choice to include or exclude voice, camera or screen. | P044
- F-D17 | Class replay and mobile chapters: Read a replay's chapters and play the approved edition they hold access to. | P044
- F-D18 | Teaching resources and downloads: Read the file list with sizes and a total before downloading. | P032
- F-D19 | Assignments and private submissions: Freeze an uploaded draft as a numbered attempt and receive a receipt. | P095
- F-D20 | Peer feedback and practice quizzes: Submit a first answer and receive one stable follow-up question. | P096
- F-D21 | Attendance and course completion: Read progress against the rules fixed at enrolment. | P045
- F-D22 | Office hours and short mentoring: Book one published slot for a named outcome. | P097
- F-D23 | Cancellations and make-up classes: Read their own remedy and what the cancellation left unfulfilled. | P051
- F-D24 | Class reviews and learning outcomes: Answer the delayed question and add a private improvement note. | P098

**Family E:**
- F-E01 | Creating a drama series: Create a private series from a title, a language and a premise. | P058
- F-E02 | Seasons, episodes and bonus material: Create seasons and add main, bonus, trailer or recap episodes to them. | P058
- F-E03 | Continue watching and next episode: Resume an unfinished episode from the last accepted checkpoint. | P062
- F-E04 | Release calendars and spoiler controls: Read upcoming releases with a safe label for a series. | P063
- F-E05 | Episode samples and paid boundaries: Read which episodes of a season are free and which are paid. | P061
- F-E06 | The series page and trailer: Open a public series page, signed in or as a guest, through the app or a share link. | P063
- F-E07 | The vertical episode player: Play an episode full-screen, swipe to the next one, and resume from the saved second. | P062
- F-E08 | Series review before release: Submit a series or an episode and see each check result and the written reasons. | P059
- F-E09 | The house series as the free hook: See the next scheduled house episode and its release time on Home. | P064
- F-E10 | From an episode to a class: Link their own episode to their own class, with an optional timestamp. | P064
- F-E11 | Series insight: completion and unlocks: Read daily starts, per-episode completion and drop-off for their own series. | P065

**Family F:**
- F-F01 | Creator memberships and tiers: Create a club and add tiers priced in ₹ per month. | P068
- F-F02 | Members-only creator channels: Create, hide and archive a channel in their own club. | P074
- F-F03 | The fan club page and joining: Read a public club page by handle or share link without an account. | P070
- F-F04 | Members-only posts and videos: Create a club post with text, photos or video and an audience of teaser, members or | P071
- F-F05 | Paid single videos: Buy one published video once at its current price and watch it in full. | P072
- F-F06 | Members' live: See scheduled lives on the club calendar and join by membership or a one-time | P073
- F-F07 | The benefits calendar: Set a promise as repeating items with due times. | P073
- F-F08 | Comments and creator broadcasts: Write and delete their own comments on content they can open. | P074
- F-F09 | Fan club content rules and review: Submit a club for review with a category and sample works. | P068
- F-F10 | Fan club insight: joins, churn and: Read daily numbers for their own club over any date range. | P075

**Family G:**
- F-G01 | Community rules in practice: Read the active rules edition and any past edition by locale. | P053
- F-G02 | Reporting and evidence: Save a report against a precise target and revision. | P054
- F-G03 | Urgent escalation and response: Mark their own report urgent and choose private updates. | P056
- F-G04 | Multilingual review and moderation: Declare languages, update language and quoted ranges on their own report. | P055
- F-G05 | Creator notices and appeals: Read notices about their own work with rule, edition and deadline. | P055
- F-G06 | Copyright and takedowns: Send a takedown without an account and get a receipt. | P077
- F-G07 | Impersonation and synthetic media: Declare synthetic edits against a specific cut revision. | P078
- F-G08 | Minors and exploitation response: Send a text-only concern with no login or age check. | P056
- F-G09 | Blocking across surfaces: Block one account from any surface using a reference bound to their own session. | P030
- F-G10 | Privacy choices and consent: Read the current decision and notice version for each optional purpose. | P030
- F-G11 | Access, export and correction: Request a scoped export of their own categories in JSON or CSV. | P080
- F-G12 | Deletion, retention and legal holds: Read an itemised deletion preview before confirming. | P080
- F-G13 | Account takeover response: Report a suspected takeover and freeze sensitive actions on their own account. | P081
- F-G14 | Device and session controls: List their own devices and sessions with coarse labels and a nickname. | P018
- F-G15 | Administrator and reviewer access: Read only the narrowed view of a case they are assigned, within an active grant. | P052
- F-G16 | Audit history and accountability: Read a private history of permitted changes to a resource they control. | P008
- F-G17 | Help centre and support tickets: Open one private ticket and read its status and public replies. | P053
- F-G18 | Measuring outcomes: Staff read mature cohort outcomes for a purpose they hold. | P082
- F-G19 | Experiments and emergency controls: Read the layout they are assigned, stable across sessions and devices. | P083
- F-G20 | High-traffic release readiness: Staff queue a practice run against an isolated fixture and read its verdict. | P084
- F-G21 | Incident communication and service: Read the current verified status note with no account. | P085
- F-G22 | Backup and recovery: Staff read backup coverage for the database, media, keys and config. | P085
- F-G23 | Release and regression checks: A reviewer files a finding against a journey with a reproduction reference. | P028
- F-G24 | Targeted harassment and ragging: File a harassment case against a batch, room or comment scope. | P079

### 2.4 Phases (L286-294)
- **P001, "Preview proof and a safe freeze (POC)":** proves NestJS, the worker, PostgreSQL, "the new Expo Android app", the media edge, FFmpeg and token-checked playback "in this pod" without disturbing anything built. It also freezes the legacy app. Specs: `P001/requirement.md` and `P001/journeys.md`.
  - CLAUDE.md section 10 step 8 changes this. P001-A means measuring the platform facts again yourself, with native Kotlin in place of Expo and the cloud container in place of the pod.
- **P002-P006, foundation spines:** monorepo and contracts; database; commands and jobs; test and evidence; Android shell.
  - P006 also carries Galaxy Glass as Section 2, pockets 2A-2Z (P006 heading at L1539).
- **P007-P099:** feature phases plus wave gates W1-W9, as in `ROADMAP-100.md`.
  - Each phase gets its own `P0NN/requirement.md` and `journeys.md` just before kickoff.
- **P100:** launch readiness, an Android release candidate, and the owner's go/no-go.
- **Under CLAUDE.md D7:** each phase becomes two, NNN-A (Build) and NNN-B (Prove).

### 2.5 UI/UX rules (L296-310)
- **Platforms:** "Android first: React Native (Expo)". CLAUDE.md replaces this with native Kotlin, Compose and Media3. Web (Next.js) is deferred (D-126); CLAUDE.md instead allows web pages only where a browser is required. iOS comes later "from the same code"; CLAUDE.md says from the KMP `shared/` code, not in phase one.
- **Five designed states on every screen:** loading, empty, ready, failed and access_changed. The words are the exact ones printed on the Product book's Screens pages. Nothing fails silently.
  - CLAUDE.md section 5 requires only loading, empty and failure. Keep all five, as the stricter rule.
- **Language:** English and Hindi. Fallback order is hi-IN, then hi, then en.
  - CLAUDE.md metric 16 requires 100% of strings in both languages.
- **Accessibility:** TalkBack labels, 48dp targets and font scaling.
  - CLAUDE.md metric 15 is stricter: full flows with TalkBack, 200% font size and WCAG 2.2 AA contrast.
- **Lightness:**
  - parallel fetches, never waterfalls;
  - heavy modules (player, editor, live room, charts) load on demand;
  - lists are virtualised (on Android, lazy lists with stable keys, per CLAUDE.md section 5).
- **Sign-out and account switch:** clear drafts, pending uploads, caches, signed links and push tokens. A second account on the same phone sees nothing of the first. CLAUDE.md section 5 says the same.
- **Prices:**
  - before payment, always state the total, the term, what is included and the remedy;
  - the unlock wall shows the price and the cheapest route.

### 2.6 Integrations (L312-322)
| Need | Guide choice now | Owner item | Under CLAUDE.md |
|---|---|---|---|
| Database | PostgreSQL, local in the pod for dev and tests | Supabase Mumbai, preview and prod (V-06) | Managed PostgreSQL with RLS (vendor open). Local or CI PostgreSQL for dev. The container has 16.15 [probe]. |
| API and worker hosting | Preview pod | Production near Mumbai (V-05) | No pod. Hosting is an owner-only account and spending item. |
| Identity | Local OIDC issuer double (PKCE, nonce); adapter for Supabase Auth, Google OIDC or Keycloak | V-07 | Kept (adapter plus double). |
| Media | Private resumable edge, FFmpeg HLS, token-checked delivery; adapter for Mux or Cloudflare Stream | V-08 | Kept: bytes go straight from the phone to private storage, adaptive streams, short-lived signed links. Player is Media3. |
| Live rooms | LiveKit (dev server or double) behind one adapter | V-09 | "A provider behind one adapter". Set G names LiveKit as the starting point [book]. |
| Payments | Sandbox and test doubles only; live adapter disabled; Play Billing for in-app digital goods later | V-10 | Razorpay, plus Google Play billing wherever Play policy requires it. Check the current Play policy first. Real money is owner-only. |
| Push | Expo notifications (dev) | none | Expo is excluded. Native push needs a decision (FCM likely) [inferred]. |
| Android build | Emergent Publish to Play Store (EAS: AAB and APK) | Play Developer account and package name (V-12) | Gradle release build with R8, shipped as an Android App Bundle. Publishing and the package name are owner-only. |

### 2.7 Edge cases (L324-338)
- **The books' five ways to break every promise:**
  - a second account on the same device;
  - a retry with the same Idempotency-Key;
  - a lost connection after the server acted;
  - an expired or revoked permission, refused at read time;
  - two actions racing (exactly one wins).
- **Also:** a row-security test with the real app role and a forged claim, and a migration up/down test. CLAUDE.md section 4 has the same 7 tests.
- **Money cases:**
  - a late capture after a seat hold expired opens a remedy and never takes another learner's seat;
  - a refund revokes only the right its own order line created;
  - a dispute holds the payable;
  - payouts come only from reconciled balances.

### 2.8 Seed data (L340-348)
- **Synthetic only** (ED03 p041). The standard fixture:
  - one creator;
  - one buyer;
  - a second buyer on the same device;
  - one expired session;
  - one staff reviewer.
- **Video and drama:** synthetic test clips. The house series "The 8:17" uses placeholder cuts until real episodes exist (V-16).
- **No real people and no real money.** CLAUDE.md section 7 agrees: test data only, with emails and phone numbers masked.

## 3. Architecture (Part 3, GUIDE.md L351-431; same text as try/ARCHITECTURE-VERDICT.md)
Status key: KEEP means unchanged under CLAUDE.md. CHANGED means CLAUDE.md alters it (the change is given). EMERGENT-ONLY means it does not apply here.

### 3.1 Adopted design: the books' architecture "adopted unchanged" (D-124, L358-381)
| # | Item [guide] | Status under CLAUDE.md |
|---|---|---|
| 1 | One NestJS API, one worker, one PostgreSQL, media outside the API. One transaction can hold a payment, a seat and its follow-up work (ED03 p036). No distributed coordination until it is measured. | KEEP. CLAUDE.md section 3 says the same: `apps/api`, `apps/worker` sharing the API's code, managed PostgreSQL. |
| 2 | PostgreSQL holds every business fact: forced RLS with the actor bound through transaction-local `set_config` (V3 p006); idempotency keys scoped by actor and operation, with a body hash (V3 p007); a transactional outbox with SKIP LOCKED workers that re-read before acting (ED03 p029); an append-only double-entry ledger in integer paise (ED03 p038); append-only grant history. | KEEP. CLAUDE.md section 5: RLS on and forced for user, creator, work and money tables; `SET LOCAL` only, matching transaction-local `set_config`; idempotency keys; payments, ledger entries, access grants and receipts append-only; outbox with re-read; indexes; pool. |
| 3 | One access function decides every paid play (ED03 p037, V3 p005): it checks publication, safety holds, age and a current grant covering the item, then issues short-lived leases. The client never decides. | KEEP. CLAUDE.md: "Playback uses short-lived signed links". |
| 4 | Media plane: resumable direct upload to a private edge, then quarantine, then conversion into immutable renditions, then conditional publish, then token-checked delivery (ED03 p039, V3 p008). | KEEP, with a CHANGED client: the player is Media3, and uploads run as background work that survives the app closing (CLAUDE.md section 5). Benchmark metric 8: a 60-second 1080p upload must resume after a drop. |
| 5 | Live: rent the transport (LiveKit) and own the door: room-scoped, role-scoped, short-lived credentials (ED03 p040, V3 p009). | KEEP the door rule. CHANGED wording: CLAUDE.md says "a provider behind one adapter", with no vendor fixed. Set G names LiveKit as the starting point; a benchmark can overturn it [book]. Metric 19 covers live-class join time and delay. |
| 6 | Promise modelling: work, edition, collection revision and placement; offer revision, quote, order line and source-bound grant (V3 p004). This is why one engine serves classes, series and clubs. | KEEP. |
| 7 | Release discipline: one switch per product, plus per-action switches (view, sale, renewal, restore); fail-closed gates; recovery rehearsed before the first paid class (V3 p019, p970, p996). | KEEP. P100 pocket Y opens switches only on the owner's explicit word, one product at a time: classes, then drama, then club (L19580). |

### 3.2 Legacy verdict (L383-398)
- **The table's four rows** (needs in the books against the legacy FastAPI + MongoDB app):
  - **No RLS:** "cannot meet the rule".
  - **No CHECK, FK or SKIP LOCKED:** "weak for a ledger".
  - **"Shared TypeScript contracts with the RN app":** the legacy app is a Python backend, "wrong stack".
  - **The three products were never built:** about 19.9k foundation lines and about 4.9k product lines, "nothing to keep".
- **Decision:**
  - build the engine from zero;
  - freeze the legacy app with the tag `legacy/tribe-21-final` (P001);
  - never touch the 2 real Mongo accounts;
  - make it restorable with one command;
  - keep its specs and lessons (safety policies, moderation states, Hindi copy, evidence discipline, test ideas).
- **CHANGED:** contracts are now OpenAPI in `packages/contracts`, with a generated TypeScript client for web and a generated Kotlin client for Android; never hand-written (CLAUDE.md section 3).
- **CHANGED:** the legacy mechanism is now `git mv` of `backend/`, `frontend/`, `mobile/` and `test_reports/` into `legacy/emergent-v1/` (CLAUDE.md section 10 step 4). Never build on or copy that code.
- **[code] This checkout also holds the first build's NestJS/PostgreSQL engine:** `apps/api`, `apps/issuer`, `apps/shim`, `apps/web`, `apps/worker`, plus `db/`, `packages/*` and `gate.config.json` at phase P007.
  - Neither the verdict nor CLAUDE.md says whether that code is reference-only or a base to build on.
  - CLAUDE.md section 3 names only "FastAPI and MongoDB in tribe-2-dec". A decision is needed (see C33).

### 3.3 Platform realities (L400-414)
1. **Preview pod:** legacy services under supervisor (FastAPI on :8001, CRA on :3000, Expo on :3001 from `/app/mobile`, MongoDB); Node 24 installed; PostgreSQL not installed; P001 is a non-destructive POC that then switches the preview with a tested rollback.
   - EMERGENT-ONLY. CHANGED to: Claude Code (Opus 5.5) in a cloud Linux container, plus GitHub Actions CI.
   - Container [probe]: x86_64, 4 vCPU, about 16 GB, Node 22 by default (Node 24 present), PostgreSQL 16.15 binaries, FFmpeg 6.1.1, JDK 21, Gradle 8.14.3, no Android SDK, no `/dev/kvm`.
2. **Deployment:** Emergent cannot deploy NestJS or a separate worker, but can publish the Android app through EAS. Production would run outside Emergent near Mumbai (Supabase Mumbai, plus AWS ap-south-1 or Google Cloud Mumbai), the owner's choice at a visit.
   - EMERGENT-ONLY framing. CHANGED to: hosting is a builder recommendation, but creating accounts and spending money are owner-only (CLAUDE.md section 8). The database is "managed PostgreSQL with row-level security".
3. **Paths** (D-125, D-126). CHANGED as follows:

   | Guide path | CLAUDE.md path |
   |---|---|
   | `/app/mobile` | `apps/android` (Kotlin Multiplatform: `shared/` for data, networking, storage and screen state; `androidApp/` for Compose UI, Media3, `baselineprofile` and `macrobenchmark`) |
   | `/app/apps/api` | `apps/api` |
   | `/app/apps/worker` | `apps/worker` |
   | `/app/packages/*` | `packages/contracts` (OpenAPI) |
   | `/app/db/migrations` | `db/migrations`, each with a tested `.down.sql` |
   | `/app/apps/web` (deferred) | `apps/web` (Next.js, only where a browser is required) |
   | none | new: `benchmarks/` |
4. **Outside providers** (identity issuer, video service, live rooms, payment provider, Google Play Billing): each behind an adapter, with a test double first; real accounts are owner items, never faked.
   - KEEP. It matches CLAUDE.md sections 3 and 8.

### 3.4 Target architecture (L416-431)
- **Diagram** [guide]:
  - Android app (Expo RN, `/app/mobile`) sends metadata to the NestJS API (`/app/apps/api`), which writes to PostgreSQL (RLS forced, ledger, outbox).
  - The API issues short leases.
  - The app sends bytes (resumable) to the private media edge (upload plus token-checked delivery).
  - The worker (`/app/apps/worker`) re-reads PostgreSQL. It runs inspection, transcode and captions; the payment adapters (sandbox) and payouts; and the live-room adapter (LiveKit) and notices.
- **CHANGED boxes:**
  - Android app becomes the native Kotlin app (`apps/android`: KMP `shared` plus Compose `androidApp`, Media3).
  - Paths become monorepo paths.
  - "LiveKit" becomes "live-room provider behind one adapter".
  - A web box (`apps/web`) exists only for browser-required pages.
  - The payment adapters become Razorpay plus Play Billing (sandbox until the owner signs).
  - The generated Kotlin and TypeScript clients come from `packages/contracts`.
- **Quality bars** (numeric Q-blocks per phase, measured, never claimed):
  - **Zero cross-account reads:** KEEP.
  - **Zero duplicate debits:** KEEP. Benchmark metric 18 also requires zero double charges under chaos tests.
  - **Zero paid grants without verified evidence:** KEEP.
  - **First screen p95 under 1.5 s on a mid-range Android over 4G:** CHANGED. It is measured on real phones in three tiers and must also beat both rivals (metrics 1-2). The guide's number came from Expo web in Chromium on the DevTools 4G preset (V-45).
  - **Start-up and stall rates computed from attempted plays:** KEEP. See metrics 3-5.

## 4. Platform playbook (Part 4, GUIDE.md L434-510): each measured fact, and whether it still applies
- **Preface (L436-437) [guide]:** every fact was measured in job `tribe-campus-1` (phases P001-P007) unless labelled otherwise. A new project must re-measure them in its own P001, and the new measurement wins.
- **Legend:**
  - APPLIES: platform-independent; keep it, but re-measure.
  - PARTLY: the lesson carries over, the numbers or paths do not.
  - EMERGENT-ONLY: pod, preview, Expo or EAS specific; it does not apply in a plain Linux cloud container with CI.
  - [probe]: from my read-only checks of this container on 2026-12-08.

| # | Fact [guide] | Status | Note for this container and CLAUDE.md |
|---|---|---|---|
| 4.1a | The CPU is aarch64. `nproc` shows 16, but the cgroup quota is 4 CPUs (`cpu.max` = `400000 100000`). Label every performance number with the quota. | PARTLY | Here: x86_64, nproc 4, cgroup v1 `cfs_quota_us` = -1 [probe]. Keep the rule: state the machine and quota with every number. CLAUDE.md: label emulator numbers "emulator"; device numbers come only from real phones. |
| 4.1b | 8 GiB memory limit | EMERGENT-ONLY | Here: about 16 GB, no cgroup limit [probe]. |
| 4.1c | Only `/app`, `/root` and `/data/db` survive a restart; apt installs, `/etc`, `/tmp` and hand-added supervisor confs are lost | PARTLY | Lesson: anything outside git may vanish between sessions, so make setup scripted and idempotent (environment setup script, CI) [inferred]. The paths are Emergent-only. |
| 4.1d | `/app` has about 9.8 GB; Expo plus NestJS plus Playwright is about 2 GB | EMERGENT-ONLY | Here: 60 GB free on `/` [probe]. The Android SDK and Gradle caches will be large [inferred]. |
| 4.2a | PostgreSQL 15 from Debian bookworm apt; data in `/app/.pgdata`; 127.0.0.1 only; scram | PARTLY | Here: PostgreSQL 16.15 binaries in `/usr/lib/postgresql/16/bin` [probe]. Keep loopback plus scram for dev. Match the managed production major version (needs a decision). |
| 4.2b | Run `sudo bash /app/scripts/pg-bootstrap.sh` first after any restart. It is idempotent, reinstalls packages, recreates the `postgres` OS user, and was proven from zero and after a simulated pod loss. | PARTLY | The idea of an idempotent local DB bootstrap carries over. The `/app` path and the "pod loss" are Emergent-only. CI uses a PostgreSQL service container [inferred]. |
| 4.2c | Roles: `owner_migrator` (DDL only); `app_user` (API); `app_worker` (worker); `app_guest` and `app_staff` reserved; `auth_admin` owns definer functions; `test_provisioner` for test and preview only. None is superuser or BYPASSRLS. | APPLIES | A managed provider's default roles (for example a service role with BYPASSRLS) must never be the app role [inferred]. CLAUDE.md section 5: test with the real app role. |
| 4.2d | Forced RLS hides rows even from the migrator, so a backfill inside a migration silently changes nothing. Backfills run as audited worker jobs (D-144). | APPLIES | This is PostgreSQL behaviour. |
| 4.2e | A disposable test database clones from a migrated template in about 29 ms | APPLIES (technique) | Re-measure here. |
| 4.3a | The preview ingress sends `/api/*` to :8001; supervisor program `backend` runs `uvicorn server:app` | EMERGENT-ONLY | |
| 4.3b | The shim: `backend/server.py` is an ASGI app with an aiohttp stream proxy. It runs pg-bootstrap and migrations, starts NestJS (:8002) and the worker only if `/health` is silent, supervises them with backoff, and stream-proxies `/api/*`. | EMERGENT-ONLY | Not needed. The repo still holds `apps/shim` and `backend/` [code]; CLAUDE.md section 10 step 4 moves `backend/` to `legacy/emergent-v1/`. |
| 4.3c | Recovery after a restart, child kill or PostgreSQL stop took under 2.2 s; the shim's own p95 was 49 ms | EMERGENT-ONLY | |
| 4.3d | Side ports are not reachable from outside; only the preview URL is | PARTLY | Phones cannot reach the cloud container either [inferred]. Device tests need a reachable staging API (an owner-only account) or a USB session on the owner's computer (CLAUDE.md section 2). |
| 4.3e | uvicorn's access log leaked emails, phone numbers and signed links into the backend log; turn it off or redact it | APPLIES (lesson) | Redact every access log (NestJS, proxy, CDN). CLAUDE.md section 5: no secrets in logs; section 7: mask emails and phones. |
| 4.3f | The preview edge sends its own CORS headers, so the API's allowlist only takes effect inside the pod | PARTLY | Re-check the production edge's CORS before any `apps/web` page ships (V-27). |
| 4.3g | Cold TLS to the edge adds about 150-200 ms; judge API latency on warm connections, because the Android client keeps connections open | PARTLY | The method carries over. Benchmark metric 18 (p95 and p99 at target load) and metric 1 (cold start) decide [inferred]. |
| 4.4a | The Expo preview serves one folder (`/app/mobile`, port 3001) | EMERGENT-ONLY | No Expo (D14). |
| 4.4b | `npx expo export --platform android` fails on arm64 (bundled `hermesc` is x86-64 only); use `--no-bytecode`; EAS compiles bytecode (V-19) | EMERGENT-ONLY | Hermes and React Native are not used. |
| 4.4c | Do not create or edit `eas.json`. `android.package` can never change after the first store build; decide it before P100 (V-12, V-21). | PARTLY | The package name's permanence APPLIES and is owner-only (CLAUDE.md section 8). `eas.json` is EMERGENT-ONLY. |
| 4.4d | No Android emulator (arm64, no `/dev/kvm`); phones cannot reach the pod | PARTLY | Here: x86_64 but no `/dev/kvm` and no Android SDK [probe], so no hardware-accelerated emulator in this container. CLAUDE.md: the emulator is used only for automated regression in CI (GitHub Actions) [inferred: needs a KVM-capable runner]. |
| 4.4e | The automated UI runner is Expo web in Chromium (Playwright) with an Android phone profile | EMERGENT-ONLY | Replace with native tests: Compose UI tests, JVM tests and emulator runs in CI [inferred]. |
| 4.4f | Native-only behaviour goes on the owner's real-phone checklist (hardware back, keyboard, permission dialogs, push, background media, WebRTC) | APPLIES (spirit) | Real devices only. CLAUDE.md section 2: `benchmarks/run_android.sh`, run by the owner or an approved device farm, across 3 phone tiers. |
| 4.4g | First screen 1.16 s on the DevTools 4G preset (2.68 s on Lighthouse Slow 4G); no-bytecode bundle 1.73 MiB | EMERGENT-ONLY | Replaced by metrics 1, 2 and 9 measured on real phones. |
| 4.5a | Emergent Object Storage is not a private media origin: sign 405, presign 404, multipart 405, delete 405, and a range request returns the full body | EMERGENT-ONLY (the fact) | Lesson APPLIES: verify presign, multipart, delete and range on any storage provider before adopting it. |
| 4.5b | Use a resumable (tus-style) edge outside the API with its own private storage; a provider (Mux or Cloudflare Stream) later (V-08) | APPLIES | |
| 4.5c | FFmpeg 5.1.9 packaged a 60 s vertical clip into AES-128 HLS with 2 renditions in a median of 13.1 s on the 4-CPU quota | PARTLY | Here: FFmpeg 6.1.1 on 4 vCPU x86_64 [probe]; re-measure. The rendition ladder needs review for metrics 5 and 12 (see D-138). |
| 4.5d | A token-checking edge gave 0 protected bytes on 500 refused requests (expired, foreign, missing, wrong-asset, forged) | APPLIES (test design) | Re-run on the new edge. |
| 4.5e | LiveKit server v1.13.11 runs on arm64 in the pod | PARTLY | The arm64 detail is moot here; re-measure if LiveKit is chosen. |
| 4.5f | LiveKit accepts tokens up to about 60 s past `exp`; revoking access must also remove the participant | APPLIES | Provider behaviour; re-verify on the chosen version. |
| 4.5g | Phones cannot reach the pod for WebRTC; device tests need a LiveKit Cloud sandbox (V-17) | APPLIES | The cloud container is not reachable either [inferred]. The sandbox account is owner-only. |
| 4.6a | P004 wrote code before tests, so a tests-first gate was built: `gate.config.json` (phase, base); a red-log ledger (time, HEAD, dirty files, hash per file); `make verify` fails on a production change without an earlier red log; the recorder refuses passing runs and import or setup failures; it caught the builder 4 times (`reference-glue/gate.mjs`, `redlog.mjs`) | APPLIES | Port it to Gradle and Kotlin plus TypeScript. CLAUDE.md section 4: code written before its test is deleted. The repo still has `gate.config.json` and a Makefile [code]. |
| 4.6b | Concurrency tests must prove the overlap happened (a barrier plus recorded transaction IDs), or they pass vacuously | APPLIES | |
| 4.6c | Report hygiene: label numbers measured, inferred or guessed; scan logs and evidence for redaction and secrets; fail on skipped, focused or quarantined tests; a 3-strikes tracker writes the visit list | APPLIES | The tracker writes `BLOCKERS.md` (CLAUDE.md D13). CLAUDE.md section 9 says "guessed is not done". |
| 4.6d | The design references existed but were not used; every phase brief must name the design and skill files (D-152) | APPLIES | |
| 4.6e | Per-IP rate limits punish campus NAT: limit per actor (300/min) with a per-IP ceiling (1200/min), on a sliding window or token bucket (D-143) | APPLIES | |
| 4.6f | A remote call with no timeout held a job until its lease expired; use a 10 s remote timeout (V-40) | APPLIES | |

## 5. Decisions D-122 to D-153
- **Source:** `memory/product/plan/02-decision-register.md` L1147-1320. D-122 to D-152 are byte-identical to GUIDE.md L515-676. D-153 is in the register only.
- **Status values:**
  - **VALID:** still valid under CLAUDE.md.
  - **SUPERSEDED:** superseded by CLAUDE.md.
  - **NEW DECISION:** needs a new decision, to be recorded in the new `plan/02-decision-register.md`.
  - **MIXED:** parts differ; each part's status is given.

| ID | Decision (condensed) [guide/register] | Status | Reason |
|---|---|---|---|
| D-122 | Golden rules restated: never stop for questions. Questions go to `try/VISIT-LIST.md` with defaults. E3 approves the books' "restate and wait for my OK" under delegation; restatements are kept in phase folders. | SUPERSEDED (spirit kept) | Never-stop holds (D13). The mechanism changes: `BLOCKERS.md`, `OWNER-ACTIONS.md`, `plan/conflicts.md`, `specs/<pocket>/spec.md`. Pockets touching money, sign-in, permissions or deletion wait until the owner has seen the restatement (section 4 step 1). |
| D-123 | Four features: the shared engine (accounts, creator page, video, paywall and ledger, payouts, live rooms), Classes, Micro-drama and Fan club, with Part G safety. The books park dating, gifts and leaderboards, houses, the 30-skill system, events, campus verification, auditions, internships, DMs and group chats, campus channels and articles (ED03 p998). D-111 to D-119 are superseded where they conflict. | VALID | Matches CLAUDE.md section 0 (three products on one engine). DMs are a never-move line in CLAUDE.md, so they are excluded, not merely parked (see C42). |
| D-124 | The books' architecture is adopted unchanged. The engine is built from zero: NestJS + worker + PostgreSQL + Expo RN. Legacy frozen (tag `legacy/tribe-21-final`); 2 real accounts never touched; P4c not resumed. | MIXED | The architecture is VALID. "Expo RN" is SUPERSEDED by native Kotlin (D14). The legacy mechanism is SUPERSEDED by `git mv` into `legacy/emergent-v1/` (section 10 step 4). The tag is absent in this clone [code]. |
| D-125 | Layout: `/app/apps/api`, `/app/apps/worker`, `/app/packages/*`, `/app/db/migrations`, RN app at `/app/mobile`, `/app/apps/web` deferred | SUPERSEDED | CLAUDE.md section 3 monorepo: `apps/android` (KMP), `apps/web`, `apps/api`, `apps/worker`, `packages/contracts`, `db/migrations`, `benchmarks/`. |
| D-126 | Android only: web deferred; every web screen is built first as an Android screen; guest links (A01) open the app; the minimal web share page is deferred (V-15) | NEW DECISION | CLAUDE.md: "Build web pages only where a browser is required". Decide which pages, for example A01 guest share for people without the app, G06 takedown without an account, G08 concern with no login, G21 status note with no account, and legal pages [inferred]. Publishing any public URL is owner-only. |
| D-127 | 100 phases: 6 foundation, 84 feature (27 with two features), 9 wave gates, 1 launch; 3,302 pockets, at least 26 per phase; verbatim R1-R5, nine tests, endpoints, tables, failure states and founder check; V3 units mapped | MIXED / NEW DECISION | Phase count SUPERSEDED by D7: 200 phases (NNN-A Build, NNN-B Prove). The pocket count is stale: the guide body has 3,328 pockets (28 two-part phases, because P006 gained Galaxy Glass 2A-2Z) [code count]. The verbatim per-phase content is VALID. Pocket size must meet D8 (about 300 lines). |
| D-128 | Order ED03 p947-955 with three V3 safety moves: G16 audit right after A02; product switches (V3 Step 06) in W2 through an audited operator command; G03 and G08 moved to W5 before any real learner (V3 p960, p010) | VALID | The stricter safety rule wins (section 0). Page refs to be re-checked against `docs/books` via CROSSWALK [inferred]. |
| D-129 | Reading record: E3 read ED03 Eng p001-062 and p941-1000, ED03 Product p001-018 and p055-062, V3 Eng p001-040 and p941-1000, V3 Mission p001-020, V3 T15; 111 packets and 180 units extracted to `try/digest/`; the builder reads every page of its phase's packets in pocket A | MIXED | VALID as a historical record. The rule "read your phase's pages before restating" stays (a section 7 exception, because the task names them). Sources move to `docs/books/gpt` and `docs/books/claude` plus CROSSWALK; `try/digest/` paths need re-pointing [inferred]. |
| D-130 | Every outside provider (identity, video, live, payment, Play Billing) sits behind an adapter with a test double first; real accounts are owner items (V-05 to V-13); the live money adapter stays disabled | VALID | Matches CLAUDE.md sections 3 and 8. |
| D-131 | P001 resource budget: aarch64, 4-CPU quota, 8 GiB; `/app`, `/root` and `/data/db` persist; budgets PG data at most 1 GB, engine `node_modules` at most 700 MB, Expo app at most 600 MB, media scratch at most 500 MB, `/app` free at least 3.5 GB; heavy jobs one at a time | NEW DECISION | Pod-specific. This container: x86_64, 4 vCPU, about 16 GB, 60 GB free [probe]. Re-measure in P001-A (section 10 step 8) and set new budgets, including Gradle and Android SDK. |
| D-132 | PostgreSQL 15.20 (bookworm apt), data in `/app/.pgdata`, loopback, scram-sha-256; `pg-bootstrap.sh` the only start; dev password in `/app/.pgdata-app.env` (0600, never printed); 16 or Supabase is a visit item | NEW DECISION | Emergent paths. The container has 16.15 [probe]. Choose a dev/CI major that matches managed production. The never-print-secrets part stays VALID. |
| D-133 | NestJS 11.2 on Node 24 with pg 8.23: `/health` 200, cold start 252-254 ms, RSS about 73-89 MB; request body limit 64 KB | MIXED | Versions and numbers must be re-measured (container default Node 22; Node 24 at `/opt/node24`) [probe]. The 64 KB body limit stays VALID as a rule [inferred]. |
| D-134 | Worker claim: `update ... where id = (select ... for update skip locked limit 1)`, which also reclaims expired leases; act = one transaction that re-reads `for update`, checks the lease holder, applies the effect; a stale lease is refused (2 workers x 100 jobs x 3 rounds, 0 duplicates) | VALID | Platform-independent PostgreSQL pattern. CLAUDE.md section 5 has the outbox and re-read. Re-measure. |
| D-135 | Preview routing rung 2: `/app/backend/server.py` shim hosts NestJS and the worker; rollback = restore one file from the tag; rung 3 (external) is production | SUPERSEDED | No Emergent preview. `backend/` moves to `legacy/emergent-v1/`. |
| D-136 | `livekit-server` v1.13.11 (arm64) in dev mode; Node SDK mints room-scoped, subscribe-only, short-lived tokens; LiveKit accepts tokens about 60 s past `exp`, so revocation must remove or downgrade the participant through the server API; devices cannot reach the server (V-17) | MIXED | The revocation rule is VALID. Provider and version need a NEW DECISION under D1 (two alternatives, evidence); set G's LiveKit is the starting point [book]. |
| D-137 | Emergent Object Storage is not the private origin; dev uses a self-run tus-style upload edge (5 of 5 resumes matched) and a token-checked playback edge (0 protected bytes on 500 refusals), outside the API, behind the media adapter; production origin is V-08 or V-18 (Tigris) | MIXED | The dev-edge design is VALID. The Emergent storage note is moot. The production origin is a NEW DECISION (an owner-only account). |
| D-138 | FFmpeg 5.1.9: AES-128 HLS, 2 renditions (1080x1920 at 5 Mbps, 540x960 at 1.2 Mbps, 4 s segments), median 13.1 s per 60 s clip on 4 CPUs; production keys per asset with unique IVs | MIXED | The per-asset key and unique-IV rule is VALID. Ladder and codec need a NEW DECISION against Benchmark Law metrics 5 (stalls on weak 4G at 1.5 Mbps) and 12 (data per 10 minutes) [inferred]. Re-measure on FFmpeg 6.1.1 [probe]. |
| D-139 | Playback token bound to subject, asset and expiry (60 s in the spike); checked on the master playlist, every variant, every segment and the key path; a refusal sends zero body bytes; the production subject is the device session | VALID | Matches "short-lived signed links". The Media3 client must refresh tokens mid-play [inferred]. |
| D-140 | Expo SDK ~58.1.1 (RN 0.88.1, React 19.3); `--no-bytecode` export in the pod; spike bundle 960,126 B (240,908 B gzipped) | SUPERSEDED | D14: native Kotlin, Compose, Media3; no React Native. |
| D-141 | Identity double: ES256 with ephemeral keys, PKCE S256 only (plain refused), one-time 60 s codes, nonce in `id_token`; replay and wrong verifier give 400; the real issuer is V-07 | VALID | Platform-independent test double. The Android client side (PKCE through a native OIDC library) is a new technical choice [inferred]. |
| D-142 | Payments: scripted TestConnector double (createIntent, verifyWebhook, fetchStatus, refund; per-run HMAC webhooks; raw evidence stored before projection); Razorpay test mode and Play Billing licence testing are visit items; no live keys | MIXED | The double is VALID. The provider set becomes Razorpay plus Play Billing "wherever Play policy requires it" (CLAUDE.md section 3), so the "no Razorpay for now" framing (V-10) is SUPERSEDED. Check current Play policy first. Test accounts are owner-only. |
| D-143 | Rulings on V-22 to V-28: warm connections are the meter for Q-1101; the test probe may stay on in preview; hoisting to `/app/node_modules`; per actor 300/min with a per-IP ceiling of 1200/min (P004); edge timeouts are not ours; CORS matters only for a browser; token bucket or sliding window (P004) | MIXED | V-24 and V-28 rules are VALID. The V-22 principle (production refuses test flags) is VALID. V-23, V-25 and V-26 are SUPERSEDED (Emergent; Benchmark Law metric 18). V-27 becomes a check before any web release. |
| D-144 | V-29: backfills never run in migrations, only as audited worker jobs (deterministic op key, small batches, re-read, explicit `app_worker` policy). V-30: session-epoch and "log out everywhere" go through one SECURITY DEFINER function (fixed `search_path`, bound actor, audit row). V-31: `test_provisioner` test-only, and P100 fails if it exists in production. | VALID | PostgreSQL facts, platform-independent. |
| D-145 | P004 process deviation (code before tests) accepted only because mutation runs turned the guards red (`try/P004/evidence/red-mutations.log`) and JRN-1301..1316 passed; from P005 a machine tests-first gate; a repeat breach means the pocket is redone | MIXED | The gate is VALID. The P004-style acceptance is SUPERSEDED by the stricter CLAUDE.md section 4: code written before its test is deleted and restarted from the test. |
| D-146 | V-32: audited sweep of expired idempotency keys (P005). V-33: per-actor header only until A02, then the actor comes from the validated session. V-34: health exempt from the limiter. V-35: measure the cgroup quota and re-measure any 4-CPU figure. V-36: test-only handlers and webhook secret in preview only; P100 asserts they are absent. | MIXED | V-32, V-33, V-34 and V-36 are VALID. V-35 is Emergent-only; generalise it to "every performance number names its machine". |
| D-147 | V-37: Expo web in Chromium is the automated runner; native-only checks go on the owner's real-phone checklist. V-38: per-file, per-pocket gate. V-39: base first. V-40: 10 s remote timeout. V-41: redaction allowlist. V-42: verbatim founder checks pasted from `digest/features/<ID>.md`. V-43 and V-44 accepted. | MIXED | V-37 is SUPERSEDED: native tests, the emulator only in CI, real phones for numbers (section 2). V-38 to V-44 are VALID; port the gate. V-42's source moves to `docs/books/claude` [inferred]. |
| D-148 | W0 foundation closed: E3's independent e2e (iteration_61) passed 8/8. V-45: DevTools 4G counts. V-46 accepted. V-48 to the visit packet. V-49: `tribe://` scheme. V-50: bundle meets its Must. The Home "campus feed" subtitle is replaced in A07 (P036). | SUPERSEDED | W0 was proven on the Expo/Emergent stack. Under CLAUDE.md, P001-P006 must be rebuilt (A) and proven (B) for native Kotlin and Benchmark Law. The `tribe://` scheme can be re-adopted as a NEW DECISION. |
| D-149 | P007 (A02): local OIDC issuer double (dev and preview only, refused in production builds) behind the issuer adapter until V-07; book routes `/v1/...` served as `/api/v1/...`; drafts in A02 test 3 proven with a probe row, re-run in B01 | MIXED | The issuer double is VALID. The `/api` prefix came from the Emergent ingress, so the route prefix is a NEW DECISION (contracts in `packages/contracts`) [inferred]. |
| D-150 | Galaxy Glass replaces DESIGN.md's paper/ink/ink-green and the "no purple" and "no gradients" rules. New phase P006G after P007: 10 directions scored on beauty, WCAG AA contrast on glass, fps and bundle cost; expo-blur (Android 12+ `dimezisBlurViewSdk31Plus`, factor 4, cropped areas only); Skia galaxy layer with a static fallback; 36 interactions on Reanimated 4, each under 300 ms; 60 fps and under 100 ms tap on a Rs10-15k phone; no full-screen live blur. | MIXED | The direction (Galaxy Glass, 10 directions, budgets) is VALID. The RN implementation is SUPERSEDED by CLAUDE.md section 6 (native blur only on Android 12+, at most 2 live blur layers, none over playing video on the budget tier, pre-rendered fallback, tier detection; scorecard in `design/scorecard.md`; owner override within 48 hours). Placement: the guide now folds it into P006 Section 2, before P007. |
| D-151 | Legacy slimming: `/app/frontend` is 546 MB, `/app/legacy/mobile` 2.7 MB, `/app/backend` about 5.8 MB, 21 doc folders. Plan: placeholder frontend, backend reduced to the shim, remove `legacy/mobile`, move memory to `memory/product/archive/`; all recoverable from the tag. | SUPERSEDED | CLAUDE.md section 10 step 4: `git mv` `backend/`, `frontend/`, `mobile/` and `test_reports/` into `legacy/emergent-v1/`. Gap: `legacy/mobile`, `e1_test_reports/`, `.emergent/` and the first-build `apps/`, `db/` and `packages/` are not covered [code]. |
| D-152 | E3 tightens checks: it reads every pocket-A restatement; an independent e2e tester runs after every feature phase; every dispatch names the design and skill files; a tests-first deviation means the pocket is redone | VALID | CLAUDE.md is stricter: an independent review per pocket (section 4 step 8), plus independent review and full real-device regression in every B phase. |
| D-153 | `try/GALAXY-GLASS.md` is the complete design bible: 10 Liquid Glass themes, all 36 micro-interactions, 36 Muse UI Lab components, 16 Sky altitude hex values plus galaxy tokens, both dashboard looks, the 17-tool stack and the Android-first recipe; two screenshots saved; every feature phase lists its Galaxy Glass elements and uses only its primitives; gates run a design sweep; DESIGN.md, tribe-design and ui-libraries marked superseded in part | MIXED | The content is VALID: CLAUDE.md section 6 names `GALAXY-GLASS.md` with the same counts. CLAUDE.md section 10 places the file at `memory/product/TRIBE-BUILD-GUIDE/GALAXY-GLASS.md`, not `try/`. The "17-tool stack" and recipe are probably Expo/RN tools and need a NEW DECISION for Compose [inferred; GALAXY-GLASS.md not read by this reader]. |

## 6. Visit list (GUIDE.md Part 6, L679-758, identical to try/VISIT-LIST.md)
- **Column "Owner-only":** whether CLAUDE.md section 8 puts the item on the owner-only list. That list covers:
  - creating any account, or entering any password, key or one-time code;
  - spending money or enabling a paid service;
  - real payments, payouts or refunds;
  - publishing to a store or any public URL, or changing repository visibility;
  - the final package name or bundle ID;
  - legal text;
  - deleting real data or anything irreversible.
- **Column "Relevant":** whether the question still needs an answer under CLAUDE.md.
- **The guide's no-entry marker** (owner account, money or legal) is on V-05, V-06, V-07, V-08, V-09, V-10, V-12, V-13, V-17 and V-18.

| ID | Question (condensed) | Default (guide) | Owner-only | Relevant | Note |
|---|---|---|---|---|---|
| V-01 | App name: Tribe or TRY? | Tribe in the app; TRY as the code name | no | no | Settled by CLAUDE.md section 0: "Tribe (the books call it TRY)". |
| V-02 | Four features (engine + Classes + Micro-drama + Fan club) correct? | Yes (D-123) | no | no | Settled by CLAUDE.md section 0. |
| V-03 | Keep the parked items parked (dating, gifts and leaderboards, houses, 30 skills, events, campus verification, DMs, articles)? | Parked, not deleted (ED03 p998) | no | no | Phase-one scope is fixed by CLAUDE.md section 0. DMs are a never-move exclusion, not parked (C42). |
| V-04 | Preview shows the new Android app from P006; legacy restorable by tag; 2 real accounts untouched? | Yes | no | no | No Emergent preview. Legacy is handled by `git mv` (section 10 step 4). |
| V-05 | Production hosting for the API and worker: AWS Mumbai or Google Cloud Mumbai? | Preview only; AWS Mumbai recommended | yes | yes | The builder recommends the technical option; the owner creates the account and pays. |
| V-06 | Supabase preview and production projects in Mumbai; keys in the secure form | Local PostgreSQL in the pod | yes | yes | CLAUDE.md says only "managed PostgreSQL"; the vendor is a builder choice, the account owner-only. |
| V-07 | Sign-in provider: Supabase Auth (phone OTP, Google), Google OIDC, or self-run Keycloak (the books' first choice)? | Local issuer double with an adapter | yes | yes | The technical choice is the builder's (section 8). The account and keys are owner-only. |
| V-08 | Video service: Mux, Cloudflare Stream (bake-off), or own FFmpeg? | Self-run edge + FFmpeg in dev, provider adapter | yes | yes | A paid service. The choice is decided by benchmark (set G suppliers first) [book]. |
| V-09 | Live rooms: LiveKit Cloud or self-hosted? | Dev LiveKit in the pod if P001 proves it, else a double | yes | yes | Account or paid service. Needed by P041 (D10). |
| V-10 | Payments: Play Billing for in-app digital goods; Razorpay later; "You said no Razorpay for now" | Sandbox and doubles only; live adapter disabled | yes | yes | Reframe: CLAUDE.md section 3 names Razorpay plus Play Billing where policy requires. Real money and merchant accounts are owner-only. |
| V-11 | Fee table: platform fee %, Professional fee, payout schedule | In `fee_schedules` data with the books' illustrative split; test values in P024 | no | yes | Not on the section 8 list, but it is a business and money choice: keep test values and ask at a visit [inferred]. Refund policy text is owner-only. |
| V-12 | Play Developer account and package name (e.g. `in.tribe.app`) | Not built; no release build before P100 | yes | yes | Account plus the final package name, both on section 8. |
| V-13 | Legal: grievance officer, privacy policy, terms, refund policy, creator terms | Drafts in P100 for the lawyer | yes | yes | Legal text is owner-only. |
| V-14 | AI Creator Studio: park it until the gates pass? | Parked (ED03 p998: no number, no build) | no | no | Outside phase-one scope (section 0). |
| V-15 | Minimal public web share page for A01 guest links: build after W9? | Deep links open the app; web page deferred | no | yes | Building it is technical. CLAUDE.md allows web where a browser is required, so it likely qualifies [inferred]. Publishing to a public URL is owner-only. |
| V-16 | The house series "The 8:17" (V3 R25-R30) needs real episodes: who makes them? | Synthetic test clips | no | yes | Not on the section 8 list, but only the owner can supply real content or people. |
| V-17 | LiveKit Cloud sandbox for device tests (phones cannot reach the pod: UDP 7882, TCP 7881) | In-pod server for server-side tests; device tests wait | yes | yes | Phones cannot reach the cloud container either [inferred]. Account and keys are owner-only. |
| V-18 | Tigris keys (S3: presign, multipart, delete) for the private origin, or Mux/Cloudflare (V-08)? | Self-run edge with disk storage in the pod | yes | yes | Reframe: the Tigris bucket belonged to Emergent's secret inventory. The private-origin choice is still needed. |
| V-19 | OK that in-pod checks use `expo export --no-bytecode` (hermesc is x86-64 only)? | Yes | no | no | No Hermes or React Native (D14). |
| V-20 | Keep PostgreSQL 15.20 for preview (16 needs PGDG)? | 15 | no | no | Replaced by a builder decision to match the managed production major (container has 16.15 [probe]). |
| V-21 | Keep package `com.emergent.tribecampus.iqrp7l` or choose your own before the first build? | Keep until decided; no store build before P100 | yes | yes | Final package name, section 8. Still in `mobile/app.json` [code]. |
| V-22 | Keep the test-only validation probe (`API_ENABLE_TEST_PROBE=1`) on in preview? | (ruled D-143: yes) | no | no | Emergent preview. Keep the principle: production refuses test flags. |
| V-23 | npm workspace hoisting to `/app/node_modules` OK? | (ruled: accepted) | no | no | Emergent layout. |
| V-24 | 300/min per client IP right for preview, given campus NAT? | (ruled: per actor 300/min, per-IP ceiling 1200/min) | no | no | The rule carries forward as a technical decision. |
| V-25 | Preview edge timed out 47 of 330 requests at 16-way concurrency; the API had none | (ruled: in-pod meters) | no | no | Emergent edge. |
| V-26 | Q-1101 meter: warm (142-155 ms) or cold (310-348 ms) p95 at 50 concurrent? | (ruled: warm) | no | no | Benchmark Law metric 18 replaces it. |
| V-27 | Preview edge overrides CORS (preflight 204, `*`) | (ruled: re-check when web is built) | no | no | Becomes a pre-release check for `apps/web`, not an owner question. |
| V-28 | Fixed 60 s window allows about 2 x 300 at a boundary: switch to a sliding window? | (ruled: token bucket or sliding window) | no | no | The rule carries forward. |
| V-29 | Backfills under FORCE RLS: run them as audited worker jobs, never through a blanket migrator policy? | (ruled D-144) | no | no | The rule carries forward. |
| V-30 | `session_epoch` cannot advance through the row policy; use one trusted server function? | (ruled D-144) | no | no | The rule carries forward. |
| V-31 | Keep the `test_provisioner` role (LOGIN, CREATEDB, `pg_signal_backend`) in preview only? | (ruled D-144) | no | no | The rule carries forward: never in production. |
| V-32 | Expired idempotency keys pile up: add an audited sweep job? | (ruled D-146: built in P005) | no | no | The rule carries forward. |
| V-33 | Per-actor limiter key can be rotated (Authorization hash or `x-probe-actor`) | (ruled: OK until A02) | no | no | The rule carries forward: the actor comes from the validated session. |
| V-34 | `/api/health` exempt from the rate limit (JRN-1106 moved to `/api/openapi.json`)? | (ruled: accepted) | no | no | |
| V-35 | Q-1302 says a 4-CPU pod; 16 visible; 1235 jobs/s with 2 workers | (corrected: it was a 4-CPU quota) | no | no | Emergent measurement. |
| V-36 | Preview-only probe outbox handlers and test webhook secret (`/app/.run/probe-webhook.secret`) | (ruled: preview only; P100 asserts absence) | no | no | The rule carries forward. |
| V-37 | UI runner = Expo web in Chromium (Playwright 1.65.2, 390x844 profile); no emulator possible | Expo web + Chromium | no | no | SUPERSEDED: native tests, the emulator in CI, real phones for numbers. |
| V-38 | Tests-first gate per file, per pocket; `gate.mjs` and `redlog.mjs` as the root of trust | per file | no | no | Ruled. Port the design to the new stack (technical). |
| V-39 | Each phase sets `phase` and `base` in `gate.config.json` first | (ruled: yes) | no | no | Carries forward with the gate. |
| V-40 | Remote calls time out after 10 s (`OUTBOX_REMOTE_TIMEOUT_MS`) | 10 s | no | no | Carries forward. |
| V-41 | Redaction scanner skips P002-P004 evidence and red logs (planted fakes) | (ruled: explicit allowlist only) | no | no | Carries forward. |
| V-42 | Founder-check columns rebuilt from flattened text by heuristic; some cells (A05, B01) mixed | (ruled: generator advisory; E3 pastes verbatim) | no | yes | Still relevant technically: read founder checks from the set C PDFs by page range [inferred]. |
| V-43 | Workers sweep expired keys at start and hourly (batch 500); `ops.js sweep-keys` | hourly | no | no | Carries forward. |
| V-44 | Only session expiry is real; grant, consent and staff access helpers are tested on in-memory stand-ins | (ruled: accepted) | no | no | They plug in during their phases. |
| V-45 | Which "4G" counts for Q-1502: DevTools 4G (1.16 s) or Lighthouse Slow 4G (2.68 s)? | DevTools 4G preset | no | no | Benchmark Law section 2 defines the networks (Wi-Fi, good 4G, weak 4G at 1.5 Mbps/300 ms/1% loss, 3G-like). |
| V-46 | Web preview session in `sessionStorage`; Android in `expo-secure-store`; check SecureStore on a device | (ruled: accepted) | no | no | Native keystore storage is a new technical choice [inferred]. |
| V-47 | Draft text kept in memory only; an encrypted on-device draft store needed if drafts must survive a restart | none given | no | yes | An open technical choice for the native app (keystore-wrapped key). No ruling was recorded [guide]. |
| V-48 | Owner's real-phone checklist for the shell in Expo Go (TalkBack, max font, hardware back, airplane mode, `tribe://item/n-7`, Hindi) | checklist | no | yes | Reframe for the native APK. It needs the owner's phones or an approved device farm (section 2). |
| V-49 | Deep-link scheme changed from `mobile` to `tribe` (`tribe://item/<id>`) | `tribe` | no | no | A technical re-decision for the native app (App Links plus scheme) [inferred]. |
| V-50 | RN bundle 1.73 MiB: Must at most 2.5 MB met, Plan at most 1.5 MB missed | none given | no | no | Metric 9 (download and installed size against rivals) replaces it. |
| V-51 | The P006 gate caught the builder 3 times; three gate rules refined | none given | no | no | Historical record; the lessons are kept. |
| V-52 | Galaxy Glass: does the owner want to choose among the 10 directions? | E3 picks by score; owner can override | no | no | Settled by CLAUDE.md section 6: the builder picks; the owner may override within 48 hours. |
| V-53 | Press Save to GitHub before the legacy slimming | Slimming waits; the tag keeps everything | no | no | The repo is already on GitHub; section 10 step 4 replaces the slimming. |

## 7. Operating method: Part 7 (GUIDE.md L761-835) against the CLAUDE.md section 4 Spec Kit flow

### 7.1 Roles
- **Guide 7.1:**
  - **Owner:** decides the gates and answers the visit list at visits; never stop work to ask them.
  - **Orchestrator (E3 or equivalent):** writes `requirement.md` and `journeys.md` before kickoff; dispatches the builder; reads every restatement; verifies claims with its own commands; runs an independent e2e tester after every feature phase and at every gate; records decisions.
  - **Builder:** codes one pocket at a time, tests first.
  - **Tester:** runs the journeys independently, at most 8 criteria per run, plus the seed facts and declared deviations.
- **CLAUDE.md:**
  - The builder is Claude Code on Opus 5.5 (section 3).
  - The independent reviewer is "a subagent, or a second model, that did not write the code" and tries to break the diff against the spec, per pocket (section 4 step 8).
  - The owner signs the release gate sheet (section 2), does the owner-only actions (section 8), runs device benchmarks or approves a device farm (section 2), and may override the design pick within 48 hours (section 6).
  - Every decision is recorded by the builder (section 8).
- **KEEP:** the four roles. The orchestrator verifies the builder's claims with its own commands. The tester's 8-criteria limit and journey IDs (JRN-xxxx) stay as tester practice [inferred].
- **CHANGE:**
  - Review is per pocket, not only per phase.
  - Restatements of money, sign-in, permission and deletion pockets go to the owner, not only to E3.

### 7.2 One phase, step by step: guide against CLAUDE.md
| Guide 7.2 step | CLAUDE.md section 4 equivalent | Difference and what to keep |
|---|---|---|
| 1. Set the phase base: the first commit sets `gate.config.json` to `{phase, base}` | Full suite green before you start (baseline) and after (D8) | Keep both: the phase base feeds the tests-first gate; the baseline run goes in every pocket report. |
| 2. Pocket A: read every page of the phase's ED03 packets (8 pages each, Eng and Product) plus mapped V3 units and steps; write `restatement.md` in 5-10 lines; the orchestrator approves | Step 1 Restate: `specs/<pocket>/spec.md` with what a person can do, numbered requirements, out of scope, how success is measured, assumptions; money, sign-in, permission and deletion pockets are posted for the owner and wait while work continues elsewhere | The spec is per pocket and richer. Keep the guide's rule to read every page first (now set G units, then set C via CROSSWALK, per `docs/books/README.md` [book]). The approval path changes. |
| (not in the guide) | Step 2 Plan: tables, endpoints (one OpenAPI contract per operation), screens, exact files. Step 3 Tasks: `- [ ] T001 [P] [US1] action with the exact file path` | New in CLAUDE.md. golden-rules.md had a similar rule: list the files before starting. |
| 3. Pockets B-Z: each behaviour is RED (intended assertion fails, logged), then GREEN (smallest code), then the full suite; a two-feature phase does 1A-1Z before 2A-2Z | Step 4 failing tests first (run them, show them failing); step 5 smallest code (show it passing); step 6 clean up with tests green; step 7 converge (compare code with spec and plan, append tasks, repeat from step 4) | The same TDD core. CLAUDE.md adds explicit clean-up and convergence loops. Keep the 1A-1Z then 2A-2Z ordering. |
| 4. Evidence pack per feature: `evidence/<id>/{scope.md, contract.diff, red.log, green.log, restore.md, device.md}` plus screenshots of every failure state | Section 9 pocket report (under 15 lines): what changed; exact commands and results, including baseline and after; benchmark changes; claims labelled measured, inferred or guessed; next pocket | Keep both: the evidence pack is the proof store and the report is the summary [inferred]. Guessed means not done. |
| 5. Handback: pockets done, blocked or N/A with evidence paths; measured Q numbers; decisions and visit items; `git log -1` and `git status` | Section 9 reports; `HANDOFF.md` at session end (where things stand, exact next pocket, blockers, owner actions waiting) | Keep the handback content. Visit items become `BLOCKERS.md` and `OWNER-ACTIONS.md` entries. |
| 6. The orchestrator verifies claims and runs the independent tester; the fix loop runs at most 2 rounds, then the visit list | Step 8 independent review per pocket; D13: the same check failing 3 times stops that pocket (written in `BLOCKERS.md`) | CLAUDE.md's 3-strikes rule wins over the 2-round loop (C25). |
| 7. Update STATUS and HANDOFF; start the next phase only when its "Build after" features are proven | NNN-B Prove phase after every NNN-A (benchmark run, design gate, independent review, real-device regression; no new features); "Never skip a B phase" (section 10 step 9) | Keep the "Build after" dependency rule. Add the B phase between every pair of phases. |

### 7.3 Gates
- **Guide 7.3: waves W1-W9 each end with a gate phase that does all of the following:**
  - freezes the wave;
  - re-runs every suite and the migration chains;
  - checks the RLS inventory and the pool-of-one drill;
  - runs the V3 weekly review drills;
  - runs the ED03 gate on two phones;
  - re-runs the second-account, lost-connection and race sweeps (races 50 times);
  - checks performance, accessibility, copy and security;
  - drills the switches;
  - runs a restore drill;
  - runs the independent tester;
  - writes the decision record (V3 p996);
  - prepares the owner visit packet;
  - tags `wave-N-gate`.
- **CLAUDE.md B-phase gates:**
  - no metric regresses more than 5% against the previous B phase;
  - every metric the phase owns beats both rivals, or the gap gets a numbered plan in the register, assigned to a later phase;
  - the gate sheet goes in `gates/<phase>.md`.
- **CLAUDE.md before any public release:**
  - every comparable metric beats both rivals on the budget phone;
  - the owner signs.
- **KEEP:** every wave-gate drill, as extra steps inside the B phases of P019, P029, P037, P046, P057, P066, P076, P086 and P099 [inferred].
- **CHANGE:** "two phones" becomes three tiers on real devices (section 2).

### 7.4 Stop rules
- **Guide 7.4:**
  - 3 failures on the same point: stop that pocket, record the blocker in `VISIT-LIST.md`, continue with the next independent pocket;
  - never say done without command output;
  - no production deployment until the owner says so;
  - money moves only in sandbox.
- **CLAUDE.md:** the same, with `BLOCKERS.md` in place of `VISIT-LIST.md` (D13, section 9).
  - Publishing, real money and accounts are owner-only (section 8).
  - Never end a session while an unblocked pocket exists.
- **KEEP:** the 3-strikes rule, verbatim in substance.

### 7.5 Dispatch template
- **Change the first line** from "This is an Expo (React Native, Android-first) app on a NestJS + worker + PostgreSQL engine" to the native Kotlin (Compose, Media3, KMP) app on NestJS + worker + PostgreSQL.
- **Keep the read-first list:** GUIDE Part 1; `phases/Pnnn.md`; `requirement.md` and `journeys.md`; the book pages; the Galaxy Glass rules; the named skills. CLAUDE.md section 7 still asks for minimal reads beyond that.
- **Keep the key rules:**
  - tests first (the gate enforces it);
  - forced RLS;
  - Idempotency-Key;
  - outbox;
  - migrations with rollback;
  - five screen states with en/hi words;
  - second-account purge;
  - media never through the API.
- **Keep the tester's journey IDs and the handback.**
- **Add from CLAUDE.md:**
  - the D8 pocket limits;
  - a contracts-only boundary;
  - Baseline Profiles and Macrobenchmark;
  - Benchmark Law;
  - `BLOCKERS.md` and `OWNER-ACTIONS.md`;
  - an independent reviewer per pocket.
- **"Do not start the next phase"** (builder handback) is compatible with "never stop" at the session level, because the orchestrator continues [inferred].

### 7.6 What to keep from Part 7 (summary)
- **The tests-first gate, enforced by machine:** `gate.config.json`, red-log ledger, `make verify`, refusal of passing or import-error red logs, root-of-trust exemption. Port it to Gradle and TypeScript. CLAUDE.md adds: code written before its test is deleted.
- **The 3-strikes rule.**
- **The roles:** owner, orchestrator, builder, independent tester or reviewer.
- **Evidence packs and screenshots of every failure state.**
- **Concurrency tests that prove the overlap.**
- **Fail on skipped, focused or quarantined tests.**
- **Redaction and secret scans of logs and evidence.**
- **Wave-gate drills:** RLS inventory, pool-of-one, race sweeps 50 times, restore, switches.
- **Verbatim founder checks.**
- **The "Build after" dependency rule.**
- **Every brief names its design and skill files.**

## 8. Conflicts (guide says / CLAUDE.md says / which wins by the order of truth)
- **Order of truth (CLAUDE.md section 0):**
  1. CLAUDE.md section 1 and the owner's messages in this session;
  2. the V3 book sets G and C (`docs/books`);
  3. the guide and `GALAXY-GLASS.md`;
  4. the V2 books and older files;
  5. skills.
- **Two extra rules apply:**
  - "Where the guide assumes Emergent, Expo, FastAPI or MongoDB, this file wins."
  - In book disagreements, the stricter safety or money rule wins (`docs/books/README.md`).

| ID | Guide says | CLAUDE.md says | Wins |
|---|---|---|---|
| C1 | Android app = React Native (Expo SDK ~58.1.1) at `/app/mobile` (L297, L407-411, L418, D-124, D-140, 7.5) | Native Kotlin: Compose UI, Media3 video, Kotlin Multiplatform `apps/android` (`shared/`, `androidApp/`); no RN, Flutter or WebView screens; Baseline and Startup Profiles; Macrobenchmark (D14, section 3) | CLAUDE.md: level 1 (D14, owner rule 14) and the section 0 Expo override |
| C2 | Builder = E3 on the Emergent pod: preview URL, `/api` shim (D-135), EAS Publish, "this pod" | Claude Code with Opus 5.5 on GitHub `tribe-2-dec`, branch `tribe` (section 3), with CI; old Emergent code reference only | CLAUDE.md (section 0 Emergent override) |
| C3 | Paths `/app/apps/api`, `/app/apps/worker`, `/app/packages/*`, `/app/db/migrations`, `/app/mobile`, `/app/apps/web` (D-125) | `apps/android`, `apps/web`, `apps/api`, `apps/worker`, `packages/contracts` (OpenAPI; generated TS and Kotlin clients, never hand-written), `db/migrations` with tested `.down.sql`, `benchmarks/` | CLAUDE.md |
| C4 | 100 phases, at least 26 pockets each; 9 wave gates are the only proof phases (L2, D-127, 7.3) | 200 phases: each guide phase becomes NNN-A Build plus NNN-B Prove (D7) | CLAUDE.md (owner rule 7, verbatim) |
| C5 | Pocket = one red-to-green step or bounded deliverable, letters A-Z (L53-54); golden-rules.md: `mobile src/features/<pocket>/`, `modules/<module>/` with records per D-01 | Pocket = one behaviour or capability, about 300 changed lines or fewer; owns its `apps/...` folders and migrations; reads others only through `packages/contracts`; full-suite baseline and after run (D8) | CLAUDE.md |
| C6 | DIAMOND-RULES.md rule 1 (owner, 2026-12-07): "Wait for my OK". Guide D-122: E3 approves every restatement under delegation; golden quote "Do not ask me any question". | Section 4 step 1: the spec goes in `specs/<pocket>/spec.md`. Money, sign-in, permission and deletion pockets are posted for the owner and wait until the owner has seen them, while other pockets continue. | CLAUDE.md: the newest owner master prompt, and stricter than the guide for sensitive pockets. Posting is not stopping, so it fits "never stop". |
| C7 | Questions and 3-strike blockers go to `VISIT-LIST.md` (D-122, 4.6, 7.4); fix loop of at most 2 rounds | `BLOCKERS.md` (what is needed and why), `OWNER-ACTIONS.md` (ready-to-sign sheets), `plan/conflicts.md`, root `plan/02-decision-register.md`; 3 failures of the same check stop the pocket | CLAUDE.md (D13, section 8) |
| C8 | Owner quote: better than "YouTube, Classplus, OnlyFans, and Instagram at once" (L43) | Rivals benchmarked: YouTube (with Shorts) and Instagram (with Reels) only (rules 5 and 14, section 2) | CLAUDE.md for benchmark scope (the owner's newer words). Record the change; Classplus and OnlyFans are not benchmarked. |
| C9 | Absolute Q-blocks; first screen p95 under 1.5 s on a mid-range Android over 4G, measured on Expo web plus the DevTools 4G preset (L426-431, V-45, D-148) | Benchmark Law: real phones in 3 tiers, 4 network profiles, at least 10 runs, median and p90 against the best rival, 19 metrics, hard budgets | CLAUDE.md. The guide's absolute bars can stay as extra floors [inferred]. |
| C10 | UI runner = Expo web in Chromium; native checks on the owner's real-phone checklist via Expo Go or an internal APK (V-37, D-147) | Emulator only for CI regression; device numbers only from real phones (`benchmarks/run_android.sh`, by the owner or an approved device farm); emulator numbers labelled | CLAUDE.md |
| C11 | Payments: "You said no Razorpay for now"; Play Billing for digital goods; sandbox only (V-10, D-142). Never-move line "no payment outside the app" (L153). | Razorpay plus Google Play billing wherever Play policy requires it; check the current Play policy before payment work (section 3); real money owner-only (section 8) | CLAUDE.md for the provider set (level 1, and set G names Razorpay [book]). Keep the guide's "no payment outside the app" as the stricter money rule until the Play policy check is recorded. |
| C12 | Web deferred entirely; minimal share page only after P100 (D-126, V-15) | `apps/web` Next.js "only where a browser is required" (sections 3 and 10) | CLAUDE.md. Needs a decision listing the browser-required pages (A01, G06, G08, G21, legal) [inferred]. |
| C13 | Legacy frozen by tag `legacy/tribe-21-final`; slimming plan (D-151); shim keeps `backend/server.py` alive (D-135); "In a new project there is no legacy app" (L351) | `git mv` `backend/`, `frontend/`, `mobile/` and `test_reports/` into `legacy/emergent-v1/`; never build on or copy that code; carry over lessons (Part 4) only (sections 3 and 10) | CLAUDE.md |
| C14 | Push = Expo notifications (dev) (L321) | No Expo (D14); push tokens are cleared on sign-out (section 5) | CLAUDE.md. A native push choice is needed (FCM likely) [inferred]. |
| C15 | Android build = Emergent Publish (EAS: AAB and APK) (L322) | Release builds use R8 and ship as an Android App Bundle; publishing is owner-only | CLAUDE.md |
| C16 | Galaxy Glass via expo-blur (`dimezisBlurViewSdk31Plus`), Skia shaders, Reanimated 4 (each interaction under 300 ms); "no full-screen live blur"; scored on beauty, WCAG AA contrast on glass, fps and bundle cost; owner may override at a visit (D-150, V-52) | Native: live blur only on Android 12 and later; at most 2 live blur layers; none over playing video on the budget tier; pre-rendered fallback; tier detection with automatic step-down. 10 directions as real screens (feed, player, class page, club page, paywall), scored in `design/scorecard.md` (readability, 60 fps on the budget phone, tap under 100 ms, Hindi and English, dark and light, beauty). Owner may override within 48 hours. | CLAUDE.md. Keep the guide's WCAG-AA-on-glass and size-cost criteria as stricter additions. |
| C17 | DIAMOND-RULES.md: "Read this file FIRST... these rules win" over anything older; golden-rules.md: Diamond above golden; the guide calls the Emergent build rules "Diamond rules" | CLAUDE.md section 1 is the "Diamond Rules" (the owner's 14 rules plus D1-D14) and ranks first; sources are the V3 sets G and C in `docs/books` | CLAUDE.md. Name collision: in the new maps, "Diamond Rules" means CLAUDE.md section 1 only. |
| C18 | The owner's earlier Diamond text: "Stack is fixed: Next.js (TypeScript) web, React Native app... Do not change the stack." (DIAMOND-RULES.md L24-27) | Rule 14: "Android Kotlin pr banao"; D14 native Kotlin | CLAUDE.md: owner against owner; the newer level-1 direction wins |
| C19 | golden-rules.md: pocket records "collections or tables, per decision D-01" | "D-01 replaced PostgreSQL with MongoDB, and that must not happen again" (section 3); PostgreSQL only | CLAUDE.md |
| C20 | golden-rules.md rule 7: "one pause at a clean checkpoint" so the owner can upgrade resources | D13: never stop; never end a session while an unblocked pocket exists | CLAUDE.md |
| C21 | golden-rules.md "perfect" = design review at least 16/20, no P0 or P1, no console errors | Design gate: 60 fps, tap under 100 ms, Hindi and English, dark and light, all three tiers; B-phase design gate | CLAUDE.md where they differ. The 16/20 review can stay as an extra check [inferred]. |
| C22 | Restatement = `restatement.md`, 5-10 lines (Diamond rule 1, 7.2) | `spec.md` with five parts (can do, numbered requirements, out of scope, success measure, assumptions), then plan and tasks | CLAUDE.md |
| C23 | Independent e2e tester after every feature phase and at gates (D-152, 7.1) | Independent review per pocket (section 4 step 8), plus independent review and real-device regression in every B phase | CLAUDE.md (stricter) |
| C24 | Fix loop of at most 2 rounds, then the visit list (7.2 step 6) | 3 failures of the same check stop the pocket; record in `BLOCKERS.md` | CLAUDE.md |
| C25 | P004's code-before-tests was accepted after mutation runs; later breaches mean the pocket is redone (D-145) | "Code written before its test is deleted and restarted from the test" (section 4); same in DIAMOND-RULES rule 2 | CLAUDE.md (no acceptance path) |
| C26 | Founder checks on two phones (L167, 7.3); Expo Go checklist (V-48) | Three phone tiers with exact models in `benchmarks/devices.md`; CSV results committed | CLAUDE.md (stricter) |
| C27 | Must and Plan targets; a missed Plan target was accepted (V-50, D-148) | Budgets are hard limits, not targets (D11) | CLAUDE.md |
| C28 | D-127: 3,302 pockets and 27 two-feature phases | Section 0: 3,328 pockets (also guide L2, L1204, ROADMAP-100.md L122) | 3,328, by CLAUDE.md and the code count (28 two-part phases, because P006 has Galaxy Glass as 2A-2Z) |
| C29 | D-150: P006G runs after P007; the guide body puts Galaxy Glass in P006 Section 2, before P007 (L1539) | Silent on placement | Guide-internal; the later guide text (P006 Section 2) stands. Record it. |
| C30 | Book routes `/v1/...` served as `/api/v1/...` (D-149); golden-rules.md `/api/v1/<module>/...` | Silent; contracts in `packages/contracts` | Needs a new decision (the `/api` prefix existed for Emergent's ingress) [inferred] |
| C31 | PostgreSQL 15.20 (D-132, V-20) | "Managed PostgreSQL with row-level security" | Needs a new decision: match the managed production major; container has 16.15 [probe] |
| C32 | Node 24 (D-133) | Silent | Needs a new decision: container default Node 22.23.5, Node 24.22.3 available [probe] |
| C33 | Build from zero in a new project; the first build "remains a working reference" (L351, Appendix B) | Old Emergent code (FastAPI and MongoDB) is reference only; section 10 step 4 moves only `backend/`, `frontend/`, `mobile/`, `test_reports/`; D9/D10: never clean up outside a pocket | Unresolved [code]. This checkout contains the first build's NestJS/PostgreSQL engine (`apps/{api,issuer,shim,web,worker}`, `db/`, `packages/{contracts,fixtures,policy,validators}`, `gate.config.json` at P007, Appendix B commits 1a2735b..914f680) plus `legacy/mobile`, `e1_test_reports/`, `.emergent/`. Both sources lean to "lessons, not code", but no rule says where these folders go. Record in `plan/conflicts.md`; move them in their own pocket. |
| C34 | V-03: DMs "parked, not deleted" (can return after gates) | Never-move line: no paid private chat or direct messages (section 0); guide Part 2 also says "no DMs" | CLAUDE.md, and the stricter safety rule: DMs are excluded, not parked |
| C35 | Skills: TDD, Supabase/Postgres, React performance (L76); zip skills include Expo engineering | D1: the owner's 9 skills plus the vetting procedure | CLAUDE.md |
| C36 | "iOS later, from the same code" (RN) (L299) | iOS later from KMP `shared/` with Compose Multiplatform; not phase one | CLAUDE.md |
| C37 | Sources: ED03 Product and Engineering plus V3 Mission and Engineering in `sources/books/`, `try/digest/`; phases keyed to ED03's 111 features | V3 set G (`docs/books/gpt`, 180 units, 36 steps) and set C (`docs/books/claude`, 111 features) with CROSSWALK; README says the guide's phases are built on set G units | CLAUDE.md and `docs/books` (level 2 above the guide). Re-verify the guide's page citations (e.g. ED03 p036-041, p947-955, p998) against the `docs/books` PDFs [inferred]. |
| C38 | Five designed states (loading, empty, ready, failed, access_changed) with the book's exact words (L300) | Designed loading, empty and failure state with words (section 5) | Both: no contradiction, so keep the guide's stricter five-state rule |
| C39 | Accessibility: TalkBack labels, 48dp targets, font scaling (L302) | Metric 15: full flows with TalkBack, 200% font size, WCAG 2.2 AA contrast | Both (the union); CLAUDE.md is stricter |
| C40 | Live = LiveKit (D-136, V-09) | "A provider behind one adapter" (section 3); set G names LiveKit as the starting point, and a benchmark can overturn it [book] | Consistent. Record the choice under D1 (2 alternatives, evidence). |
| C41 | No model rule (E3) | Opus 5.5 everywhere; print the model at session start | CLAUDE.md |
| C42 | Register L1321-1332: written approval needed for publishing, store submission, enabling a paid provider, running a load test, touching real student data, changing dating, identity or moderation policy, irreversible data moves | Section 8 owner-only list (accounts and keys, spending, real money, publishing and visibility, package name and bundle ID, legal text, irreversible deletion); load tests are builder work (metric 18) | CLAUDE.md. Load tests on our own staging are allowed; anything that spends money stays owner-only [inferred]. |
| C43 | Read `try/README.md` first, then DIAMOND-RULES.md, then golden-rules.md, then HANDOFF.md (L64-73; golden-rules.md L3-12) | Section 10 step 5: read only CLAUDE.md, `docs/books/README.md`, START-HERE.md and the GUIDE contents; section 7: never load a whole book or guide | CLAUDE.md. For this session, the owner's "Sab padho deep me" (a level-1 owner message) overrides section 7 for the deep read. |

## Summary counts (computed from the tables above)
- **Decisions D-122 to D-153 (32):**
  - 8 VALID: D-123, D-128, D-130, D-134, D-139, D-141, D-144, D-152;
  - 6 SUPERSEDED: D-122 (spirit kept), D-125, D-135, D-140, D-148, D-151;
  - 15 MIXED: D-124, D-127, D-129, D-133, D-136, D-137, D-138, D-142, D-143, D-145, D-146, D-147, D-149, D-150, D-153;
  - 3 NEW DECISION: D-126, D-131, D-132.
- **Visit items V-01 to V-53 (53):**
  - 11 owner-only and still relevant: V-05, V-06, V-07, V-08, V-09, V-10, V-12, V-13, V-17, V-18, V-21;
  - 6 still relevant but not owner-only: V-11, V-15, V-16, V-42, V-47, V-48;
  - 36 settled or moot.
- **Conflicts recorded:** 43 (C1-C43). Ready to copy into `plan/conflicts.md`.
