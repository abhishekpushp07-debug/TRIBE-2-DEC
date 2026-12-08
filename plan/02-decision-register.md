# Decision register (Kotlin era, from 8 Dec 2026)

Every technical and visual decision is recorded here (CLAUDE.md section 8), with the options, the evidence, the choice, the reason, and how to undo it.

- **Numbering continues** from the first build's register, which ends at D-153: `memory/product/plan/02-decision-register.md` (Emergent era, D-01 to D-153). Those entries are reference only where CLAUDE.md changes the platform or stack; `plan/maps/guide/core.md` marks each D-122 to D-153 as still valid, superseded, or needing a new decision.
- **Labels:** every piece of evidence is `measured` (a command and its output in the repository), `documented` (a vendor or platform document, with the link), or `inferred` (reasoning from measured or documented facts).
- **Status:** `decided` (in force) · `planned` (decided, applies from a named pocket) · `superseded` (by the entry named).

---

## D-154 · Where the work happens
- **Status:** decided, 2026-12-08.
- **Options:** (a) the session's original repository `Kktrealestate`; (b) `tribe-2-dec`, branch `tribe`; (c) `tribe-2-dec` on a separate `claude/...` branch.
- **Evidence:** CLAUDE.md section 3 and section 10 step 1 ("All work happens on this branch"); the owner's message of 8 Dec names the repository and branch. `Kktrealestate` is an unrelated real-estate project (measured: `ls`, `git log`).
- **Choice:** (b). The repository was attached to the session with `add_repo`; commits are pushed to `tribe`. `Kktrealestate` is never touched.
- **Reason:** the owner's explicit instruction, and `HANDOFF.md` on `tribe` is how the next session continues.
- **Undo:** none needed; every commit is on `tribe`.

## D-155 · Naming of phases, pockets and their files
- **Status:** decided, 2026-12-08.
- **Options:** (a) the guide's letters only (`P001 pocket A`); (b) `PNNN-A` / `PNNN-B` phases with dotted pocket IDs.
- **Evidence:** CLAUDE.md D7 splits each guide phase into `NNN-A` (Build) and `NNN-B` (Prove); the guide names pockets `A` to `Z`, so "P001-A pocket A" is ambiguous.
- **Choice:** (b).
  - Phases: `P001-A` (Build), `P001-B` (Prove).
  - Build pockets keep the guide's letter after a dot: `P001-A.A`, `P001-A.B`. A pocket added by CLAUDE.md, not by the guide, takes a short tag: `P001-A.S4` (section 10, step 4).
  - Prove pockets are numbered: `P001-B.1`, `P001-B.2`.
  - Files: `specs/<pocket>-<slug>/spec.md`, `evidence/<pocket>/`, `reports/<phase>.md` (one section per pocket, under 15 lines each), `gates/<phase>.md`.
- **Reason:** no ambiguity, and it matches the folders CLAUDE.md names (`specs/`, `gates/`).
- **Undo:** rename folders; nothing depends on the names except this register and the reports.

## D-156 · Read everything before building
- **Status:** decided, 2026-12-08. Also recorded as conflict C-001.
- **Options:** (a) CLAUDE.md section 10 step 5: read only CLAUDE.md, the books README, START-HERE and the guide's contents; (b) the owner's message of 8 Dec: "Sab padho deep me" (read everything deeply).
- **Evidence:** the order of truth puts the owner's own messages first (CLAUDE.md section 0).
- **Choice:** (b), done without flooding the builder's context: parallel reader agents read every page of the four books, every guide part and phase, the first build's code and the legacy app, and write maps to `plan/maps/`. Each later pocket still reads lean (CLAUDE.md section 7): its map entry first, then the exact pages.
- **Reason:** the owner asked for it, and a verified map prevents mistakes in 200 phases.
- **Undo:** delete `plan/maps/`; nothing else depends on it.

