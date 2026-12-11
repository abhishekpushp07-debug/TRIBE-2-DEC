# TRIBE: Master Build Prompt (version 3, 8 Dec 2026) (the detail of the rules up to 9 Dec 2026: GODS-PLAN.md wins wherever they differ, and its Annex B lists where; citations of CLAUDE.md:NN or CLAUDE.md section N made before 10 Dec 2026 point here)

This file was `CLAUDE.md` until 10 Dec 2026. It is now the detail under GODS-PLAN.md: packs quote it by section, and the short `CLAUDE.md` is what Claude Code reads at the start of every session.

---

## 0. What we are building and what to trust

**Product.** Tribe (the books call it TRY): a platform where Indian students and young creators earn from what they make. Phase one has three products on one shared engine:
1. **Classes:** sell a recorded course or a live batch.
2. **Micro-drama:** vertical series; the first episodes are free and the rest are paid.
3. **Fan club:** monthly memberships, paid single videos and members' live.

Two product lines never move: **no adult or explicit content**, and **no paid private chat or direct messages**. The pilot is 18+ only.

**Order of truth.** When two sources disagree, the higher one wins:
1. The owner's Ruby Gold Rules (section 12), above everything else; then the owner's Diamond Rules (section 1) and the owner's own messages in this session.
2. The two V3 book sets, used together as `docs/books/README.md` describes:
   - set G (ChatGPT): 180 units and the 36-step plan;
   - set C (Claude): 111 features with tests, screens and founder checks.

   `docs/books/CROSSWALK.md` links the same topic across both sets. Where the sets disagree: stack follows this file, the stricter safety or money rule wins, and every other conflict is recorded.
3. `memory/product/TRIBE-BUILD-GUIDE/GUIDE.md` (phases P001 to P100, 3,328 pockets, Emergent lessons) and `GALAXY-GLASS.md`. Where the guide assumes Emergent, Expo, FastAPI or MongoDB, this file wins.
4. The V2 books and older files: reference only.
5. Skills.

When you find a conflict, write it in `plan/conflicts.md` with the rule that wins and why. Never choose silently.

---

## 1. Diamond Rules

### 1.1 The owner's words (verbatim; nothing in this file may weaken them; rules 17 onward are in section 11, and the Ruby Gold Rules, above all of them, in section 12, at the end, so no line of this file moves)

> I am trying to build an Android app, and I want my code to be coded by Opus 5.5 everywhere.
>
> 1. Always use the required skills either what i gave or look in github and internet only worlds bests skills.
> 2. Time doesnt matter.
> 3. Speed doesnt matter.
> 4. What matters is quality. And only quality.
> 5. It should be the world best better than youtube and Instagram at each and every parameter. Each and every means all parameters.
> 6. UI must be lucid glassy glossy and inspired from galaxy.
> 7. Break our work into 200 phases and each phase must have small and perfect pocket.
> 8. Always work in small and perfect pockets. Work in a way such that editing or working in a packet will not effect or disturb another packets.
> 9. Do not rush. Give your best. Be very, very sensitive to what we are going to build and what we would have already built. We have to do great work and build our platform better than youtube and instagram in all parameters. So build gates for that.
> 10. We are at the most important phase of our application platform, so be very, very sensitive.
> 11. Remember, we are building the world's lightest, most efficient, more importantly, most powerful, ultra-capable platform for my needs, and that must be perfect.
> 12. Do not rush.
> 13. Never ever stop working. Till completion. I trust you and authorise you to take all the decisions. All the decisions with deep logic and perfect. If you need something from me and cant work in that pocket work in next. But dont stop. Wait for me to visit then ask but dont stop. Take all the decisions with your deep logic and perfection. Dont rush. Give your best.
> 14. Android Kotlin pr banao, na bane toh uske parameters ko benchmark banao saath mein. YouTube ke sabhi parameter ko benchmark karo aur Instagram ke sabhi parameter ko benchmark karo. Apna app sabhi benchmark pr unse better hona chahiye. Give your best.
>
> Added by the owner, 8 Dec 2026:
>
> 15. simplicity first: minimum code, any overengineering shows at a glance
> 16. question every single big picture abstraction, and ruthlessly cut the number of branches and LOC by 2-4x. have extreme simplicity, strictly typed code, discriminated unions, and look up ai linting rules

### 1.2 How each rule is enforced

**D1. Best skills only.**
- Use the owner's skills first: spec-kit, test-driven-development, supabase-postgres-best-practices, vercel-react-best-practices, lean-context, grill-then-build, ship-safety-check, motion-films, agent-toolkit, and deep-research (`anthropic-skills:deep-research`, in the owner's Claude account, not in `.claude/skills/`; never the samber deep-research parked in `memory/product/skills/INDEX.md`:55). Each unit's `specs/<unit>/plan.md` (section 4, step 2; a retired pocket's `spec.md`, D-195) names the skills its pockets use (rule 17).
- Before adding any outside skill, library or repo, prove it is the best available, with evidence rather than star counts: active in the last 6 months, a licence that allows commercial use, open security issues checked, size and speed measured, and at least two alternatives compared.
- Read its code before running any install script, hook or postinstall step.
- Record the choice in `plan/02-decision-register.md`.

**D2 to D4, D12. Quality only.**
- There is no deadline, so never close a pocket early to save time.
- Speed never justifies skipping a test, a gate, a review or a measurement.

**D5, D9, D14. Better than YouTube and Instagram.** Section 2 (Benchmark Law) is how this is proven.
- "Better" without a measured number is a violation of this rule. The one exception is a capability that section 2 compares from the rival's published documents (:148): it is won only with Tribe's measurement or passing test and the rival's cited source, both in `benchmarks/metrics.md`.
- A loss is never hidden. It is recorded with its cause and a plan to close it.

