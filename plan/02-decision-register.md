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
- **Status:** decided, 2026-12-08; evidence corrected twice the same day after the independent reviews of P001-A.A (version 1 missed the cgroup v1 memory limit; version 2 published a cgroup identifier, took the CPU count from a call that applies the CPU quota, and labelled a network policy "documented" that no reader could check).
- **Evidence (measured, `evidence/P001-A.A/facts.md`, rendered with `--from` from `facts.json`, one run at 2026-12-08T11:40Z with the default PATH, script version 3):** x86_64; 4 logical CPUs online and 4 in the process's affinity list (`Cpus_allowed_list` in `/proc/self/status`, what `nproc` shows); **cgroup hybrid** (memory and CPU are cgroup v1 controllers); **memory limit 13.35 GiB** (`memory.limit_in_bytes`, level 0: the process's own memory cgroup); **no CPU quota** (`cpu.cfs_quota_us`, level 0); 15.71 GiB of RAM in the machine; 251.97 GiB (270.6 GB) of disk in total for `/`; Ubuntu 24.04.5 LTS; kernel 6.18.44; no `/dev/kvm`; Node 22.23.5 by default and 24.22.3 at `/opt/node24`; Java 21.0.13.1; Gradle 8.14.3; Maven 3.9.11; PostgreSQL 16.15 client and server; FFmpeg 6.1.1; Python 3.13.18; curl 8.5.0; Docker client 29.9.3, `dockerd` installed but no daemon answering; Chromium 158.0.8127.88; git 2.43.0; gh 2.89.0; no Kotlin compiler outside Gradle. The Android command-line tools 24.0 and platform-tools 37.0.3 are present only because `scripts/p001/android-sdk.sh` installed them (P001-A.I).
- **Evidence (documented):** a session's VM is reclaimed after a period of inactivity, and a reopened session gets a fresh VM with its conversation history restored and its code cloned from GitHub; only work pushed to GitHub persists (Claude Code on the web documentation, https://code.claude.com/docs/en/claude-code-on-the-web, the introduction and "Environment expired", read 2026-12-08). The network policy is not recorded here: it belongs to each environment's settings, which a reader cannot check. What this container reaches is the measured probes in `facts.md` (D-158, D-159).
- **Consequences (inferred):**
  1. No Android emulator here (no KVM). Instrumented UI tests and emulator Macrobenchmark runs go to GitHub Actions runners, labelled `emulator`. Rival comparisons need real phones (CLAUDE.md section 2).
  2. The memory budget for a build (Gradle and Kotlin daemons, tests, PostgreSQL) is the 13.35 GiB limit, not the 15.71 GiB of RAM. Performance numbers name "4 CPUs, no quota".
  3. The engine's PostgreSQL runs from the installed 16.15 binaries; nothing is installed with apt at session start.
  4. Node 24 is used for the engine by putting `/opt/node24/bin` first on `PATH` (the root `package.json` requires Node 24).
  5. Every machine-specific setup must live in a re-runnable script in the repository, because the container does not persist.
- **Undo:** on any new platform, re-run `node scripts/p001/platform-facts.mjs > facts.json` and `node scripts/p001/platform-facts.mjs --md --from facts.json > facts.md`; the newer measurement wins.