## D-157 · The build platform is a Claude Code cloud container (P001-A.A facts)
- **Status:** decided, 2026-12-08.
- **Evidence (measured, `evidence/P001-A.A/facts.md`):** x86_64; 4 logical CPUs; no cgroup `cpu.max` or `memory.max` file (no quota visible); 15.71 GiB RAM; Ubuntu 24.04.5 LTS; kernel 6.18.44 (Firecracker); no `/dev/kvm`; Node 22.23.5 by default and Node 24.22.3 at `/opt/node24`; Java 21.0.13.1; Gradle 8.14.3; Maven 3.9.11; PostgreSQL 16.15 client and server binaries; FFmpeg 6.1.1; Python 3.13.18; Docker client 29.9.3 with no reachable daemon; Chromium 158; no Android SDK; no Kotlin compiler outside Gradle.
- **Evidence (documented):** the container is ephemeral; only work pushed to GitHub survives the session.
- **Consequences (inferred):**
  1. No Android emulator here (no KVM). Instrumented UI tests and emulator Macrobenchmark runs go to GitHub Actions runners, labelled `emulator`. Rival comparisons need real phones (CLAUDE.md section 2).
  2. The engine's PostgreSQL runs from the installed 16.15 binaries; nothing is installed with apt at session start.
  3. Node 24 is used for the engine by putting `/opt/node24/bin` first on `PATH` (the root `package.json` requires Node 24).
  4. Every machine-specific setup must live in a re-runnable script in the repository, because the container does not persist.
- **Undo:** re-run `node scripts/p001/platform-facts.mjs --md` on any new platform; the newer measurement wins.

## D-158 · Maven Central through Google's mirror, with checksum verification
- **Status:** planned; applies from the first Gradle build (pocket P001-A.I).
- **Evidence (measured, `evidence/P001-A.A/maven-probe.txt`, 2026-12-08T07:39Z):** 20 sequential GETs each. `repo.maven.apache.org` answered HTTP 429 (Cloudflare rate limit) 12 times and 200 only 8 times; Google's mirror `maven-central.storage-download.googleapis.com` answered 200 all 20 times. In `evidence/P001-A.A/facts.md`, Google Maven (`maven.google.com`, `dl.google.com`) and both Gradle portals answered 200 on every attempt.
- **Options:** (a) `mavenCentral()` only; (b) Google's Maven Central mirror first, `mavenCentral()` as fallback; (c) a self-hosted proxy.
- **Choice:** (b), with Gradle dependency verification (SHA-256 in `gradle/verification-metadata.xml`), so a mirror can never substitute a different artifact.
- **Reason:** intermittent 429s would make builds flaky; the mirror is byte-identical to Maven Central and verification guards it.
- **Undo:** delete the mirror line from `settings.gradle.kts`.

## D-159 · Tools published only on GitHub releases
- **Status:** decided, 2026-12-08.
- **Evidence (measured):** `https://github.com/JetBrains/kotlin` returns 403 from the session's GitHub proxy ("GitHub access to this repository is not enabled for this session"); this session's own repository returns 200.
- **Choice:** prefer tools distributed through package registries (npm, Maven, Google Maven, PyPI, the Ubuntu archive). When a tool exists only as a GitHub release asset (for example a server binary), attach that public repository read-only with `add_repo`, read its install script first (CLAUDE.md D1), and record it here.
- **Undo:** not applicable.

## D-160 · Order of CLAUDE.md section 10 steps
- **Status:** decided, 2026-12-08. Also recorded as conflict C-005.
- **Evidence:** CLAUDE.md D8 requires a full-suite baseline before any change; the inherited suite needs Node 24, an install and PostgreSQL before most of its layers can run.
- **Choice:** P001-A.A (it only adds files) ran first, with the inherited harness layer as its baseline (45 tests: 39 pass, 6 fail). The legacy move (step 4, pocket `P001-A.S4`) runs after the inherited suite's other layers can be baselined, so its before and after runs are complete.
- **Undo:** not applicable.