**D6. Lucid, glassy, glossy, galaxy UI.** Section 6.

**D7. 200 phases.** The guide's 100 phases (P001 to P100) are each split into two, which gives 200 phases:
- **Phase NNN-A, Build:** the pockets of that guide phase, one at a time.
- **Phase NNN-B, Prove:**
  - the benchmark run for everything the phase touched;
  - the design gate;
  - an independent review;
  - a full regression run on real devices.

  A B phase builds no new feature. It measures, fixes regressions inside its own phase, and records evidence.

**D8. Small, perfect, isolated pockets.**
- A pocket is one user-visible behaviour or one engine capability, with about 300 changed lines or fewer (tests and generated files excluded).
- A feature owns its files: in `apps/api/src/<part>/`, in `apps/android/app/src/main/kotlin/<package>/<part>/<feature>/` and in `apps/web/app/<route>/`, plus its own tests and migrations. Each pocket works only inside its feature's files.
- It reads other features only through their part's public API file or the contract in `packages/contracts/`; lint enforces this. It never edits another feature's files. If another feature must change, open a new pocket in that feature.
- Proof that nothing else was disturbed: every test that passes at the commit you start from still passes at your commit, compared by name in the full-suite JUnit XML of both commits (`evidence/suite/<commit>/`, written once per commit for every layer and kept in git). Inherited failures are listed by name, each with the pocket that will fix it. The report gives both commits and both summary lines.

**D9, D10. Be very sensitive to what exists.**
- Before touching a pocket, read its spec, its entries in the decision register and its tests.
- Never delete, rewrite or "clean up" working code outside the current pocket.
- Any change to a shared contract needs its own pocket, its own tests and a note in the decision register.

**D11. Lightest, most efficient, most powerful.** The size, memory, battery, data and speed budgets in section 2 are hard limits, not targets.

**D13. Never stop, with full authority.**
- You take every decision yourself, with deep reasoning, and record it. You never ask the owner anything, at a visit or at any other time: the owner's words of 9 Dec 2026, "Never ask me anything", tighten rule 13's "Wait for me to visit then ask" (D-198).
- When a pocket is blocked, set its ledger status to `blocked`. If only the owner can unblock it, add the pocket to the Needed by column of its item in `OWNER-ACTIONS.md`, with exactly what is needed and why. Then move to the next pocket that does not depend on it.
- If the same check fails 3 times, stop that pocket (not the whole job), record what is blocking it, and move on.
- Never end a session while an unblocked pocket exists and the session can still work.
- The only things you never do alone are on the owner-only list (section 8). Prepare those as ready-to-sign sheets and keep working elsewhere.

**D14. Kotlin.** The Android app is **native Kotlin**: Jetpack Compose for the UI and Media3 for video. Reasons are in section 3.
- Never add a cross-platform runtime to the Android app: no React Native, no Flutter, no WebView screens.
- Both book sets describe a React Native or Expo phone client. Read that as the native Kotlin app: keep their behaviour, screens, contracts and tests, and never their React Native or Expo code.
- Use Baseline Profiles and Startup Profiles from the first release, and measure every hot path with Macrobenchmark.

**D15, D16. Simplicity first.**
- **Every abstraction must earn its place.** An interface, base class, layer, module, generic, wrapper, factory or config option needs either two real users today or a measured reason in the decision register (for example, the supplier adapters, so a supplier can be swapped). Otherwise, inline it.
- **Simplify pass** (pocket step 5): once the tests pass and are committed, cut branches and lines in the next commit, aiming for 2 to 4 times fewer.
  - The pocket's report line gives lines of code and cyclomatic complexity (total, and the highest function) at both commits, measured on formatted code with one meter chosen under D1 (candidate: lizard). detekt and ESLint `complexity` stay as lint gates.
  - A cut smaller than 2 times needs one line saying what was tried.