## D-158 · Maven Central through Google's mirror, with checksum verification
- **Status:** decided; applied in the P001-A.I spike (version 2, 8 Dec 2026), applies to the app from P006. Reason corrected 2026-12-08 after the second review of P001-A.A: "byte-identical" had no source.
- **Evidence (measured):** `evidence/P001-A.A/maven-probe.txt` (2026-12-08T11:34Z; the command is in `maven-probe.sh`, with `curl -q` so that no curl config file is read): 20 sequential GETs of the same file from each host. `repo.maven.apache.org` answered 200 on 9 and HTTP 429 (rate limited) on 11; Google's mirror `maven-central.storage-download.googleapis.com` answered 200 on all 20. Earlier the same day: 3 and 17 (09:11Z), and 8 and 12 (version 1, command not saved). In `facts.md` (11:40Z), Maven Central answered 206, 429, 429 and the mirror 206 on 3 of 3.
- **Evidence in the spike (measured, `evidence/P001-A.I/`):** `spike-project/settings.gradle.kts` lists `google()`, then the mirror, then `mavenCentral()` (and the Gradle plugin portal for plugins). `spike-project/gradle/verification-metadata.xml` (198,598 bytes) holds 442 components and 754 SHA-256 checksums, `verify-metadata` true and `verify-signatures` false (`counts.txt`). It was generated from a cold build of all four targets with `./gradlew --write-verification-metadata sha256 :androidApp:assembleDebug :androidApp:assembleRelease :baselineprofile:assemble :macrobenchmark:assemble` (`build-verification-metadata.log`); every later build ran with verification on, cold, warm and offline (`build-*.log`, `build-times.txt`).
- **Evidence (documented):** the mirror's own page, https://maven-central.storage.googleapis.com/index.html (read 2026-12-08), says "The mirror is created using the Storage Transfer Service", "We are currently mirroring the repo 12 times a day for the Americas bucket and 4 times / day for EU & Asia", and "This is not an officially supported Google product." It says nothing about its files being identical to Maven Central's, so that is **not verified**.
- **Options:** (a) `mavenCentral()` only; (b) Google's Maven Central mirror first, `mavenCentral()` as the fallback; (c) a self-hosted repository manager that caches Maven Central.
- **Choice:** (b), with Gradle dependency verification (SHA-256 in `gradle/verification-metadata.xml`): an artifact whose checksum differs fails the build, whichever host served it. Signatures are not checked (checksums only). A dependency change regenerates the file with the command above, or the build fails.
- **Reason:** intermittent 429s from Maven Central would make builds flaky. Whether the mirror's files equal Maven Central's is not verified (its page makes no such statement, and it copies a few times a day); dependency verification is the guard, and `mavenCentral()` as the fallback serves a file the mirror does not have yet (Gradle searches repositories in the order they are declared).
- **Undo:** delete the mirror line from `settings.gradle.kts`; to stop verification, delete `gradle/verification-metadata.xml`.

## D-159 · Tools published only on GitHub releases
- **Status:** decided, 2026-12-08; corrected twice the same day after the reviews of P001-A.A.
- **Evidence (measured, `evidence/P001-A.A/facts.md`, 2026-12-08T11:40Z, `curl -q`, 3 attempts each):** GitHub release downloads answer: `https://github.com/JetBrains/kotlin/releases/download/v2.1.0/kotlin-compiler-2.1.0.zip` gave 206 on 3 of 3. The API root `https://api.github.com/` gave 200 on 3 of 3. The web root `https://github.com/` gave 400 on 3 of 3; builds need no web pages, and the cause was not looked into. Nothing else about GitHub is measured or claimed here. Version 1 of this decision took a refused web page for refused downloads; it was wrong.
- **Choice:** prefer tools distributed through package registries (npm, Maven, Google Maven, PyPI, the Ubuntu archive). A tool published only as a GitHub release asset is downloaded by URL and checked against its published checksum. A public repository is attached read-only with `add_repo` only when its source or install script must be read (CLAUDE.md D1), and that is recorded here.
- **Undo:** not applicable.

## D-160 · Order of CLAUDE.md section 10 steps
- **Status:** decided, 2026-12-08. Also recorded as conflict C-005.
- **Evidence:** CLAUDE.md D8 requires a full-suite baseline before any change; the inherited suite needs Node 24, an install and PostgreSQL before most of its layers can run.
- **Choice:** P001-A.A (it only adds files) ran first, with the inherited harness layer as its baseline (45 tests: 39 pass, 6 fail). The legacy move (step 4, pocket `P001-A.S4`) runs after the inherited suite's other layers can be baselined, so its before and after runs are complete.
- **Undo:** not applicable.