## D-161 · Android SDK through the Android CLI, metrics off
- **Status:** decided, 2026-12-08.
- **Evidence (measured, `evidence/P001-A.I/install-1.log`):** command-line tools 24.0 (the newest in Google's manifest on 2026-12-08) deprecate `sdkmanager` ("Android CLI will be used instead") and no longer take `--licenses`. The new `android` CLI (version 1.1.17123800) installs packages with `android sdk install`, shows Google's SDK terms (developer.android.com/studio/terms) on first use, and collects usage metrics unless `--no-metrics` is passed.
- **Choice:** `scripts/p001/android-sdk.sh` installs the command-line tools from Google's archive (SHA-1 checked against the manifest), then the pinned packages with `android --no-metrics sdk install`. The SDK terms are accepted on this build machine by using the tools, as on every CI runner; the owner can read them at the link above.
- **Reason:** the deprecated path prints warnings and may disappear; metrics are not needed and are kept off.
- **Undo:** replace the install line with `sdkmanager --install`.

## D-162 · The Android toolchain (versions)
- **Status:** planned; applies from the app shell (P006). Proven in the P001-A.I spike.
- **Evidence (measured, `evidence/P001-A.I/`):** with Gradle 9.9.3, the Android Gradle Plugin 9.5.3, Kotlin 2.5.0, Compose BOM 2026.12.00, Media3 1.11.1, activity-compose 1.13.0, lifecycle 2.11.1, coroutines 1.11.0, profileinstaller 1.4.1, and the AndroidX benchmark and baseline-profile plugin 1.5.0, a Kotlin Multiplatform project (`shared` plus `androidApp`, with `baselineprofile` and `macrobenchmark` modules) builds a debug APK and an R8 release APK in this container. These were the newest stable versions in Google Maven, Maven Central and the Gradle portal on 2026-12-08.
- **What the spike taught (measured):**
  1. Compose 1.13 requires compileSdk 37.1 or later, so the SDK pin is `platforms;android-37.2` and modules use compileSdk 37 with minor level 2 (`compileSdkMinor = 2` in app and test modules; `compileSdk { version = release(37) { minorApiLevel = 2 } }` in the Kotlin Multiplatform library).
  2. The Kotlin Multiplatform Android library block is now `kotlin { android { } }`; `androidLibrary { }` is deprecated.
  3. AGP 9.5.3 needs Gradle 9, so the Gradle wrapper is generated in an empty folder with the machine's Gradle 8.14.3 and copied in.
- **Choice:** these versions, a Gradle version catalogue, the wrapper with its SHA-256 pinned, and Maven Central through Google's mirror (D-158). minSdk and targetSdk are decided in P006 from Indian device data; the spike used minSdk 26 and targetSdk 37.
- **Undo:** change the version catalogue.

## D-163 · The tests-first gate, from P001-A on
- **Status:** decided, 2026-12-08.
- **Evidence (measured):** the first build's gate is in this repository with its own tests (`scripts/gate.mjs`, `scripts/redlog.mjs`, `scripts/test/gate.test.mjs`; first-build decisions D-145 and V-38). P001-A.A version 1 shows why it is needed: its network-probe red run was made by putting old code back after the new code was written (independent review, `reports/P001-A.md`).
- **Choice:** `gate.config.json` names phase `P001-A`, base `a627e97` (the commit the gate was adopted at) and the ledger `evidence/redlogs`. From that commit, every production file that is added or changed needs a red log recorded by `scripts/redlog.mjs` before it changes; the recorder accepts only an assertion failure. `apps/android/` joins the production paths. Each later phase sets its own base first (V-39).
- **Disclosed:** files committed before the base (P001-A.A version 1, `scripts/p001/android-sdk.sh` of P001-A.I, `scripts/progress.py` of P001-A.PROG) were written without the gate. Each one's next change needs a red log first.
- **Undo:** move the base to a later commit, only by a new decision.