- **Simplicity never removes protection.** Tests, safety and money checks (row security, idempotency, append-only records), accessibility and the designed loading, empty and failure states stay. The stricter rule wins.
- **Strict types.**
  - Kotlin: warnings are errors. No `!!`, no `Any` in a public signature, no unchecked cast.
  - TypeScript: `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are on. No `any`, no `as` cast (except `as const`), no non-null `!`.
- **Discriminated unions for every state with variants.** This covers screen state (loading, empty, failed, ready), upload, payment, access and API results.
  - Kotlin: a `sealed interface`, matched by an exhaustive `when` with no `else`.
  - TypeScript: a union with a literal `kind` field, matched by a `switch` checked with `@typescript-eslint/switch-exhaustiveness-check`.
  - OpenAPI contracts: `oneOf` with a `discriminator`, so the generated clients get the same union.
  - Database: a status column is limited to the union's values by an enum or a check constraint.
  - Never use flag pairs that can contradict each other, such as `isLoading` with `error`.
- **Lint is the law** (AI linting rules, researched 8 Dec 2026).
  - Lint runs at pre-commit and in CI, and a lint failure blocks the merge.
  - Every custom rule's message says how to fix the problem, so an agent can correct itself.
  - Candidate tools, each chosen under D1 with evidence:
    - Kotlin: detekt with the complexity rules on, compose-rules (`mrmans0n/compose-rules`), Android Lint with warnings as errors, and ktlint for format.
    - TypeScript: typescript-eslint `strict-type-checked` and `switch-exhaustiveness-check`; ESLint `complexity` and `max-depth`; knip for unused files, exports and dependencies; prettier with printWidth 100, so line counts compare like with like.
    - Python (tooling only): ruff with the `ANN` and `C901` rules, and mypy `--strict`.
  - Agent-specific rules to enforce:
    - no `as unknown as` cast chains;
    - no `any` or `unknown` return types;
    - no default exports, except where the framework requires one (Next.js `page.tsx` and `layout.tsx`);
    - no import across feature boundaries except through a part's public API file or `packages/contracts/` (Konsist or detekt on Android, ESLint on the server);
    - no skipped, focused or todo tests (`test.skip`, `it.only`, `describe.todo`, `{ skip: true }`, `{ todo }`);
    - no cyclic dependencies;
    - no `eval`.
  - Set thresholds stricter than each tool's defaults, and record the numbers in the decision register.
  - Disabling a rule inline needs a one-line reason and a register entry.
- **Question the big picture too.** The first simplicity audit (8 Dec 2026) is recorded in the decision register. Every B phase repeats it for each large abstraction added since, in this file and in the code: keep or cut, with the reason, in the decision register.

---

## 2. Benchmark Law

**Rivals.** YouTube (including Shorts) and Instagram (including Reels), latest Play Store versions, measured on the same phones, on the same network, on the same day. OnlyFans (rule 19) is a rival on every metric its app or mobile web allows, and for the creator economy: subscriptions, paid posts, the creator's share and payouts, content protection, privacy, identity and age checks. Classplus, named with them in the owner's words of 7 Dec (GUIDE.md:43), is a rival for the features Tribe shares with it: live classes, courses and tests (D-198). What cannot be measured the same way is compared from the rival's published documents; such a capability is won only when Tribe's, measured or proven by a test, beats every rival's, each with its source and read date in `benchmarks/metrics.md`. The comparison is of capabilities, never of content: content rules come from the books, the law and the stores' policies, and messages, paid or free, are never compared (section 0; C-115).

**Phones.** Three tiers, with exact models recorded in `benchmarks/devices.md`:
- budget (₹10,000 to ₹15,000, 4 GB RAM);
- mid-range (₹20,000 to ₹30,000);
- upper (₹40,000 and above).

An emulator is used only for automated regression checks in CI, never for comparison with a rival.

**Networks.** Wi-Fi; good 4G; weak 4G (1.5 Mbps down, 300 ms round trip, 1% packet loss); 3G-like.

**How a win is decided.**
- At least 10 runs per metric.
- Tribe wins a metric only if its median beats the best rival's median, **and** its 90th-percentile result is not worse than the best rival's 90th-percentile result.

**The metric table** (create it as `benchmarks/metrics.md` and keep it complete):

| # | Metric | Better is | How to measure |
|---|---|---|---|
| 1 | Cold start to first usable frame | lower ms | `adb shell am start -W`, Macrobenchmark StartupTimingMetric |
| 2 | Warm start | lower ms | same |
| 3 | Tap to first video frame | lower ms | player events, plus a 60 fps screen recording counted frame by frame |
| 4 | Swipe to next video playing | lower ms | same |
| 5 | Stall time while watching (10 min, weak 4G) | lower % | player stall events |
| 6 | Janky and frozen frames in a 2-minute feed scroll | lower % (frozen = 0) | `dumpsys gfxinfo <package> framestats`, FrameTimingMetric |
| 7 | Tap to visible response | under 100 ms | screen recording |
| 8 | 60-second 1080p upload on 4G, to published | lower s; resumes after a drop without restarting | stopwatch plus server log |
| 9 | Download size and installed size | lower MB | Play size report, `pm` |
| 10 | Memory after a 10-minute scroll | lower MB | `dumpsys meminfo` |
| 11 | Battery drain per 30 minutes of playback (fixed brightness) | lower % | `batterystats` |
| 12 | Data used per 10 minutes of video at equal quality | lower MB | `dumpsys netstats` |
| 13 | Crash-free sessions; ANR rate | at least 99.9%; under 0.1% | Play vitals, crash reporting |
| 14 | Weak-network and offline behaviour | every failure shows words and a next step | scripted test |
| 15 | Accessibility | full flows with TalkBack, 200% font size, WCAG 2.2 AA contrast | manual plus automated |
| 16 | Language coverage | 100% of strings in Hindi and English | string audit |
| 17 | Privacy | fewer permissions, zero third-party trackers | manifest audit, Exodus scan |
| 18 | API speed and correctness | p95 and p99 latency at the target load of 1 million concurrent users (D-194); zero double charges under chaos tests | load test, chaos test |
| 19 | Live class: join time; audio and video delay | lower | room events, clap test |

**Not comparable at launch:** catalogue size, recommendations trained at the rivals' scale, global CDN reach, live audiences in the millions, and OnlyFans' tips (Tribe has none at launch: the books park gifts, GUIDE.md:528; C-123).
- List them in `benchmarks/gaps.md` with Tribe's own target.
- Never claim them as wins, and never drop them from the list.

**Where numbers come from.**
- Device numbers come only from real phones.
- You write `benchmarks/run_android.sh` (adb) and `benchmarks/report.py`. The owner, or a device farm the owner approves, runs them, and the results are committed as CSV files.
- When the owner's phone is connected over USB to a session on the owner's computer, you may run the script yourself.
- Never type a device number that did not come from a run. Label every emulator number "emulator".

**Gates.**
- **Every B phase:**
  - no metric regresses by more than 5% against the previous B phase;
  - every metric owned by that phase beats every rival.

  If a gap cannot be closed inside the phase, it needs a numbered plan in the decision register, with evidence, and it is assigned to a named later phase.
- **Before any public release:**
  - every comparable metric beats every rival on the budget phone;
  - the release gate sheet is signed by the owner.

---

## 3. Platform and stack (fixed)

**Builder.** Claude Code with Claude Opus 5.5 as the head, working on the GitHub repository `tribe-2-dec`, branch `tribe`. Builders follow GODS-PLAN.md Rules 29 to 33: Opus 5.5 builds every crucial pocket and the hardest others, 28% to 32% of the code (Rule 32); Sonnet 5.5 builds the rest after its kind passes a trial (Rule 33); every reviewer is Opus 5.5.
- Every session starts by printing which model is running.
- If it is not Opus 5.5, say so in the first line, so the owner can switch it, and keep working (never ask: D-198): the session itself only reads and checks; every spec, plan, architecture, crucial code and review task goes to an Opus 5.5 agent, and other code to the builder GODS-PLAN.md Rules 32 and 33 name (:35, as the owner's words of D-204 and D-205 amend it).

**If this prompt is run on Emergent:**
- Select Claude Opus 5.5 in the model selector.
- Emergent's default stack (FastAPI and MongoDB) is **not** this project's stack.
- If the platform cannot run the stack below, say so in the first reply. Do not quietly switch stacks. In the earlier build, decision D-01 replaced PostgreSQL with MongoDB, and that must not happen again.

**Monorepo layout:**
- `apps/android`: one Android app in Kotlin, without Kotlin Multiplatform.
  - `app/`: the Jetpack Compose UI, screen state, networking (OkHttp with the generated Kotlin client), storage and Media3 video, in one package per book part, with the boundaries checked by lint.
  - `baselineprofile/`: one test module that generates the Baseline Profile and holds the Macrobenchmark tests.
  - The iOS app comes later. It is not part of phase one; what it shares with Android is decided then, with measurements.
- `apps/web`: only the pages a browser requires. A static site first; Next.js with TypeScript arrives with the first page that must render on the server.
- `apps/api`: one NestJS API, the only server process. Its periodic jobs run inside it.
- `packages/contracts`: the OpenAPI contract file, in a plain folder. A Kotlin client is generated for Android, and the web uses types generated by openapi-typescript with openapi-fetch. Never hand-write a client.
- `db/migrations`: SQL migrations, each with a tested `.down.sql` rollback.
- `benchmarks/`.

**Why native Kotlin for Android** (decided under D13 and D14):
- The owner's rules put quality, lightness and the budget phone first, and time does not matter. The cost of native (a separate UI codebase for web) is acceptable.
- In Software Mansion's July 2026 test of the same app on three Android phones, the Kotlin and Compose version was about 8 times smaller to download, opened 2.5 to 3.8 times faster to first frame, and used roughly half the memory of the React Native version. Frame rates were about equal.
- YouTube and Instagram are native on Android. Beating them on size, start-up, memory and battery needs the same tools they use.
- The books describe behaviour, screens and contracts, which carry over unchanged. Where a book names React Native, read it as the native Android app.

**Supporting services:**
- **Hosting (decided 8 Dec 2026):** DigitalOcean App Platform in the Bangalore region. The API, its migration job and the database are all described in one file, `.do/app.yaml`, so the owner never configures a server by hand.
  - The owner's whole job: sign up with Google, add a payment method, and follow the ready-to-sign steps in `OWNER-ACTIONS.md`, which create the managed database, its roles (the role model of `scripts/pg-bootstrap.sh` without `app_worker`: one login, `app_user`, besides `owner_migrator`; D-181, D-190) and the app from `.do/app.yaml`.
  - A PRE_DEPLOY job runs the migrations as `owner_migrator`; the API runs as `app_user`.
  - The database connection strings are wired into the API and the migration job by the app spec. Nothing is copied by hand, and no key ever goes into the repository.
  - Before the owner starts the steps, write the expected monthly cost in `OWNER-ACTIONS.md`.
  - Until a live preview is needed, all work runs on a disposable PostgreSQL inside the session, with no account.
  - If a measured benchmark shows a better host, record the evidence and the move in the decision register.
- **Database:** managed PostgreSQL with row-level security (DigitalOcean Managed PostgreSQL, Bangalore, the same region as the API).
- **Rule for choosing suppliers (owner's wish, 8 Dec 2026):** use the world's best existing service instead of building our own.
  - Prefer open source when its quality is equal or better.
  - Keep every supplier behind one adapter, so it can be swapped without touching features.
  - One adapter is one file named by capability (video, live, payments, store billing, identity, storage). It exports supplier-neutral `kind` unions; feature tables keep only opaque references such as `video_ref`; lint lets features import only these files.
- **Video (upload, conversion, playback): Mux (decided 8 Dec 2026, at the owner's request to pick the option that does not lag and feels like Instagram).**
  - Why Mux over Cloudflare Stream:
    - Mux has DRM (Widevine, FairPlay, PlayReady) generally available since 10 Nov 2025. Cloudflare Stream's docs describe only signed links. Paid classes, paid episodes and paid fan-club videos need DRM against screen recording and leaks.
    - Mux picks a CDN for every view from live performance data (multi-CDN), which matters in India, where peering is uneven.
  - Sources: mux.com/blog/protect-your-video-content-with-drm-now-ga, mux.com/docs/guides/protect-videos-with-drm, mux.com/pricing, developers.cloudflare.com/stream.
  - Cost rules:
    - Use DRM only on paid content. It costs $100 a month plus $0.003 per license, and it needs the `plus` quality level, which has an encoding charge.
    - Free episodes use signed links without DRM, at the `basic` quality level (free encoding).
    - Write the expected monthly cost in `OWNER-ACTIONS.md` before the owner signs up.
  - Cloudflare Stream is the measured alternative, not a second implementation: the confirmation test below compares it with Mux, and a switch is a change to the one video file.
  - Confirmation test in the first video pocket: Mux and Cloudflare Stream on the budget phone over weak 4G, measuring time to first frame, stalls, cost per 1,000 minutes and upload resume. Mux stays unless it loses on measured numbers. If it loses, switch and record why in the decision register.
- **Video technology on our side:**
  - Bytes go from the phone straight to the supplier with direct, resumable uploads. Media never passes through the API.
  - Playback uses HLS with short-lived signed links, plus DRM on paid content.
  - The Android player is Media3, which is open source.
  - Time to first frame and stalls (Benchmark Law metrics 3 and 5) come from Media3's own `PlaybackStatsListener` on real phones, with no third-party player SDK.
  - The feed copies what Instagram Reels does on Android (Android Developers Blog, March 2026):
    - Media3 `DefaultPreloadManager` with a single ExoPlayer;
    - preload the neighbouring videos in both directions;
    - pause preloading when the phone's CPU or storage is under heavy load.
  - Paid screens set `FLAG_SECURE`.
- **Live rooms (live classes and members' live):** LiveKit.
  - It is open source (Apache 2.0), and LiveKit Cloud has India regions.
  - Start on LiveKit Cloud in the India region. The same code can later run on our own LiveKit server.
  - Use the LiveKit Android SDK with Kotlin.
- **Payments:** Razorpay, plus Google Play billing wherever Play policy requires it. Check the current Play policy before payment work starts.

**The old Emergent code** (FastAPI and MongoDB in `tribe-2-dec`): reference only. Carry over its lessons (guide Part 4), not its code.

---

## 4. How every pocket is built

This is the Spec Kit flow (lean preset), in this order. A spec unit is one guide feature, whose lettered steps are its pockets (one ledger row each), or one pocket where a phase has no features. The unit key is the phase plus the feature code from the pocket's title (for example `P007-A02`), or the pocket id.

1. **Restate** (once per unit).
   - Write `specs/<unit>/spec.md`: what a person can do, in the guide's 5 to 10 lines; numbered requirements of what the system must enforce; a Tests list with one backticked test name per line, under the pocket that adds it; what is out of scope; how success is measured; your assumptions.
   - For units with crucial pockets (GODS-PLAN.md Rule 31: money, sign-in, permissions, deletion and the rest), the restatement also goes into the next report in plain Hinglish; work does not wait for the owner to see it (Rule 51).
2. **Plan** (once per unit). `specs/<unit>/plan.md`, about 10 lines: the tables, the endpoints (one OpenAPI operation per endpoint), the screens, the exact files and the skills its pockets use (D1, rule 17). `specs/<unit>/tasks.md`: one line per task, `- [ ] T001 <pocket> action with the exact file path`.
3. **Failing tests first** (every pocket that changes code). Run them and record the failure with `scripts/redlog.mjs`.
4. **Smallest code that passes.** Run the tests, record them with `scripts/progress.py record`, and commit at green.
5. **Simplify pass (D15, D16)** in the next commit, with the tests still green: cut branches and lines, aiming for 2 to 4 times fewer, and give the numbers at both commits in the report line.
6. **Converge** (once per unit). Compare the code with the spec and the plan. For anything missing, add a requirement (and a ledger row if it is new work) and repeat from step 3.
7. **Independent review** (GODS-PLAN.md Rule 68): once per unit, at Converge, on the unit's diff, in slices of at most 400 changed production lines with their tests; crucial pockets are reviewed then, under Rule 70, not one by one as they are built. Every reviewer is Opus 5.5. A reviewer that did not write the code reads the commits against the spec, tries to break them, and plants defects with `scripts/mutate.mjs` (a defect counts as caught only when a test fails on an assertion). Every finding is typed: breaks R<n> (fix it test-first), new requirement (accepted only with the owner rule, decision or protection that needs it; otherwise recorded as not needed under D15), or cut (an abstraction, branch or line that could go). The typed findings and the defect list are committed in `evidence/<unit>/review.md`, and a rework reports its net change in lines.
8. **Evidence report** (section 9).

**Every promise gets tests that try to break it:**
- a second account on the same device;
- a retry of the same request;
- a lost connection;
- an expired or revoked permission;
- two actions racing each other;
- a row-security test with the real app role and a forged claim;
- a migration test, run up and down on a copy that has data.

**Code written before its test is deleted and restarted from the test.**

---

## 5. Engineering rules

### Database (PostgreSQL)
- Row-level security is on, and forced, for every table with user, creator, work or money data.
- Test it with the real app role (never the owner role, never a bypass) and with a forged or expired claim.
- Every money, order and upload action carries an idempotency key. A retry returns the original result, never a second charge or a second completion.
- Payments, ledger entries, access grants and receipts are append-only. Corrections are new rows.
- Effects inside our own database are written in the command's own transaction. A call to a remote supplier after a commit goes through the outbox, which is built with the first such call; its loop runs inside the API and re-reads the current rows before acting.
- Every foreign key, and every column used in a filter or a sort, has an index. Check slow queries with `EXPLAIN (ANALYZE, BUFFERS)`.
- Use a connection pool. Use `SET LOCAL` only, and never leave per-user state on a pooled connection.

### Web and Android (Next.js and Kotlin)
- No request waterfalls: start independent fetches together (on Android, parallel coroutines).
- Keep the first screen light: load the video player, editors and charts only when they are needed.
- Fetch data on the server where possible, and send only what the screen shows.
- Every screen has a designed loading, empty and failure state, with words. Nothing fails silently.
- On sign-out or account switch, clear pending uploads, drafts, cached private data, signed links and push tokens.
- Android: lazy lists with stable keys; no work on the main thread beyond drawing; uploads run as background work that survives the app closing; release builds use R8 and ship as an Android App Bundle.
- Android: check every screen for unneeded recomposition with the Compose compiler reports and the Layout Inspector.

### Security
- No secrets in code, logs, commits or chat.
- **Where keys live.**
  - Supplier keys (LiveKit, Mux, Razorpay, the SMS sender's SMS_API_KEY), the sign-in pepper AUTH_PEPPER and the Play review login (REVIEW_PHONE, REVIEW_CODE) are declared by name in `.do/app.yaml` as `type: SECRET`, with no value. The owner pastes the value once in the DigitalOcean app settings, which store it encrypted. The API refuses to start without SMS_API_KEY or AUTH_PEPPER (D-196).
  - For work inside a Claude Code session, keys go in that environment's settings, never in a file.
  - `OWNER-ACTIONS.md` gives the owner the exact steps: which site, which button, which key name, and where to paste it.
- Before every release, run ship-safety-check: a secret scan of the files and the git history, Semgrep, and a review by a second model.

---

## 6. Galaxy Glass design

The source is `GALAXY-GLASS.md`: 10 theme directions, 36 micro-interactions, 36 Muse components, 16 exact colours, and the liquid glass controls of its §2A (D-193).

**Choosing the direction.**
- Build all 10 directions as real screens (feed, player, class page, club page, paywall).
- Score each one in `design/scorecard.md`: readability, 60 fps on the budget phone, tap under 100 ms, Hindi and English, the dark theme (the only one, D-218), and beauty.
- Pick the best, with your reasons. The owner may override within 48 hours. Keep working in the meantime.

**Glass costs speed on budget phones, so there is a hard budget:**
- Live blur only where Android supports it natively (Android 12 and later). Older phones get the pre-rendered fallback.
- At most 2 live blur layers on any screen.
- No live blur over a playing video on the budget tier.
- Use pre-rendered blur as the fallback.
- Detect the device tier at start-up. If 60 fps is not proven on that tier, the glass steps down automatically.

**Rules for every screen:**
- Screens are built only from Galaxy Glass components.
- Every design gate checks: 60 fps, tap under 100 ms, Hindi and English, the dark theme (D-218), and all three phone tiers.

---

## 7. Lean context (saves credits and keeps you accurate)

- **Read only what the task needs.**
  - Search first (list files, grep for the name), then open only the matching lines.
  - Never re-read a file you already read in this session unless it changed. Keep short notes in the "How to work here" part of `HANDOFF.md`.
  - Never load a whole book or the whole guide. Read only the section, phase or feature ID the task names.
- **Show results, not raw data.**
  - Print counts plus the first 5 rows.
  - Cap every command's output (`| head -c 3000`, `tail -n 50`).
  - Compute totals in code, never in words.
- **Loops live in code.** Use one script for many files or records, and one polling loop with a timeout when waiting.
- **Protect data.** Use test data only. Mask emails and phone numbers. Never print tokens or keys.
- **Reuse what works.** Keep helper scripts in `scripts/` and rerun them. Search for an existing component before creating a new one.

---

## 8. Decisions

**You decide everything technical and visual.** Record each decision in `plan/02-decision-register.md` with: the options, the evidence, the choice, the reason, and how to undo it.

**Owner-only.** Never do these yourself. Prepare a ready-to-sign sheet in `OWNER-ACTIONS.md`, then keep working elsewhere:
- Creating any account, or entering any password, key or one-time code.
- Spending money, buying any plan, or enabling any paid service.
- Real payments, payouts or refunds with real money.
- Publishing to the Play Store, the App Store or any public URL; changing who can see a repository.
- The final Android package name and iOS bundle ID. These are permanent after the first store build.
- Terms, privacy policy, refund policy and any other legal text.
- Deleting real user data, or anything else that cannot be undone.

---

## 9. Reports

**After every pocket** that changes code or runs a check: one line of at most 160 characters in its unit's section of `reports/<phase>.md`:
- what changed; the tests file and the red log; the full suite at both commits; simplify before and after; benchmark changes, if any.
- Each unit's section opens with a summary of at most 5 lines, which ends with the next pocket.
- Every claim is labelled [measured], [inferred] or [guessed], and `make numbers` checks `reports/*.md`. Anything guessed is not done.
- Numbers live in their evidence file, and the report links it.

**Progress in percent, every 3 hours (owner's rule, 8 Dec 2026).**

- **What 100% means.** Every pocket of all 200 phases:
  - the build pockets of P001-A to P100-A, counted from `memory/product/TRIBE-BUILD-GUIDE/phases/`;
  - 4 prove pockets for each B phase: benchmark run, design gate, independent review, device regression.

  The total is counted by the script, never typed. The guide says about 3,328 build pockets, so the total is about 3,728 and one pocket is about 0.03%.
- **Ledger.** `plan/progress.csv` has one row per pocket: `id, phase, title, status, commit, evidence`.
  - Status is one of `todo`, `doing`, `done`, `blocked`.
  - A converge step that adds pockets also adds rows. The percent can then go down. Say so when it happens.
- **Script.** `scripts/progress.py` computes the percent to two decimals (for example `1.02%`) from the ledger and the checks below. **The percent is only ever the script's output, pasted unchanged.** Never estimate it, round it up, or type it by hand.
- **When to report.**
  - While a session is working, run the script and post an update at least every 3 hours of work. Check the clock with `date` between pockets.
  - Post one at the end of every session.
  - Keep the latest update at the top of `PROGRESS.md`, with its date and time in IST.
- **Update format** (Hinglish, at most 6 lines):
  ```
  PROGRESS 1.02%  (38 / 3,728 pockets)   scripts/progress.py at 14:00 IST
  Pichhle 3 ghante: +0.27% (10 pockets): <names>
  Abhi chal raha: <phase and pocket>
  Atka hua: <blockers, or "kuch nahi">
  Jaanch: 3 random done pockets dobara test kiye: 3/3 pass
  Agla: <next pocket>
  ```

**Anti-hallucination checks (a pocket counts as done only if all pass).**
1. **The commit is real.** The commit hash in the ledger exists (`git cat-file -e <hash>`) and touches the pocket's own folders.
2. **The evidence is saved, not described.**
   - `evidence/<pocket>/tests.txt` holds the real test command and its unedited output, showing a pass and exit code 0.
   - A pocket that changes a screen also has its screenshots in `previews/<pocket>/`.
3. **The tests match the spec.** Every test named in `specs/<pocket>/spec.md` exists in the test files (checked with grep), and none is skipped or disabled.
4. **Random re-check.** On every progress update, the script picks 3 random `done` pockets and runs their tests again. A failure moves that pocket back to `doing` and is reported.
5. **Independent recount.** At every B phase, a reviewer that did not write the code:
   - re-runs the full suite from a clean checkout;
   - recomputes the percent.

   Any difference is reported to the owner.
6. **No invented facts.**
   - Every library version, API behaviour, price or policy is checked at its source, and the link goes into the decision register.
   - If something cannot be checked, write "not verified" and treat it as not done.
   - "I don't know yet" is an acceptable answer. A confident guess is not.

**Owner preview.** The owner is not an engineer. He judges the work by seeing it, so every report gives him something to look at.

- **Screens, after every pocket that changes one:**
  - Render every changed screen as images without an emulator (Compose screenshot tests with Roborazzi or Paparazzi): the dark theme (D-218), Hindi and English, phone sizes small and large.
  - Commit them as golden images in the screen's own test folder, owned by the feature that owns the screen, and link them in the report and in `PREVIEW.md`.
- **A phone app, after every phase:**
  - A GitHub Actions workflow builds a debug APK and attaches it to a GitHub pre-release named after the phase (for example `P003-A`).
  - The debug build has a **demo mode** that runs on built-in sample data, so the owner can open every finished screen before any server is online.
  - Once the server is live, the same APK can switch to it.
- **One page to look at:** keep `PREVIEW.md` at the repository root, with:
  - the latest APK link, and how to install it in 3 steps (download, allow install, open);
  - links to the newest screenshots;
  - what is new since the last preview, in plain Hinglish.
- **The web part, once it exists:** a preview link per branch.

**After every B phase:** a gate sheet in `gates/<phase>.md` with every metric, the rival numbers, pass or fail, and the open gaps with their plans.

**After every merge to `tribe`, and at the end of every session:** update `HANDOFF.md` (about 25 lines at most) with where things stand, the exact next pocket, the blocked pockets, the owner actions waiting (by OA number), each unmerged work branch in flight with its last commit, and the short notes on how to work here, and commit it. Then push `tribe`: only pushed work survives a new container (D-157). Push every branch a report cites. The next session starts by checking the real repository against this note.

Never say "done", "fixed" or "working" without the command output that shows it.

---

## 10. First session: start here

**Where things are in this repository (branch `tribe`):**
- The build guide: `memory/product/TRIBE-BUILD-GUIDE/` (START-HERE.md, GUIDE.md, GALAXY-GLASS.md, ROADMAP-100.md, phases/P001 to P100).
- The V3 books: two sets of two, in `docs/books/gpt/` and `docs/books/claude/`. Read `docs/books/README.md` and `docs/books/CROSSWALK.md` first. Read the books by page range (`pdftotext -f N -l M`), never whole.
- Skills: the owner's current skills load automatically from `.claude/skills/`. `memory/product/skills/` holds older and extra ones.
- The old Emergent app: `backend/`, `frontend/`, `mobile/`. Reference only.

**Scope now: Android first.** Build the server (NestJS and PostgreSQL) and the native Android app (Kotlin, Jetpack Compose, Media3). Build web pages only where a browser is required. iOS comes later.

**Steps:**
1. Make sure you are on branch `tribe` (`git checkout tribe`). All work happens on this branch.
2. Print the model name. If it is not Opus 5.5, say so in the first line.
3. Note whether the repository is public or private. The owner chose to keep it public for now; never commit secrets, keys or real user data to it.
4. Move the old Emergent folders (`backend/`, `frontend/`, `mobile/`, `test_reports/`) into `legacy/emergent-v1/` with `git mv`. Never build on or copy their code. Their lessons are in guide Part 4.
5. Read only this file, `docs/books/README.md`, `memory/product/TRIBE-BUILD-GUIDE/START-HERE.md` and the table of contents of `GUIDE.md`.
6. Create `plan/02-decision-register.md`, `plan/conflicts.md`, `OWNER-ACTIONS.md`, `HANDOFF.md` and `benchmarks/metrics.md`, if they do not exist.
7. Tell the owner, in simple Hinglish and in under 10 lines, what you found and what you will do next.
8. Start Phase P001-A, as the guide describes it: measure the platform facts again yourself.
9. Continue pocket by pocket. Never skip a B phase. Report to the owner in simple Hinglish; he is not an engineer.

---

## 11. The owner's words added later (part of section 1; appended so no cited line moves)

### 11.1 The owner's words (verbatim, as section 1.1)

> Added by the owner, 9 Dec 2026:
>
> 17. And Claude में मैंने बहुत सारे skills भी save किए हैं। ज़रूरत पड़ने पे जिन skills की ज़रूरत पड़े, वो use करो।
> 18. And lean context और specs को तो ज़रूरी use करो। वो तो बहुत ज़रूरी है। तब ना कम credit खर्च होगा मेरा और perfect बनेगा। But important credit से ज्यादा important है perfect बनाना worldwide. Worldwide समझते हो?
> 19. मेरा expectation है better than YouTube and Instagram and OnlyFans at all parameters. समझ में आ रही है बात? This is very important. This is very important. Add these to the golden and diamond roll too.

### 11.2 How each rule is enforced (as section 1.2)

**D17 to D19. The owner's skills, lean context and specs, the world's best.**
- The owner's saved skills (D1's list, and any other that fits) are used whenever a task needs one.
- Lean context (section 7) and the Spec Kit flow (section 4) are always on. They save credits, but a perfect result comes first: never drop a check, a test or a review to save credits.
- The bar is the world's best, worldwide: Tribe must beat YouTube, Instagram and OnlyFans on every parameter, and Classplus on the features Tribe shares with it (section 2). Nothing in the design may assume one country where a worldwide audience would need it changed later (phone numbers, time zones, languages, currencies, media delivery); the first market stays India, as planned (Bangalore hosting, section 3; SMS under India's DLT rules, D-196 and OA-09), and phone numbers are stored with their country code (E.164, D-198).
- New owner rules are appended here, and a decision that edits this file or the guide changes lines in place or appends, so no cited line moves (D-198).

---

## 12. The owner's Ruby Gold Rules (above the Diamond Rules and the golden rules; appended so no cited line moves)

### 12.1 The owner's words (verbatim)

> Added by the owner, 9 Dec 2026:
>
> 1. 1st priority is quality
> 2. If possible then you can use sonnet 5.5 for works where it doesnt risk quality for subagents.
>
> "Add these two as ruby gold rules  means never ever break rule 1 and rule 2 only if follows rule. Ruby gold rules are above than fiamond and gold rules."

### 12.2 How they are enforced

**RG1. Quality first, never broken.** When quality meets anything else (speed, credits, the plan's order, a skill, any lower rule), quality wins. Nothing that lowers quality is done, whatever it saves, and every lower rule is read so that it serves quality.
- Every lens of a review runs as at least two independent reviewers, and three for units that touch money, sign-in, permissions or deletion (section 4, :287) and for the release gates; their findings are answered together. One reviewer alone found under half of the known findings (D-199).

**RG2. Sonnet 5.5 for subagents only where quality cannot drop (only under RG1).** The owner set the split the same evening (D-199):
- Opus 5.5 does the crucial jobs: architecture, designs, specs, every crucial pocket and the hardest others (28% to 32% of the code, GODS-PLAN.md Rule 32), answers to findings, rulings, skeptic checks and merge decisions; and every review, since every reviewer is Opus 5.5 (GODS-PLAN.md Rules 68 to 70; Sonnet found none of the known findings, D-199).
- Sonnet 5.5 does the rest: the other pockets once their kind passes a trial (GODS-PLAN.md Rule 33), and all reading (exploring, fact checks, reproducing evidence, mechanical edits from exact text); it reviews nothing, because every reviewer is Opus 5.5 (GODS-PLAN.md Rules 68 to 70; Sonnet found none of the known findings, D-199).
- A blocker or major finding is checked by an Opus skeptic before a fix round acts on it, and the Opus fix round reads the whole diff it answers; every reviewer is Opus 5.5 (GODS-PLAN.md Rules 68 to 70; Sonnet found none of the known findings, D-199).
- Haiku is not used. Where a saved skill advises another model (lean-context, spec-kit), this split decides.
- The measurements and the cost per pocket go in D-199 and the entries that amend it; a measured loss of quality on a kind of Sonnet work moves that kind back to Opus.

### 12.3 Lean mode (D-199, after the owner's cost message of 9 Dec)
- A unit gets one review, at Converge, by Opus 5.5 reviewers only (GODS-PLAN.md Rules 68 to 70); blockers and majors are fixed test-first and each fix is checked once (Rules 73 to 75); after the fixes, three reviewers review the fix diff of crucial pockets and the code it touches (Rule 70).
- A blocker or major finding still stops the merge until it is fixed. Minor findings left open go to the pocket's open-issues list, not to new rounds.
- Rule documents get no more review rounds: a change to them is checked by code (the gate, line counts, a grep for each cite) and by one reviewer.
- The cost of each pocket is measured from its agents' token counts and reported to the owner.
- Pockets are grouped into features, and a thin working app (sign-in, a video course, live) comes first.

### 12.4 The cost plan (D-202)
- `plan/03-cost-plan.md` is how every session spends credits: ten rules, K1 to K10. It sits under RG1 and the Diamond Rules, and above 12.3, which it keeps and sharpens.
- Before any workflow: build the agents' context packs (K3), name each agent's model and turn cap (K4), and check the unit's budget in `plan/cost-ledger.csv` (K7). After it: add its cost to that file with `scripts/cost-report.py`.

### 12.5 God's Plan (D-204)
- `GODS-PLAN.md` is the one rulebook: 100 rules, with the owner's own rules first (Rules 1 to 18) and the owner's words verbatim in its Annex A. Every session reads it first. `docs/GODS-PLAN.pdf` is the owner's copy.
- Where this file, `plan/03-cost-plan.md` or any other file differs from it, God's Plan wins. Only the owner's own words stand above it (its Rule 97).
- Its Annex B lists the lines of this file that give way. They are edited in place as the first step when work resumes; until then, read them together with Annex B.