## D-161 · Android SDK through the Android CLI, pinned and checked, metrics off
- **Status:** decided, 2026-12-08; version 2 after the independent review of P001-A.I (49 findings).
- **Evidence (measured, `evidence/P001-A.I/`):**
  - Command-line tools 24.0, the newest stable, ship `sdkmanager` as a wrapper: it prints "The SDK Manager CLI tool (sdkmanager) is deprecated. Android CLI will be used instead.", says `--licenses` is "no longer needed", needs the network for `--list_installed`, and runs the Android CLI without `--no-metrics`, leaving analytics files (2 after `--version`, 4 after `--list_installed`) (`cli-versions.txt`). Command-line tools 20.0, 21.0 and 22.0 still ship the Java `sdkmanager`; 23.0 is the first wrapper (`sdkmanager-versions.txt`).
  - Their `bin/android` is a launcher (1.0.15498356), not the CLI: at first use it downloads the newest CLI from a `latest` URL with no checksum (`cli-behaviour.txt`, part 4), and the CLI unpacks 216 MB of bundles into its home besides its own 65 MB (part 3). The script instead downloads CLI 1.1.17123800 from its versioned URL, checks Google's published SHA-256 (67,174,816 bytes, `sdk-installed.txt`) and puts it where the launcher looks (`<sdk>/.android/bin/android-cli`), so the launcher never downloads. The CLI does not update itself: an older CLI placed there only says that a newer one exists and stays as it was (part 1).
  - The Android Gradle Plugin 9.5.3 builds with build-tools 36.0.0 when a module sets no `buildToolsVersion`: `DEFAULT_BUILD_TOOLS_REVISION` = `MIN_BUILD_TOOLS_REV` = "36.0.0" in `com.android.builder.core.ToolsRevisionUtils` of `builder-9.5.3.jar`, read with javap after checking the jar's SHA-1 (`agp-build-tools.txt`). Version 1 installed 37.0.0, and its first build downloaded 36.0.0 by itself.
  - The CLI accepts `<package>@<version>` but installs only what Google's manifest lists; its stable channel lists one platform-tools (37.0.3), and `platform-tools@37.0.2` installs nothing, with exit 0 (`platform-tools-channel.txt`). The CLI also exits 0 for an unknown package and says so only on stdout (`cli-behaviour.txt`, part 2), so the script checks the result itself (R8).
  - Install from zero 9.485 s, exit 0, the caller's HOME untouched (`install-1.log`); a second run 0.061 s, `--check` 0.057 s (`install-2.log`); installed: command-line tools 24.0, platform-tools 37.0.3, `platforms;android-37.2`, build-tools 36.0.0, and no analytics folder (`sdk-installed.txt`). No Gradle build then installed an SDK package, and an offline build passed (`build-times.txt`).
- **Metrics:** `--no-metrics` works per call; the CLI's `--help` offers no lasting opt-out (`cli-versions.txt`). Every call the script makes carries it (unit test R7), and its install leaves no analytics folder. It does not cover other calls: the 24.0 `sdkmanager` wrapper leaves analytics files (`cli-versions.txt`). The review of version 1 found 2 records in `/root/.android/cli/analytics` (8 Dec, 08:03 to 08:19 UTC) that no saved call explains; this rework wrote nothing there (every run used a temporary HOME), so what to do with them is an owner action.
- **Sources (check 6; `evidence/P001-A.I/version-sources.sh` read the pins from the script itself, 2026-12-08T11:51:06Z, `version-sources.txt`):**
  - Google's SDK manifest https://dl.google.com/android/repository/repository2-3.xml (stable = on its stable channel, no preview, no codename): command-line tools 24.0 the newest, archive `commandlinetools-linux-17093898_latest.zip` with SHA-1 `004febf4fc1c08a429c3a8bb9811ce5b48c69652`; `platforms;android-37.2` the newest platform; `build-tools;36.0.0` listed (the newest is 37.0.0); platform-tools 37.0.3 (the dev channel lists 37.0.4).
  - The CLI's newest version, 1.1.17123800: https://dl.google.com/android/cli/latest/linux_x86_64/METADATA; its SHA-256 `1350e4f182015b833f5e9e80ca7cde8d14f9f6078d110d44fbef87b21556c93f`: https://dl.google.com/android/cli/1.1.17123800/linux_x86_64/android-cli.sha256.
  - AGP's default build-tools: https://dl.google.com/dl/android/maven2/com/android/tools/build/builder/9.5.3/builder-9.5.3.jar.
- **Options:** (a) the Java `sdkmanager` of command-line tools 22.0 or older (outdated tools on a deprecated path); (b) the `sdkmanager` of 24.0 (a wrapper that runs the CLI with metrics on); (c) the Android CLI, pinned by version and SHA-256 and called directly with `--no-metrics`.
- **Choice:** (c). `scripts/p001/android-sdk.sh` installs into `$ANDROID_HOME` (default `$HOME/android-sdk`): command-line tools 24.0 (SHA-1 checked), CLI 1.1.17123800 (SHA-256 checked), then `platform-tools`, `platforms;android-37.2` and `build-tools;36.0.0` with `android --no-metrics sdk install`. platform-tools is not pinned: the CLI installs the one Google's stable channel lists, and the installed revision is measured. `--check` requires all five items; everything the install writes stays in the SDK folder. The SDK terms are accepted on this build machine by using the tools, as on every CI runner; the CLI shows the link (developer.android.com/studio/terms) on first use.
- **Reason:** every path in the current tools runs the CLI, even `sdkmanager`; pinning it and checking its SHA-256 makes the install repeatable and stops the launcher's unchecked download. build-tools 36.0.0 is what the build uses, so a passing `--check` means the build downloads no SDK package. Metrics are not needed and are kept off.
- **Undo:** pin command-line tools 22.0 or older (20.0 included; `sdkmanager-versions.txt`) and install the same packages with its Java `sdkmanager --install`, accepting the licences with `sdkmanager --licenses`.

## D-162 · The Android toolchain (versions)
- **Status:** planned; applies from the app shell (P006). Proven in the P001-A.I spike (version 2, 8 Dec 2026).
- **Evidence (measured, `evidence/P001-A.I/`):** the spike is kept as a buildable tree (`spike-project/`, 18 files: build files, the version catalogue, the wrapper, `verification-metadata.xml` and 6 source files). Against an SDK installed from zero by D-161's script, a Kotlin Multiplatform project (`shared` plus `androidApp`, with `baselineprofile` and `macrobenchmark` modules) builds a debug APK and an R8 (full mode) release APK, installs no SDK package, and builds offline. Wall-clock times (`build-times.txt`; cold = fresh GRADLE_USER_HOME so every dependency is downloaded, clean project, `--no-build-cache`, new daemon; warm = the same command again after `clean`): `:androidApp:assembleDebug` cold 128.593 s, warm 8.057 s, offline 6.979 s; `:androidApp:assembleRelease` cold 152.300 s, warm 54.822 s. APKs (`apk-sizes.txt`, `release-apk-analyze.txt`): debug 15,927,477 bytes; release 1,384,822 bytes, download size 1,230,187 bytes, dex 2,233,872 bytes.
- **Sources (check 6; `evidence/P001-A.I/version-sources.sh` read every version from the spike's `gradle/libs.versions.toml` and `gradle-wrapper.properties`, 2026-12-08T11:51:06Z, `version-sources.txt`):** all 11 libraries with a version and all 6 plugins (through their plugin markers) equal the newest stable version listed; 2 libraries take their version from the Compose BOM; Gradle 9.9.3 is current and the wrapper's SHA-256 equals Gradle's published one.
  - androidx.compose:compose-bom 2026.12.00: https://dl.google.com/dl/android/maven2/androidx/compose/compose-bom/maven-metadata.xml
  - androidx.activity:activity-compose 1.13.0: https://dl.google.com/dl/android/maven2/androidx/activity/activity-compose/maven-metadata.xml
  - androidx.lifecycle:lifecycle-runtime-compose 2.11.1: https://dl.google.com/dl/android/maven2/androidx/lifecycle/lifecycle-runtime-compose/maven-metadata.xml
  - androidx.media3:media3-exoplayer, media3-exoplayer-hls and media3-ui-compose 1.11.1: https://dl.google.com/dl/android/maven2/androidx/media3/media3-exoplayer/maven-metadata.xml (and the same path for the other two)
  - androidx.profileinstaller:profileinstaller 1.4.1: https://dl.google.com/dl/android/maven2/androidx/profileinstaller/profileinstaller/maven-metadata.xml
  - org.jetbrains.kotlinx:kotlinx-coroutines-core 1.11.0: https://maven-central.storage-download.googleapis.com/maven2/org/jetbrains/kotlinx/kotlinx-coroutines-core/maven-metadata.xml
  - androidx.benchmark:benchmark-macro-junit4 1.5.0: https://dl.google.com/dl/android/maven2/androidx/benchmark/benchmark-macro-junit4/maven-metadata.xml
  - androidx.test.ext:junit 1.3.0: https://dl.google.com/dl/android/maven2/androidx/test/ext/junit/maven-metadata.xml
  - androidx.test.uiautomator:uiautomator 2.4.1: https://dl.google.com/dl/android/maven2/androidx/test/uiautomator/uiautomator/maven-metadata.xml
  - Plugins com.android.application, com.android.test and com.android.kotlin.multiplatform.library 9.5.3: https://dl.google.com/dl/android/maven2/com/android/application/com.android.application.gradle.plugin/maven-metadata.xml (and the same path for the other two)
  - Plugins org.jetbrains.kotlin.multiplatform and org.jetbrains.kotlin.plugin.compose 2.5.0: https://maven-central.storage-download.googleapis.com/maven2/org/jetbrains/kotlin/multiplatform/org.jetbrains.kotlin.multiplatform.gradle.plugin/maven-metadata.xml (and the same path for the other)
  - Plugin androidx.baselineprofile 1.5.0: https://dl.google.com/dl/android/maven2/androidx/baselineprofile/androidx.baselineprofile.gradle.plugin/maven-metadata.xml
  - Gradle 9.9.3: https://services.gradle.org/versions/current; its SHA-256: https://services.gradle.org/distributions/gradle-9.9.3-bin.zip.sha256
- **What the spike taught (measured unless labelled):**
  1. Compose 1.13 requires compileSdk 37.1 or later, so the SDK has `platforms;android-37.2` and modules use compileSdk 37 with minor level 2 (`compileSdkMinor = 2` in app and test modules; `compileSdk { version = release(37) { minorApiLevel = 2 } }` in the Kotlin Multiplatform library).
  2. The Kotlin Multiplatform Android library block is now `kotlin { android { } }`; `androidLibrary { }` is deprecated.
  3. AGP 9.5.3 needs Gradle 9, so the Gradle wrapper is generated in an empty folder with the machine's Gradle 8.14.3 and copied in.
  4. AGP 9.5.3 builds with build-tools 36.0.0 by default (D-161).
  5. Every build warns that the `commonTest` source set is not added to any compilation; (inferred) tests in `shared/src/commonTest` will not run until host tests are switched on for the Android target, which P006 must do for `shared/`.
  6. Without an NDK, `libandroidx.graphics.path.so` is packaged unstripped (4 copies, 35,592 bytes); P006 decides whether to pin an NDK.
  7. Java takes `user.home` from the password database, not from `$HOME`, so builds set `ANDROID_USER_HOME` and `-Duser.home` to keep AGP's `.android` folder out of the real home (version 1's builds wrote `/root/.android`).
  8. Gradle suggests the configuration cache; the spike leaves it off, so the warm times are without it.
- **Options:** (a) the newest stable version of each on 8 Dec 2026; (b) the previous stable minor line of each, one release older.
- **Choice:** (a): these versions, a Gradle version catalogue, the wrapper with its SHA-256 pinned, Maven Central through Google's mirror and dependency verification (D-158). minSdk and targetSdk are decided in P006 from Indian device data; the spike used minSdk 26 and targetSdk 37.
- **Reason:** the newest stable versions build together here, cold, warm and offline (measured); (inferred) starting on the newest line puts the first forced upgrade furthest away, and the previous line would gain nothing the spike needed.
- **Undo:** change the version catalogue and regenerate `gradle/verification-metadata.xml` (D-158).

## D-163 · The tests-first gate, from P001-A on
- **Status:** decided, 2026-12-08.
- **Evidence (measured):** the first build's gate is in this repository with its own tests (`scripts/gate.mjs`, `scripts/redlog.mjs`, `scripts/test/gate.test.mjs`; first-build decisions D-145 and V-38). P001-A.A version 1 shows why it is needed: its network-probe red run was made by putting old code back after the new code was written (independent review, `reports/P001-A.md`).
- **Choice:** `gate.config.json` names phase `P001-A`, base `a627e97` (the commit the gate was adopted at) and the ledger `evidence/redlogs`. From that commit, every production file that is added or changed needs a red log recorded by `scripts/redlog.mjs` before it changes; the recorder accepts only an assertion failure. `apps/android/` joins the production paths. Each later phase sets its own base first (V-39).
- **Disclosed:** files committed before the base (P001-A.A version 1, `scripts/p001/android-sdk.sh` of P001-A.I, `scripts/progress.py` of P001-A.PROG) were written without the gate. Each one's next change needs a red log first.
- **Undo:** move the base to a later commit, only by a new decision.

## D-164 · Two test seams in `scripts/p001/platform-facts.mjs`
- **Status:** decided, 2026-12-08 (P001-A.A version 3).
- **Problem:** the script reads this machine and the network. Its tests need facts this machine cannot show (a CPU quota, a cgroup v2 tree, an affinity list smaller than the CPU count, malformed `mountinfo` lines) and probes that finish in seconds against a local server, including a host that never answers.
- **Options:** (a) no seams: test only what this machine shows, which leaves the CPU quota, cgroup v2 and the deadline untested; (b) export the readers and inject fakes, which turns the script into a library plus a command and adds code paths that only tests use; (c) two environment variables, each read in one place, with the real value as the default.
- **Choice:** (c). `FACTS_PROC` (default `/proc`): `self/mountinfo`, `self/cgroup` and `self/status` are read under it. `FACTS_HOSTS`: a JSON file `{"deadlineSeconds": n, "hosts": [{"name", "url", "purpose"}]}` that replaces the host list and the 120-second deadline. Version 2's third variable, `FACTS_DEADLINE_SECONDS`, is removed: the deadline is a field of the `FACTS_HOSTS` file.
- **Evidence (measured):** the 21 tests in `scripts/test/p001-platform-facts.test.mjs` use them; `evidence/P001-A.A/facts.json` was measured without them. Every requirement they open to testing is held by a test that a planted defect breaks (`evidence/P001-A.A/mutations.txt`).
- **Consequence:** a run with either variable set describes a fixture, not the machine. Evidence runs never set them, and the evidence command lines name none.
- **Undo:** delete the two reads; the tests that need fixtures go with them.
