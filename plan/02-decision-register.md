# Decision register (Kotlin era, from 8 Dec 2026)

Every technical and visual decision is recorded here (CLAUDE.md section 8), with the options, the evidence, the choice, the reason, and how to undo it.

- **Numbering continues** from the first build's register, which ends at D-153: `memory/product/plan/02-decision-register.md` (Emergent era, D-01 to D-153). Those entries are reference only where CLAUDE.md changes the platform or stack; `plan/maps/guide/core.md` at bab9f46 (section 5) marks each D-122 to D-153 as still valid, superseded, or needing a new decision.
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
- **Choice:** (b), done without flooding the builder's context: parallel reader agents read every page of the four books, every guide part and phase, the first build's code and the legacy app, and write maps to `plan/maps/` (history keeps them at bab9f46). Each later pocket still reads lean (CLAUDE.md section 7): its map entry first, then the exact pages.
- **Reason:** the owner asked for it, and a verified map prevents mistakes in 200 phases.
- **Undo:** delete `plan/maps/` (D-178 did; history keeps them at bab9f46); nothing else depends on it.

## D-157 · The build platform is a Claude Code cloud container (P001-A.A facts)
- **Status:** decided, 2026-12-08; evidence corrected twice the same day after the independent reviews of P001-A.A (version 1 missed the cgroup v1 memory limit; version 2 published a cgroup identifier, took the CPU count from a call that applies the CPU quota, and labelled a network policy "documented" that no reader could check). Re-measured 2026-12-09 by version 4e (the run below); version 4's raw output (D-169) also changes the Undo.
- **Evidence (measured, `evidence/P001-A.A/facts.txt`: one run of `bash scripts/p001/platform-facts.sh` at 2026-12-09T17:16:19Z, at commit 07a6af4 (the script as committed in 3ca4490), default PATH; `facts.md` sets each value beside GUIDE Part 4):** x86_64 and kernel 6.18.44 (facts.txt:8); `nproc` 4 and `nproc --all` 4 (:11, :14); 15.71 GiB of RAM (`MemTotal` 16473380 kB, :17); 270553174016 bytes (251.97 GiB) of disk for `/`, 31264124928 bytes available, with `/home/user` and `/tmp` on the same `/` (:20-23); Ubuntu 24.04.5 LTS (:26); no `/dev/kvm` (:28-29); **cgroup hybrid**: memory and CPU are cgroup v1 controllers, and cgroup2 is mounted only at `/sys/fs/cgroup/unified` (:34-43); **memory limit 13.35 GiB**: `memory.limit_in_bytes` is 14338428928 in the process's own memory cgroup and 9223372036854771712 in each of the three levels above it up to the mount (:49), a value read as no limit [inferred: it is 2^63 - 4096]; **no CPU quota**: `cpu.cfs_quota_us` is -1 and the period 100000 (:50-51), and the kernel's CFS bandwidth document says "A value of -1 for cpu.cfs_quota_us indicates that the group does not have any bandwidth restriction in place" (https://docs.kernel.org/scheduler/sched-bwc.html, read 2026-12-09); Node 22.23.5 by default and 24.22.3 at `/opt/node24` (:55-61); Python 3.13.18 (:63-65); git 2.43.0 (:67-69); gh 2.89.0 (:71-74); PostgreSQL 16.15 client and server (:76-78, :84-86); Docker client 29.9.3 (:80-82), `dockerd` installed (:133-134) and no `/var/run/docker.sock` (:146-147); curl 8.5.0 (:88-93); FFmpeg 6.1.1 (:95-97); npm 10.9.9, yarn 1.22.22 and pnpm 10.28.0, each line the name and version of its package.json (:109-119); `java` resolves into `/usr/lib/jvm/java-21-openjdk-amd64` (:121-122), and that JDK's `release` file says 21.0.13.1 (:136-137); Gradle 8.14.3 and Maven 3.9.11, by their install folders, never started (:124-128); no `kotlinc` on PATH (:130-131); Playwright's Chromium in the folder `chromium-1243` (:143-144; its version is not read, because the browser is not started). The Android command-line tools 24.0 and platform-tools 37.0.3 (:139-141) are in `$HOME/android-sdk`, the folder `scripts/p001/android-sdk.sh` (P001-A.I) installs into [inferred: put there by that script, not by the platform].
- **Evidence (documented):** Claude Code on the web (https://code.claude.com/docs/en/claude-code-on-the-web, "Environment expired", read 2026-12-09): "Cloud sessions stop after a period of inactivity and the session's VM is reclaimed"; reopening the session provisions "a fresh VM", which restores "your conversation history" and not "other background work that was still running or pending when the VM was reclaimed". The same page: "To let cloud sessions clone your code from GitHub and push branches, connect GitHub". That only work pushed to GitHub outlives a reclaimed VM is inferred from these sentences; the page does not say it in those words. Whether PostgreSQL comes back after a new container is P001-A.E's to check (D-195). The network policy is not recorded here: it belongs to each environment's settings, which a reader cannot check. What this container reaches is the measured probes in `facts.txt` (:149-199; D-158, D-159).
- **Consequences (inferred):**
  1. No Android emulator here (no KVM). Instrumented UI tests and emulator Macrobenchmark runs go to GitHub Actions runners, labelled `emulator`. Rival comparisons need real phones (`docs/CLAUDE-DETAIL.md` section 2, D-206).
  2. The memory budget for a build (Gradle and Kotlin daemons, tests, PostgreSQL) is the 13.35 GiB limit, not the 15.71 GiB of RAM. Performance numbers name "4 CPUs, no quota".
  3. The engine's PostgreSQL runs from the installed 16.15 binaries; nothing is installed with apt at session start.
  4. Node 24 is used for the engine by putting `/opt/node24/bin` first on `PATH` (the root `package.json` requires Node 24).
  5. Every machine-specific setup must live in a re-runnable script in the repository, because the container does not persist.
- **Undo:** on any new platform, run `bash scripts/p001/platform-facts.sh > evidence/P001-A.A/facts.txt` from the repository root, put the command and the commit on its first line, and rewrite `facts.md` by hand; the newer measurement wins.
- **Amended by D-223:** consequence 5 gains "The dev database lives, git-ignored, in the main checkout's root, shared by its worktrees, and `make testdb` rebuilds it in a new container (D-223)." (P001-A.E).

## D-158 · Maven Central through Google's mirror, with checksum verification
- **Status:** decided; applied in the P001-A.I spike (version 2, 8 Dec 2026), applies to the app from P006. Reason corrected 2026-12-08 after the second review of P001-A.A: "byte-identical" had no source. Evidence paths updated 2026-12-09 (D-170; P001-A.A version 4c); re-measured the same day by versions 4d and 4e.
- **Evidence (measured):** `evidence/P001-A.A/maven-probe.txt` (2026-12-08T11:34Z; its first line names its tool, `git show c5b3dae:evidence/P001-A.A/maven-probe.sh`, which runs `curl -q` so that no curl config file is read): 20 sequential GETs of the same file from each host. `repo.maven.apache.org` answered 200 on 9 and HTTP 429 (rate limited) on 11; Google's mirror `maven-central.storage-download.googleapis.com` answered 200 on all 20. Earlier the same day: 3 and 17 (09:11Z), and 8 and 12 (version 1, command not saved). In `evidence/P001-A.A/facts.txt` (2026-12-09T17:16Z, 3 attempts, first byte only), Maven Central answered 206 on 3 of 3 (facts.txt:164-166) and the mirror 206 on 3 of 3 (:167-169); in version 4d's run (14:43Z, `git show 34c2c15:evidence/P001-A.A/facts.txt`, the same lines), Maven Central answered 206, 429, 206.
- **Evidence in the spike (measured, `evidence/P001-A.I/`):** `spike-project/settings.gradle.kts` lists `google()`, then the mirror, then `mavenCentral()` (and the Gradle plugin portal for plugins). `spike-project/gradle/verification-metadata.xml` (198,598 bytes) holds 442 components and 754 SHA-256 checksums, `verify-metadata` true and `verify-signatures` false (`counts.txt`). It was generated from a cold build of all four targets with `./gradlew --write-verification-metadata sha256 :androidApp:assembleDebug :androidApp:assembleRelease :baselineprofile:assemble :macrobenchmark:assemble` (`build-verification-metadata.log`); every later build ran with verification on, cold, warm and offline (`build-*.log`, `build-times.txt`).
- **Evidence (documented):** the mirror's own page, https://maven-central.storage.googleapis.com/index.html (read 2026-12-08), says "The mirror is created using the Storage Transfer Service", "We are currently mirroring the repo 12 times a day for the Americas bucket and 4 times / day for EU & Asia", and "This is not an officially supported Google product." It says nothing about its files being identical to Maven Central's, so that is **not verified**.
- **Options:** (a) `mavenCentral()` only; (b) Google's Maven Central mirror first, `mavenCentral()` as the fallback; (c) a self-hosted repository manager that caches Maven Central.
- **Choice:** (b), with Gradle dependency verification (SHA-256 in `gradle/verification-metadata.xml`): an artifact whose checksum differs fails the build, whichever host served it. Signatures are not checked (checksums only). A dependency change regenerates the file with the command above, or the build fails.
- **Reason:** intermittent 429s from Maven Central would make builds flaky. Whether the mirror's files equal Maven Central's is not verified (its page makes no such statement, and it copies a few times a day); dependency verification is the guard, and `mavenCentral()` as the fallback serves a file the mirror does not have yet (Gradle searches repositories in the order they are declared).
- **Undo:** delete the mirror line from `settings.gradle.kts`; to stop verification, delete `gradle/verification-metadata.xml`.
- **Amended by D-217:** `counts.txt` left `evidence/` (P001-A.I version 3c; D-170, D-177). The two counts of "Evidence in the spike" are `grep -c '<component '` (442) and `grep -c '<sha256 '` (754) on `evidence/P001-A.I/spike-project/gradle/verification-metadata.xml`; the old file is `git show 4ff4671:evidence/P001-A.I/counts.txt`.
- **Amended by D-170:** P001-A.W deleted `evidence/P001-A.I/spike-project/` at 50bf158. "Evidence in the spike" and the two counts above read the tree at 4be918d: `git show 4be918d:evidence/P001-A.I/spike-project/<path>`, or the whole tree with `git archive 4be918d evidence/P001-A.I/spike-project` (`specs/P001-A.W/spec.md`).

## D-159 · Tools published only on GitHub releases
- **Status:** decided, 2026-12-08; corrected twice the same day after the reviews of P001-A.A; re-measured 2026-12-09 by P001-A.A version 4e, which probes neither the web root (version 4c) nor the API root (4d).
- **Evidence (measured, `evidence/P001-A.A/facts.txt`, 2026-12-09T17:16Z, `curl -q`, 3 attempts each, first byte only, redirects followed):** GitHub release downloads answer: `https://github.com/JetBrains/kotlin/releases/download/v2.1.0/kotlin-compiler-2.1.0.zip` gave 206 on 3 of 3 (facts.txt:182-184). Nothing else about GitHub is measured or claimed here. Version 1 of this decision drew a wrong conclusion about downloads; version 2 corrected it.
- **Choice:** prefer tools distributed through package registries (npm, Maven, Google Maven, PyPI, the Ubuntu archive). A tool published only as a GitHub release asset is downloaded by URL and checked against its published checksum. A public repository is attached read-only with `add_repo` only when its source or install script must be read (`docs/CLAUDE-DETAIL.md` D1, D-206), and that is recorded here.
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
- **Amended by D-217:** `--check` is gone (D-170, P001-A.I version 3). One check decides what is installed, all five items (P001-A.I R3), before the install and after the CLI runs. So the Choice's "`--check` requires all five items" reads "the install requires all five items", the Reason's "a passing `--check`" reads "an install that ends with `already installed`", and the Evidence's "`--check` 0.057 s" is version 2's (`install-2.log`).
- **Amended by D-217:** the CLI prints its notice of the SDK terms on stderr, and the script drops that stream (P001-A.I R4), so the Choice's "the CLI shows the link (developer.android.com/studio/terms) on first use" no longer holds for an install through the script. The script prints the link itself, `android-sdk: Android SDK terms of service and license agreement: https://developer.android.com/studio/terms`, before the CLI runs, on every run that installs (R1). The terms are accepted on this build machine under this decision.
- **Amended by D-217:** the Choice's "everything the install writes stays in the SDK folder" has two exceptions, both the CLI's (P001-A.I R7): its JVM creates `/tmp/hsperfdata_<user>` when it is missing and leaves it there, empty, whatever `java.io.tmpdir` says (`integration-green.log`); and the CLI writes its repository-index files, `repo-index<digits>.tmp` and `repo-index<digits>.tmp.part`, in `java.io.tmpdir` (`/tmp` unless `-Djava.io.tmpdir` is set; TMPDIR does not move it) and removes them before it exits, so that folder must be writable, otherwise the install exits 5 (the re-review of version 3c, break-it 0). curl reads no config file and prints nothing (`-q`, `-s`); the CLI runs with HOME, ANDROID_USER_HOME and the XDG folders inside the SDK, its stdout on stderr and its stderr dropped; a CLI that exits non-zero ends the install with exit 5 (R4, R7, R8).
- **Amended by D-217:** Sources: `version-sources.sh` left `evidence/` (D-170); it is `git show a161025:evidence/P001-A.I/version-sources.sh`, as `version-sources.txt` says.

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
- **Amended by D-217:** the Evidence's "download size 1,230,187 bytes" moves by a few bytes with the debug signing key that each new build home creates: about 1.23 MB (`apk-sizes.txt`; the second review of P001-A.I rebuilt it at 1,230,196 bytes). Item 7: builds also set `-Djava.io.tmpdir` inside the build's scratch folder, because the Kotlin daemon logs to java.io.tmpdir, which is /tmp otherwise, and its log holds the JVM's options (`build-times.txt`, problem 5). Sources: `version-sources.sh` is `git show a161025:evidence/P001-A.I/version-sources.sh` (D-170).
- **Amended by D-170:** the spike is no longer kept in the tree: P001-A.W deleted it at 50bf158, and `git archive 4be918d evidence/P001-A.I/spike-project` brings it back (`specs/P001-A.W/spec.md`).

## D-163 · The tests-first gate, from P001-A on
- **Status:** decided, 2026-12-08.
- **Evidence (measured):** the first build's gate is in this repository with its own tests (`scripts/gate.mjs`, `scripts/redlog.mjs`, `scripts/test/gate.test.mjs`; first-build decisions D-145 and V-38). P001-A.A version 1 shows why it is needed: its network-probe red run was made by putting old code back after the new code was written (independent review, `reports/P001-A.md`).
- **Choice:** `gate.config.json` names phase `P001-A`, base `a627e97` (the commit the gate was adopted at) and the ledger `evidence/redlogs`. From that commit, every production file that is added or changed needs a red log recorded by `scripts/redlog.mjs` before it changes; the recorder accepts only an assertion failure. `apps/android/` joins the production paths. Each later phase sets its own base first (V-39).
- **Disclosed:** files committed before the base (P001-A.A version 1, `scripts/p001/android-sdk.sh` of P001-A.I, `scripts/progress.py` of P001-A.PROG) were written without the gate. Each one's next change needs a red log first.
- **Undo:** move the base to a later commit, only by a new decision.

## D-164 · Two test seams in `scripts/p001/platform-facts.mjs`
- **Status:** decided, 2026-12-08 (P001-A.A version 3); superseded by D-169: version 4 deleted `scripts/p001/platform-facts.mjs` and both seams (be7e996, merged in 59cdf32).
- **Problem:** the script reads this machine and the network. Its tests need facts this machine cannot show (a CPU quota, a cgroup v2 tree, an affinity list smaller than the CPU count, malformed `mountinfo` lines) and probes that finish in seconds against a local server, including a host that never answers.
- **Options:** (a) no seams: test only what this machine shows, which leaves the CPU quota, cgroup v2 and the deadline untested; (b) export the readers and inject fakes, which turns the script into a library plus a command and adds code paths that only tests use; (c) two environment variables, each read in one place, with the real value as the default.
- **Choice:** (c). `FACTS_PROC` (default `/proc`): `self/mountinfo`, `self/cgroup` and `self/status` are read under it. `FACTS_HOSTS`: a JSON file `{"deadlineSeconds": n, "hosts": [{"name", "url", "purpose"}]}` that replaces the host list and the 120-second deadline. Version 2's third variable, `FACTS_DEADLINE_SECONDS`, is removed: the deadline is a field of the `FACTS_HOSTS` file.
- **Evidence (measured, version 3 at 68c4767):** 13 of the 21 tests in `scripts/test/p001-platform-facts.test.mjs` use them; the other 8 run with `--no-network` or a refused flag. `evidence/P001-A.A/facts.json` was measured without them. Every requirement they open to testing is held by a test that a planted defect breaks (`evidence/P001-A.A/mutations.txt`). Each file: `git show 68c4767:<path>`.
- **Consequence:** a run with either variable set describes a fixture, not the machine. Evidence runs never set them, and the evidence command lines name none.
- **Undo:** delete the two reads; the tests that need fixtures go with them.

## D-165 · Test evidence is the test runner's JUnit XML (Node 24 only)
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`); applies from P001-A.PROG version 4.
- **Evidence (measured):**
  - The run: `node --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit --test-reporter-destination=out.xml a.test.mjs`, on Node v24.22.3.
    - It exits 1 on a failing test and still prints the spec report.
    - The XML holds `<testcase name="R1 passes">` and `<testcase name="R2 fails">`, with `<failure type="testCodeFailure">` (evidence/simplicity-audit/synthesis/junit-check/out.xml).
  - Node gives every failure that one type; only the failure body says AssertionError (evidence/simplicity-audit/refute-process/notes.md:12).
  - Gradle 8.14.3 writes one XML per class and leaves the old XML when the task is UP-TO-DATE (evidence/simplicity-audit/refute-process/notes.md:13).
  - Node 24 writes absolute `file=` paths (evidence/simplicity-audit/refute-process/notes.md:39).
  - 11 scripts parse human test output today (evidence/simplicity-audit/cut-process/notes.md:50-51).
  - package.json:14-15 already pins Node ">=24 <25".
- **Options:** (a) keep `tests.txt` with the spec reporter's human output, read by regular expressions; (b) the test runner's JUnit XML, with the spec reporter still on stdout for people; (c) TAP.
- **Choice:**
  - `evidence/<pocket>/tests/` holds the runner's XML, unedited, plus `run.txt` with the command, its start time and its exit code. The spec reporter stays on stdout for people.
  - `judge()` works per runner:
    - Node: the failure body contains AssertionError or ERR_ASSERTION.
    - JUnit: the failure type is AssertionError, AssertionFailedError or ComparisonFailure.
    - pytest: a `<failure>`, not an `<error>`.
  - Gradle runs use `--rerun`, and every testsuite timestamp must be later than the start time.
  - Record in the main checkout, so `file=` never holds a scratch path.
  - Node 22 and TAP support are dropped.
- **Reason:** one machine-readable format replaces 11 output parsers and 4 formats; names, skips and failures are structured, so a comment-only name or a printed fake pass line cannot count as a test; Node 24 is already the pinned engine.
- **Undo:** re-record `tests.txt` with the spec reporter; version 2's reader is on `tribe`.

## D-166 · progress.py version 4: about 280 typed lines, and a 4-column ledger
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`). P001-A.PROG version 4 carries it and replaces the unmerged version 3 (branch rework-PROG3).
- **Evidence (measured):**
  - Size today:
    - Version 3 at bdcf5d4: 849 code lines, 312 decision points, 92 functions, and a 1,154-line test (commands in `evidence/simplicity-audit/REPORT.md` section 5).
    - Version 2 on `tribe`: 483 lines, 195 decision points, 46 functions, and a 296-line test.
  - The cutter's sketch has 270 lines, 106 decision points and a highest function complexity of 5. It gives the same check 2 and 3 verdicts on all 4 committed runs (evidence/simplicity-audit/cut-tooling/notes.txt:23-25).
  - Command checking:
    - A whitelist regex refuses 10 of 10 forgeries, while v3's grammar accepts 6 (evidence/simplicity-audit/refute-tooling/notes.txt:38-39).
    - The extended regex below accepts both real command shapes, and refuses all 12 forgeries I tried: `;` chains, `$(...)`, backticks, `||`, `--import`, `NODE_OPTIONS`, `PATH=fakebin`, `fakebin/node`, `/tmp` and `../` test files, a reporter module, and an XML destination outside `evidence/`.
  - `git rev-parse --git-path progress.lock` gives a different file in each worktree (evidence/simplicity-audit/cut-process/notes.md:30).
  - A detached worktree takes 0.36-0.44 s to add (evidence/simplicity-audit/refute-tooling/notes.txt:46).
  - Dropping the two derived columns saves 29,855 of 186,229 bytes (evidence/simplicity-audit/refute-process/notes.md:29).
  - Node 24 has no XML parser: `node -p "[require('module').builtinModules.filter(m=>/xml|sax|dom/i.test(m)), typeof DOMParser, process.version]"` prints `[ [ 'domain' ], 'undefined', 'v24.22.3' ]`. Python 3.13.18 has `xml.etree.ElementTree`.
- **Options:** (a) merge version 3 (849 code lines, 312 decision points); (b) version 4 from the cutter's sketch, about 280 typed lines, reading JUnit XML; (c) a TypeScript rewrite (refuted: Node 24 has no XML parser).
- **Choice:**
  - Rewrite from the sketch in typed Python, checked by mypy `--strict` and ruff `ANN` and `C901`.
  - Check 4 (the re-check) runs in one `git worktree add --detach <tmp> HEAD` per run, with a minimal environment and a timeout that kills the whole process group.
  - Check 1 is one `git log --full-history --format=%x00%H --name-only HEAD -- evidence`, and a shallow clone is refused.
  - A recorded command must fully match:
    `(PATH=/opt/node24/bin:\$PATH )?node --test( --test-reporter=(spec|junit)| --test-reporter-destination=(stdout|evidence/[\w.-]+/tests/[\w.-]+\.xml)| --test-concurrency=\d+| --test-timeout=\d+)*( [\w-][\w.-]*(/[\w-][\w.-]*)*\.test\.m?js)+`
  - Ledger writes:
    - A 3-line flock on a lock file in `git rev-parse --git-common-dir`.
    - The ledger is re-read before each write, written to a unique temp file, and moved into place with `os.replace`.
  - The pocket's kind comes from D-167.
  - A 2-line file-level skip-marker check stays until the ESLint skip rules run in CI (D-176).
  - The ledger columns are `id, title, status, commit`.
- **Reason:** the owner's rules 15 and 16; the sketch gives the same verdicts on all 4 committed runs, and its whitelist refuses every forgery tried, while version 3's grammar accepts 6 of 10; checks 1 to 4 stay.
- **Undo:** version 2 is on `tribe`; version 3 stays on the local branch `rework-PROG3` (8fcb038, not pushed) while this session lasts.

## D-167 · The done-check depends on the pocket's kind, and the script computes the kind
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`); P001-A.PROG version 4 carries it; CLAUDE.md T19.
- **Evidence (measured):**
  - 961 of the 3,730 rows (561 document steps and 400 prove pockets, 25.8%) have no natural test (evidence/simplicity-audit/cut-process/notes.md:47).
  - scripts/progress.py:303-323 asks every done row for `tests.txt` and spec-named tests.
  - The self-declared "Changes a screen" line (scripts/progress.py:316) fails open, and all four specs say no.
- **Options:** (a) every row needs `tests.txt` and spec-named tests; (b) the builder declares each pocket's kind; (c) the script computes the kind from the commit's paths and the title.
- **Choice:** the kind is computed, never chosen:
  - code: the pocket's commit changes anything under `apps/`, `packages/`, `db/` or `scripts/`. Checks 1 to 3 apply.
  - run: the title is Converge, Evidence and close, Speed and lightness, or a prove pocket. Check 1 applies, plus the committed raw output of its step, linked from the report or `gates/<phase>.md`.
  - doc: anything else. Check 1 applies to the committed document.
  - A commit that changes a screen file must also change that screen's goldens. The "Changes a screen" line goes.
- **Reason:** 961 rows have no natural test, so (a) forces invented tests; a declared kind fails open (all four specs answered no to "Changes a screen"); a computed kind cannot be chosen to dodge a check.
- **Undo:** every row needs a tests file again.

## D-168 · The full-suite proof compares test names, without verify-steps or compare-steps
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`). P001-A.B version 3 carries it (it retires verify-steps and B's R4), and so does P001-A.S4 (it drops compare-steps). CLAUDE.md T2.
- **Evidence (measured):**
  - Sizes (commands in `evidence/simplicity-audit/REPORT.md` section 5):
    - verify-steps version 2 at wt-B2 a805ded: 201 code lines and 49 decision points; its test, 619 and 37.
    - compare-steps at wt-S4: 86 lines and 23 decision points.
  - The 42-line sketch brought back both review blockers (evidence/simplicity-audit/refute-tooling/notes.txt:12-17).
  - `make -k` keeps going and prints one `make: *** [Makefile:N: target] Error N` line per failing target (evidence/simplicity-audit/refute-tooling/notes.txt:57-59).
  - Makefile:24-25 chains five test layers with `&&`.
  - Makefile:5 lists every verify step.
  - The baseline is not green: 83 tests and 7 inherited failures at 75c1b25 (evidence/simplicity-audit/refute-process/notes.md:17).
  - GitHub keeps Actions logs at most 90 days in a public repository (evidence/simplicity-audit/refute-process/notes.md:18).
- **Options:** (a) verify-steps and compare-steps (version 2: 201 and 86 code lines, a 619-line test); (b) a 42-line runner (refuted: it brings back both review blockers); (c) `make -k -s verify` with JUnit XML per layer, compared by `comm -23` on the names of passing tests.
- **Choice:**
  - Every test layer writes JUnit XML into `evidence/suite/<commit>/`. The `test` recipe loops over the layers instead of chaining them.
  - Run it once per commit, in the main checkout, with `make -k -s verify` (add `-o testdb` when the disposable database is already running). Keep the XML in git.
  - The proof is `comm -23` of the sorted names of passing tests at the two commits. `scripts/progress.py names <dir>` uses the same XML reader. The result must be empty, or explain each name.
  - Inherited failures are listed by name, each with the pocket that will fix it.
- **Reason:** (c) needs no tool code and proves more: every passing test by name, not two summary lines; both review blockers of verify-steps disappear with the runner.
- **Undo:** `scripts/verify-steps.mjs` version 1 is in `tribe`'s history; compare-steps and verify-steps version 2 were never merged (local branches `s4` at d4ed0ff and `rework-B2` at 7c8d623).
- **Amended by D-219:** P001-A.B version 3 retired `scripts/verify-steps.mjs` and made the `test` recipe run every layer; the per-layer JUnit XML in `evidence/suite/<commit>/`, `progress.py names <dir>` and the `comm -23` proof move to P001-A.S4's re-aim.

## D-169 · Platform facts are raw command output
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`). P001-A.A version 4 carried it (be7e996, merged in 59cdf32); versions 4c, 4d and 4e answer version 4's review and its two re-reviews. It supersedes D-164 and changes D-157's Undo. The script is 36 code lines at version 4e (about 40, as chosen). The test is 121 code lines, 303 when formatted at printWidth 100 (D-176), against the Choice's "about 60 test lines": those were sized for four checks, and the pocket has nine requirements (R1 to R7, R9, R10), each with a test, plus the checks four reviews asked for (`evidence/P001-A.A/lint.txt` parts 6 and 7; the test's last change is 2169432).
- **Evidence (measured):**
  - scripts/p001/platform-facts.mjs at 673e2a0: 467 code lines, 176 decision points and 118 functions; its test has 826 code lines (`evidence/simplicity-audit/REPORT.md` section 5).
  - A 36-line shell sketch gives the same memory limit and CPU quota as `facts.md`, prints no cgroup identifier, and scans clean (evidence/simplicity-audit/cut-tooling/notes.txt:29-30).
  - `yarn --version` writes 3 files under `/tmp/v8-compile-cache-0`, against A's R6 "creates no file anywhere" (evidence/simplicity-audit/refute-tooling/notes.txt:32-33).
- **Options:** (a) keep `platform-facts.mjs` version 3 (467 code lines, 176 decision points, an 826-line test); (b) a shell script of about 40 lines whose raw output is committed.
- **Choice:**
  - A shell script of about 40 lines prints the facts. Versions come from package.json and the lock files, never from running npm, yarn or pnpm. The raw output and the command are committed.
  - No JSON renderer, and no `FACTS_PROC` or `FACTS_HOSTS` seams.
  - About 60 test lines check that a planted secret variable and the `JAVA_TOOL_OPTIONS` banner are never printed, that no cgroup path appears, and that every section is present.
- **Reason:** the facts are read once per platform; a 36-line sketch gives the same memory limit and CPU quota with no cgroup identifier; the protections (no secret printed, no file written) stay as tests.
- **Undo:** restore platform-facts.mjs from a5677c0.

## D-170 · evidence/ holds outputs only
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`). The next version of each owning pocket carries it (P001-A.A, P001-A.B, P001-A.I, P001-A.PROG), and P001-A.W deletes the spike tree.
- **Evidence (measured, at 673e2a0):**
  - version-1 folders: 25 files and 2,057 lines.
  - Tool files in `evidence/`: 12 files and 1,243 lines, including the 343 lines of pre-simplify copies.
  - The spike tree: 18 files and 3,839 lines.
  - android-sdk.pre-simplify.sh is byte-identical to scripts/p001/android-sdk.sh at 0a19040 (evidence/simplicity-audit/refute-tooling/notes.txt:64).
  - CLAUDE.md:373 says "Keep helper scripts in `scripts/`".
  - `android-sdk.sh --check` has no caller except its tests and counts.sh (evidence/simplicity-audit/refute-tooling/notes.txt:43).
  - HANDOFF.md:18: rework branches are not pushed.
- **Options:** (a) keep tools, version-N folders, pre-simplify copies and the spike tree in `evidence/`; (b) outputs only, each naming the commit and path of the tool that made it.
- **Choice:**
  - Delete version-N folders, pre-simplify copies and one-off tools once their outputs are committed. Each output names the commit and path of the tool that made it, and `git show <commit>:<path>` brings the tool back. Only a tool with a second real user moves to `scripts/`.
  - Drop `android-sdk.sh --check`. Keep the SDK manifest check that D-161 cites.
  - Merge every rework branch into `tribe` with `--no-ff`, never squashed, before a report cites its commits; only `tribe` is pushed (CLAUDE.md section 10).
- **Reason:** git already holds every earlier version (`git show <commit>:<path>`); about 3,300 copied lines and a 3,839-line tree go; CLAUDE.md section 7 keeps helper scripts in `scripts/`.
- **Undo:** `git revert` the deleting commits.
- **Amended by D-217:** the Choice's "Keep the SDK manifest check that D-161 cites." no longer holds: D-217 keeps only its output, in `version-sources.txt` (commit a161025), and the tool (`sdk-manifest.py`) left `evidence/` with the other one-off tools in P001-A.I version 3, under this entry's first Choice line; `git show a161025:evidence/P001-A.I/sdk-manifest.py` brings it back. `counts.txt` left too (P001-A.I version 3c): D-177 retired the report section it fed.

## D-171 · A spec unit is one guide feature
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`). It supersedes D-155's naming of specs and reports (plan/02-decision-register.md:19-29). CLAUDE.md T13.
- **Evidence (measured):**
  - The 3,330 build rows are 111 features (2,886 step rows) plus 444 standalone pockets, which makes 555 units (evidence/simplicity-audit/cut-process/notes.md:43-46).
  - 1,482 feature rows have ids made of letters only, so the unit key has to come from the title's feature code (evidence/simplicity-audit/refute-process/notes.md:28).
  - The guide writes one restatement of 5-10 lines, one change plan, one converge and one evidence pack per feature (P020.md:72-84, :142-150).
  - The lean preset is still three files (evidence/simplicity-audit/refute-process/notes.md:10).
  - The slug forces a glob and a "found N specs" branch (scripts/progress.py:312-314).
- **Options:** (a) one spec, plan, tasks list, review and defect list per ledger row (3,330); (b) one per guide feature or standalone pocket (555 units), with the ledger keeping one row per pocket.
- **Choice:**
  - The unit key is the phase plus the feature code, for example `P007-A02`, or else the pocket id.
  - `specs/<unit>/` holds spec.md, plan.md and tasks.md, lean.
  - The ledger keeps one row per pocket, so the percent is computed exactly as before.
  - The owner restatement is posted once per unit; CLAUDE.md:286 is kept.
- **Reason:** the guide itself writes one restatement, plan, converge and evidence pack per feature; 6 times fewer documents with the same percent; the owner's restatement rule is kept.
- **Undo:** one spec folder per pocket.

## D-172 · An independent review per unit, with a carve-out
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`). CLAUDE.md T13, step 7. Amended by D-197 (a finding shown wrong is answered "refuted", with its proof).
- **Evidence (measured):**
  - Every P001 review so far failed, and each rework grew the code: platform-facts went 174 → 278 → 496 lines and its test 77 → 425 → 890; the progress.py test went 324 → 1,182 (evidence/simplicity-audit/refute-process/notes.md:31).
  - 1,298 lines of review findings are untracked (evidence/simplicity-audit/refute-process/notes.md:36).
- **Options:** (a) a review per pocket, every finding accepted; (b) a review per unit at Converge, at least every 400 changed lines, and for every pocket that touches money, sign-in, permissions, deletion, a shared contract or a migration, with typed findings.
- **Choice:**
  - When: once per unit at Converge; at least every 400 changed lines inside a unit; and for every pocket that touches money, sign-in, permissions, deletion, a shared contract or a migration.
  - Findings are typed:
    - breaks R<n>;
    - new requirement, accepted only with the rule that needs it, otherwise "not needed, D15";
    - cut.
  - The findings are committed in `evidence/<unit>/review.md`, and a rework reports its net change in lines.
  - In the 57 phases with a single feature, the B-phase review does not review the same diff a second time.
- **Reason:** every P001 review so far failed, and each rework grew the code up to 2.8 times and the tests 3 to 12 times, against rules 15 and 16; typed findings keep every requirement and protection and refuse growth that no rule needs; committed findings make the review checkable.
- **Undo:** a review per pocket.

## D-173 · One planted-defect runner
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`). P005-A.X carries it, pulled forward to now.
- **Evidence (measured):**
  - Four mutations.py copies: 158 harness lines with 41 decision points, and 374 data lines (evidence/simplicity-audit/cut-tooling/notes.txt:56-57).
  - A 31-line `mutate.mjs` sketch catches the defect and restores the file on a fixture (evidence/simplicity-audit/cut-tooling/notes.txt:35).
- **Options:** (a) a `mutations.py` per pocket (four copies, 158 harness lines); (b) one runner with the defects as JSON data.
- **Choice:**
  - One runner, `scripts/mutate.mjs`, with a timeout on each run.
  - A defect counts as caught only when a run fails on an assertion (the judge from D-165).
  - The reviewer writes and runs the defect list at Converge, and commits it with the findings.
  - The data moves to JSON unchanged.
- **Reason:** one harness replaces four drifting copies; a defect counts as caught only when a test fails on an assertion.
- **Undo:** the per-pocket copies are in git.

## D-174 · Gate trims, and one fixed base
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`); it amends D-163 (plan/02-decision-register.md:122-127).
- **Evidence (measured):**
  - Every `at_base` and `at_record` in `evidence/redlogs` is a 40-hex id or null, so the `id()` fallback at scripts/gate.mjs:20 is dead code (evidence/simplicity-audit/cut-tooling/notes.txt:48).
  - redlog.mjs refuses a second log per pocket, so 13 of 15 entries carry hand-made suffixes (evidence/simplicity-audit/refute-process/notes.md:23).
  - `judge()` rejects JUnit 5's AssertionFailedError (evidence/simplicity-audit/cut-process/notes.md:54).
  - gate.mjs judges each file by its earliest red log (scripts/gate.mjs:17-23), so a per-phase re-base adds about 200 config commits and can move the base past an unflagged violation.
- **Options:** (a) keep `gate.mjs` and `redlog.mjs` as they are and re-base per phase (D-163); (b) trims: drop dead code, number red logs automatically, judge per runner, one fixed base.
- **Choice:**
  - Drop `id()`.
  - redlog numbers each pocket's entries itself.
  - `judge()` works per runner.
  - One fixed base, a627e97, for every phase.
  - gate.mjs and redlog.mjs stay separate.
- **Reason:** the earliest-red-log rule already covers every later phase, so a re-base adds about 200 config commits and can hide a violation; hand-made suffixes on 13 of 15 entries show the numbering is missing.
- **Undo:** a new decision moves the base, as D-163's Undo says.

## D-175 · One scanner, pointed at this build's files
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`). P005-A.U carries it, pulled forward to now.
- **Evidence (measured):**
  - secret-scan.sh reads `/app` paths that do not exist and reports "preview host mentioned in: 3277 file(s)" and 1 hit, a PostgreSQL URL, so `make scans` already fails (evidence/simplicity-audit/refute-tooling/notes.txt:29).
  - A 37-line merged sketch catches 3 of 3 self-test plants and finds 13 hits to triage in the tracked tree (evidence/simplicity-audit/cut-tooling/notes.txt:32-34).
  - Makefile:33-40 checks only `memory/product/try`.
  - `node scripts/numbers-lint.mjs reports/P001-A.md` prints `"numbers_ok":false`.
  - planted.mjs's 8th row proves nothing and writes a file into the repository root (evidence/simplicity-audit/refute-tooling/notes.txt:60-63).
- **Options:** (a) two scanners (`scan-logs.mjs` and `secret-scan.sh`) aimed at the first build's files; (b) one scanner aimed at this build's evidence, reports and history.
- **Choice:**
  - One scanner file. It reads git history and stdin, and matches:
    - values of generic secret variables, 8 characters or longer;
    - FCM server keys.
  - It skips names ending in `_FILE` or `_PATH`, and `GIT_CONFIG_KEY_*`.
  - Triage the 13 hits.
  - `make numbers` runs on `reports/*.md`, and `make scans` on `evidence/` and `reports/`.
  - Drop briefing-check, planted.mjs and its test, and update tools.test.mjs.
- **Reason:** `secret-scan.sh` reads paths that do not exist and `make scans` already fails; neither check reads this build's reports or evidence.
- **Undo:** restore from git.

## D-176 · "Lint is the law" gets a pocket: P001-A.LINT (new)
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`); P001-A.LINT is a new pocket.
- **Evidence (measured):**
  - Today there are no `.github/workflows`, no git hooks and no ESLint skip rules (evidence/simplicity-audit/refute-tooling/notes.txt:41), while CLAUDE.md:127 says lint runs at pre-commit and in CI.
  - The first build's engine is 2,070 raw lines and 4,422 after prettier (printWidth 100) (evidence/simplicity-audit/cut-product/working-notes.md:8-9), so a line target needs a formatter.
  - progress.py version 2 has 128 ruff ANN findings (evidence/simplicity-audit/cut-tooling/notes.txt:9).
  - lizard 1.26.1 (MIT) reads Kotlin, TypeScript, JavaScript and Python (evidence/simplicity-audit/refute-process/notes.md:38).
- **Options:** (a) lint by hand, in reviews; (b) a pocket that wires the tools into a pre-commit hook and CI, with the thresholds in this register.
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
- **Reason:** CLAUDE.md D16 makes lint the law, but there is no hook, no CI workflow and no skip rule; the owner's rule 16 asks for AI linting rules. The lint research of task 12 sets the tools and numbers.
- **Undo:** remove the hook and the workflow.

## D-177 · Records: one report line per pocket, one session note, no BLOCKERS.md
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`). CLAUDE.md T3, T4, T16, T17, T20 and T21.
- **Evidence (measured):**
  - reports/P001-A.md is 13,896 bytes, and its longest line is 681 characters.
  - It says "(measured" 26 times and "[measured]" 0 times, and numbers-lint prints `"numbers_ok":false` for it.
  - HANDOFF.md and NOTES.md together are 54 lines, and NOTES.md:10 is stale.
  - OWNER-ACTIONS.md:7 already has a Needed by column, and BLOCKERS.md:7 (B-001) repeats OA-02 and OA-03.
  - No script reads simplify.txt (evidence/simplicity-audit/cut-process/notes.md:57).
- **Options:** (a) a report section per pocket (up to 2,300 characters), two session notes and `BLOCKERS.md`; (b) one report line per pocket plus a 5-line unit summary, one session note, and the ledger's `blocked` status.
- **Choice:**
  - Reports: one line of at most 160 characters per pocket, plus a unit summary of at most 5 lines. `make numbers` checks the labels.
  - The simplify numbers go in that line, so simplify.txt goes.
  - HANDOFF.md absorbs NOTES.md and stays at about 25 lines.
  - BLOCKERS.md becomes the ledger status `blocked` plus OWNER-ACTIONS.md's Needed by column.
  - Goldens live in the screen's feature test folder.
- **Reason:** shorter records keep the same facts with their evidence linked; `NOTES.md` had gone stale; `BLOCKERS.md` repeated `OWNER-ACTIONS.md`.
- **Undo:** restore the files from git.

## D-178 · The repo map and the deep-read maps
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`). P001-A.S4 and P001-A.B version 3 carry it; it amends D-156 (plan/02-decision-register.md:31-37).
- **Evidence (measured):**
  - The map test grew from 100 to 189 lines and reads the frozen commit dc64176.
  - D-MAP is cited, but no register records it (evidence/simplicity-audit/refute-process/notes.md:31-33).
  - plan/maps is 30 files, 6.2 MB and 18,054 lines, and git does not track it (`?? plan/maps/`; D-192 committed it later, and history keeps it at bab9f46).
- **Options:** (a) keep `plan/repo-map.md` with its permanent test, and commit the 30 map files (6.2 MB); (b) move the Lightness list into the register, delete the map after P001-A.S4, and commit a short feature-to-pages index.
- **Choice:**
  - Take the map test out of `test:harness` now.
  - Move the Lightness list (plan/repo-map.md:63-80) into one register entry.
  - D-MAP (P001-A.B version 2's snapshot rule) is dropped together with the test; it was never recorded.
  - Delete plan/repo-map.md after S4 merges.
  - For plan/maps (history keeps it at bab9f46): commit a feature-to-pages index of about 111 lines, move the checked conflict candidates into conflicts.md, and do not commit the summaries. D-156's own undo is to delete them.
- **Reason:** the map test reads a frozen commit and guards nothing current; the map summaries are second-hand and outside the order of truth, while the guide names the exact book pages.
- **Undo:** restore from git.

## D-179 · C-006: the first build's engine is reference only
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`); it closes C-006 (plan/conflicts.md:20, pending today).
- **Evidence (measured):**
  - The engine has 3,510 formatted production lines and 484 decision points (evidence/simplicity-audit/cut-product/working-notes.md:11, :17).
  - Structure alone reaches about 2,065-2,312 lines (1.5-1.7x) and about 288 branches (1.7x).
  - Of 101 test cases, about 12 retire and about 20 need adapting (evidence/simplicity-audit/refute-product/working-notes.md:13-19).
- **Options:** (a) adopt the first build's engine as it is; (b) rebuild P002 to P007 test-first, bringing a first-build file back only through its pocket's red test, simplified.
- **Choice:**
  - P002 to P007 are rebuilt test-first.
  - A first-build file comes back only through its pocket's red test, and is simplified on formatted code.
  - The rest of the 2-4x comes from each pocket's simplify pass.
- **Reason:** structure alone cuts it 1.5 to 1.7 times and each pocket's simplify pass does the rest; adopting it as it is would keep test code and abstractions without users.
- **Undo:** a new decision adopts the engine as it is.

## D-180 · Android: one app module and one baseline-profile module (amends D-162)
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`); P001-A.S and P006-A.1B carry it. CLAUDE.md T8.
- **Evidence (measured and documented):**
  - The spike has 4 modules, and `shared/` holds only coroutines (evidence/simplicity-audit/cut-product/working-notes.md:40-44).
  - KMP brings quirks (plan/02-decision-register.md:110, :113).
  - The owner asked for an Android app (CLAUDE.md:36); iOS comes later (CLAUDE.md:474).
  - Android's Baseline Profile template module holds both the generator and the benchmarks (developer.android.com, fetched 2026-12-08).
  - In KMP, the books' phone client would pull in SQLDelight, Ktor and a twin reducer (inferred): it keeps an Expo SQLite journal beside the web's IndexedDB store, with "A shared TypeScript reducer" (set C Eng p147), and uses NetInfo and TanStack Query (set G Eng p152).
- **Options:** (a) Kotlin Multiplatform with `shared/`, `androidApp`, `baselineprofile` and `macrobenchmark` (the D-162 spike); (b) one `:app` module and one `:baselineprofile` test module.
- **Choice:**
  - `:app` and one `com.android.test` module, `:baselineprofile`.
  - No KMP plugins.
  - One HTTP stack: OkHttp with the generated Kotlin client.
  - No Room or SQLDelight until a need is measured.
  - One package per book part, with the boundaries checked by Konsist or detekt (chosen under D1).
- **Reason:** phase one is Android only; `shared/` holds only coroutines; KMP brings quirks and a second HTTP stack; the baseline-profile template module holds both the generator and the benchmarks.
- **Undo:** re-add the KMP modules as D-162 had them.

## D-181 · One server process; the outbox only for remote calls
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`). It is carried by:
  - P002-A.L, retitled "periodic loop inside the API";
  - P004-A.H to P004-A.M, moved to the first pocket with a remote supplier call;
  - P004-A.N, P004-A.O and P007-A.P.
  - CLAUDE.md T8 and T14.
- **Evidence (measured):**
  - apps/worker/src/main.ts:19-24: `platform.jobs` with one `sleep` handler, plus heartbeats.
  - All three production topics only insert audit rows (apps/worker/src/a02.ts:15-18).
  - 577 formatted lines and 76 branches in the worker (`evidence/simplicity-audit/REPORT.md` section 5).
  - 13 worker and outbox config keys (packages/policy/src/config.ts).
  - The books' "One deployable API and one worker" was written for three TypeScript apps (set G Eng p003).
- **Options:** (a) a separate worker with its own queue, and the outbox for every effect after a commit; (b) one API process, local effects in the command's transaction, the outbox only from the first remote supplier call.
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
- **Reason:** the worker's only jobs are a one-handler queue and an outbox whose topics only insert audit rows; one process removes 13 config keys, a package and a DigitalOcean component, and makes audit rows atomic with their command.
- **Undo:** restore `apps/worker` from git.

## D-182 · Sessions and idempotency
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`); P003-A.J, P004-A.B to P004-A.F and P007 (A02) carry it.
- **Evidence (measured on a scratch PostgreSQL 16 loaded with migrations 0001-0007):**
  - Routing revoke through runCommand ends in `UPDATE 0`, because the idempotency_owner policy hides the row (0003:100-102). The retry then gets 409 (evidence/simplicity-audit/refute-product/epoch-idem-scenario.out).
  - When `epoch_ok()` reads `accounts.session_generation`, it fails with "stack depth limit exceeded" (policy 0005:96; evidence/simplicity-audit/refute-product/epoch-single-counter.out).
  - session_generation is written only at 0005:243 and read by no code.
- **Options:** (a) keep both session-epoch sources and route revoke through `runCommand`; (b) one epoch source (`app.session_epochs`), with revoke finalizing its key before the epoch moves.
- **Choice:**
  - Keep `app.session_epochs` and `epoch_ok()`.
  - Drop `accounts.session_generation`: the column, its grant (0005:104) and its UPDATE (0005:243).
  - Inline `logout_everywhere` into `revoke_other_sessions`, its only caller (0005:239), and retire the epoch_admin role.
  - runCommand serves commands that have an actor. Sign-in replays by its consumed nonce.
  - Revoke finalizes its key before the epoch moves, with a test that a retry returns the first result.
- **Reason:** measured: the second source recurses ("stack depth limit exceeded") and has no reader; revoke through `runCommand` ends in `UPDATE 0` and a 409 on retry.
- **Undo:** restore the column and the function from git.

## D-183 · Production code: no test code, about 8 config keys, a thin NestJS router, an IP limit on do-connecting-ip
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`). It is carried by P002-A.B, P002-A.K, P002-A.N, P004-A.Q (retitled) and each re-adopting pocket.
- **Evidence (measured and documented):**
  - Test code sits in production at apps/api/src/main.ts:19-23, app.module.ts:7, http.ts:61, commands.ts:56-65 and outbox.ts:60.
  - The config has 36 keys: 4 deploy, 21 tuning, 5 test and 6 issuer keys (packages/policy/src/config.ts:5-43).
  - There are 0 `@Injectable` classes.
  - The SQL already uses `now()` 15 times in migration 0005.
  - `trust proxy` is "loopback", and the client IP arrives in `do-connecting-ip` (evidence/simplicity-audit/refute-product/working-notes.md:41-42).
- **Options:** (a) keep the test probes, 36 config keys and a NestJS module per pocket; (b) no test code in production, about 8 config keys, a thin router, and the IP limit keyed on `do-connecting-ip`.
- **Choice:**
  - Tests build their own module. Production has no probe route, header or switch.
  - Config keeps the deploy and supplier keys (about 8). Tuning values become constants.
  - NestJS is a thin router with one folder per book part (7 folders).
  - Stored instants use database time. Tests set timestamps directly, and use `mock.timers` for in-process timers.
  - The IP bucket comes from `do-connecting-ip`, with a test that a value the client sends is replaced. The account bucket comes from the validated session.
- **Reason:** test code in production includes a security defect (the `x-probe-actor` fallback); 26 of the 36 keys are tuning or test knobs; behind App Platform's ingress the client IP is only in `do-connecting-ip`.
- **Undo:** restore from git.

## D-184 · Contracts and packages
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`). It is carried by:
  - P002-A.C;
  - P002-A.F, retitled "committed contract and drift check";
  - P002-A.H, P002-A.I, P003-A.U and P005-A.P.
- **Evidence (measured):**
  - Importers: 0 for contracts, 2 API files for validators, and API tests plus one worker test for fixtures.
  - The pipeline is 585 formatted lines, while the 7 surviving operations are 347 lines of YAML (evidence/simplicity-audit/refute-product/contract-estimate.yaml).
  - The generator is response-only with `as T` (packages/contracts/scripts/lib.mjs:27-28, :36).
  - draft_probes (0005:80-86) and `_spine_probe` (db/test-migrations 9001-9003) are test stand-ins.
- **Options:** (a) four workspace packages, a code-first contract plus hand-written JSON schemas, a generated TypeScript client and a runtime `/api/openapi.json`; (b) the packages folded into `apps/api`, one schema source chosen by a D1 spike, and the committed contract checked by `git diff`.
- **Choice:**
  - Fold policy, validators and fixtures into `apps/api`.
  - `packages/contracts/` is a plain folder with the contract file.
  - A D1 spike, with an acceptance test, picks one schema source: zod-first or YAML-first.
  - The Kotlin client is generated. The web gets its types from openapi-typescript and calls the API with openapi-fetch.
  - The drift check is `git diff --exit-code` after generation.
  - No runtime `/api/openapi.json`.
  - draft_probes and `_spine_probe` go; their tests move to real tables.
- **Reason:** the packages' other users are gone under D14, `contracts` has 0 importers, and two schema sources drift.
- **Undo:** restore the packages from git.

## D-185 · Sign-in with a Google ID token (planned; the owner first)
- **Status:** superseded, 2026-12-08, by the owner's answer to OA-07, verbatim: "Login bas mobile number pin banao forget pin. Otp launch se phle lagayenge pipeline bna lena" (OWNER-ACTIONS.md:69). D-196 (2026-12-09) records the design that replaces it: a mobile number and a PIN the user sets, forgot PIN on a phone used before, and codes by SMS switched on before launch; no Google. Was: planned by the simplicity audit, for P007 (A02), answering P001-A.Q.
- **Evidence (measured):**
  - auth.ts is 459 formatted lines with 83 branches, and the issuer double is 213 lines with 57.
  - auth_transactions (0005:32), auth_tx_open (0005:139) and auth_tx_consume (0005:153).
  - 6 issuer config keys (config.ts:28-33).
  - Today the age verdict rides in a custom ID-token claim (auth.ts:31, :84-85).
  - The books decide age in A03, where "a missing value is never adult" (set C Eng p063).
- **Options:** (a) a generic OIDC issuer (Keycloak in the books) with an issuer test double; (b) Sign in with Google through Android Credential Manager, the API verifying the ID token with a one-time nonce.
- **Choice:**
  - Android Credential Manager returns a Google ID token.
  - The API verifies the token and consumes a one-time nonce from a slim table.
  - There is no issuer service.
  - Account creation waits for A03's age decision (the 18+ pilot, CLAUDE.md:15).
  - 6 config keys become 1.
- **Reason:** CLAUDE.md section 3 asks for the best existing service; (b) is about 3 times smaller and runs no identity service; it changes who can join, so the owner decides first (OA-07).
- **Undo:** the OIDC path is in git.

## D-186 · Suppliers: one file per capability
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`). CLAUDE.md T10, T11, T12 and T15.
- **Evidence (measured):**
  - The maps name about 20 adapters (evidence/simplicity-audit/cut-product/working-notes.md:32-33).
  - Cloudflare is a backup, and the confirmation test compares it with Mux (CLAUDE.md:259-260).
  - Books E11 rejects hosted viewer analytics (set C Eng p664).
  - Exodus has no Mux signature.
  - The books name IVS and MediaMTX (set C Eng p470, set G Eng p672), and Cashfree (set C Eng p332, p338, p356).
- **Options:** (a) one adapter per supplier (about 20 named in the books), Cloudflare Stream as a second video implementation, and the Mux Data SDK; (b) one file per capability, one supplier each until a measurement asks for two.
- **Choice:**
  - One file each for video, live, payments, store billing, identity and storage. Each exports supplier-neutral `kind` unions.
  - Feature tables keep opaque references.
  - Lint lets features import only these files.
  - Video: Mux only. Cloudflare is measured by the confirmation test.
  - No Mux Data SDK: metrics 3 and 5 come from Media3's PlaybackStatsListener.
  - DRM: Widevine on Android.
  - Live: LiveKit only.
  - Payments: Razorpay plus Google Play Billing, with one entitlement path. No Cashfree.
- **Reason:** a second implementation with no user doubles the code; the books' E11 rejects hosted viewer analytics, and Media3 measures metrics 3 and 5 itself.
- **Undo:** add a second implementation when a measurement asks for one.

## D-187 · Drafts: one encrypted file per draft
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`); P006-A.1K and P012 (B01) carry it.
- **Evidence (from the books):**
  - "private drafts in encrypted local storage with platform-protected keys" (set G Eng p152).
  - "Disable durable drafts independently if encryption initialization or transaction recovery fails" (set G Eng p151).
  - "no merged document" (set C Eng p151).
- **Options:** (a) the books' operation journal with twin reducers; (b) one AES-GCM file per draft with an AndroidKeyStore key, saved by a whole-draft PUT.
- **Choice:**
  - A draft is saved with a whole-draft PUT that carries If-Match and an Idempotency-Key.
  - On the phone, each draft is one AES-GCM file, with a key made in AndroidKeyStore.
  - The key is deleted on sign-out.
  - Drafts stay in memory only when the key cannot be made.
- **Reason:** (b) keeps the books' encryption and recovery protections with about 3 to 4 times less code; there is no merged document to replay.
- **Undo:** the books' journal design.

## D-188 · No extra self-run services or trackers
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`).
- **Evidence:**
  - The books' services and where they are named:
    - Keycloak (set C Eng p056);
    - Zammad (set C Eng p380);
    - Alertmanager (set C Eng p772);
    - OpenTelemetry (set C Eng p876);
    - ClickHouse (set C Eng p258);
    - tusd (set C Eng p170, against CLAUDE.md:262).
  - The media workers and the rest: evidence/simplicity-audit/cut-product/working-notes.md:34-36.
  - Exodus lists Crashlytics (27) and Firebase Analytics (49).
  - CLAUDE.md:178 (metric 13: Play vitals) and :182 (metric 17: zero trackers).
- **Options:** (a) the books' self-run services (Keycloak, Zammad, Alertmanager, OpenTelemetry, ClickHouse, tusd, media workers) and a crash SDK; (b) none until a measured need is recorded.
- **Choice:**
  - None of these services until a measured need is recorded.
  - No crash SDK. Metric 13 comes from Play vitals and Play Console crash reports. If crash-free sessions must be counted per session, count them first-party at session start.
  - FCM (firebase-messaging only) only after an Exodus scan of a test build finds 0 trackers.
  - Images and files: one object store with presigned direct uploads, as one more capability file (P001-A.N). Mux thumbnails for video.
  - Alerts: DigitalOcean's built-in alerts.
  - Support cases: rows behind the staff pages.
- **Reason:** nothing measured needs them today; metric 17 allows zero trackers; Mux converts video and the bytes go straight to the supplier.
- **Undo:** a register entry with the measurement.

## D-189 · Web: only the pages a browser requires
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`); the first pocket with a browser page carries it.
- **Evidence (measured):**
  - The maps name 25 routes, about 10 of them phone features (evidence/simplicity-audit/cut-product/web-routes.txt; CLAUDE.md:474).
  - `clubs/[handle]` must open from a share link without signing in (set C Product p689, Eng p689).
- **Options:** (a) the books' 25 web routes in Next.js from the start; (b) about 16 routes that a browser requires, a static site first.
- **Choice:**
  - About 16 routes:
    - `share/[token]`, `series/[id]`, `videos/[id]`, `clubs/[handle]`, `verify/[token]`;
    - `help/progress`, `help/report`, `help/under-18`;
    - `rules`, `takedown`, `status`, `link`;
    - `staff/cases`, `staff/outcomes`, `staff/recovery`, `staff/release`.
  - A static site first. Next.js arrives with the first page that must render on the server.
  - The public landing pages use one server component over a `kind` union.
  - The pages call the API with openapi-fetch.
- **Reason:** phone features belong in the app; a static site needs no server until a page must render on one.
- **Undo:** add routes when a page needs one.

## D-190 · DigitalOcean: one API, one migration job, one database, one static site
- **Status:** decided, 2026-12-08, by the simplicity audit (`evidence/simplicity-audit/REPORT.md`), except the Deploy button, which waits for the owner (OA-08). CLAUDE.md change T9 waits for OA-08 too. Amended by D-198 (never ask): the button part is decided too, as option (b)'s ready-to-sign steps, and T9 is applied (CLAUDE.md:238-242).
- **Evidence (documented and measured):**
  - DigitalOcean's docs say the Deploy button "only supports public repositories and Dev Databases" and "can't connect to managed databases" (fetched 2026-12-08; evidence/simplicity-audit/refute-product/working-notes.md:38-40).
  - No planned component runs the migrations, and the role model (scripts/pg-bootstrap.sh:114-122) appears in no owner action.
  - The shim serves only the Emergent platform (apps/shim/server.py:1-2).
- **Options:** (a) the Deploy button with an API, a worker, the shim and a database; (b) one spec file with the API, a PRE_DEPLOY migration job, the managed database and a static site, created by ready-to-sign owner steps.
- **Choice:**
  - `.do/app.yaml` holds:
    - one API service;
    - a PRE_DEPLOY job that runs the migrations as `owner_migrator`;
    - the managed PostgreSQL database in Bangalore;
    - a static site.
  - No worker component and no shim; P002-A.R is retired.
  - Supplier keys are declared by name as `SECRET`.
  - Creating the database and the roles becomes ready-to-sign steps in OWNER-ACTIONS.md.
- **Reason:** the Deploy button supports only Dev Databases and cannot connect a managed one; no planned component ran the migrations; the shim served only the Emergent preview. Replacing the button changes the owner's job, so that part waits for the owner (OA-08).
- **Undo:** add components when a need is measured.

## D-191 · P001-A.PROG version 4: what it builds now, and what waits for its first user
- **Status:** decided, 2026-12-08, by the orchestrator (CLAUDE.md D13) when briefing the version 4 build; it narrows D-165, D-166 and D-167 under D15. The build was stopped when the owner paused the session; its brief is `evidence/paused-2026-12-08/briefs/PROG4.txt`, and its uncommitted spec, tests and red log r6 are `evidence/paused-2026-12-08/prog4-wip.patch`.
- **Evidence (measured):**
  - D-166's command whitelist accepts only `node --test` commands, so no Gradle or pytest run can be recorded yet.
  - No pocket in plan/progress.csv that can be marked soon has a feature code in its title (the first 6 phases are standalone pockets), and there is no app, so no screen and no golden image exists.
  - `evidence/suite/` does not exist; P001-A.B version 3 creates it (D-168).
- **Options:** (a) build every runner, the full-suite clause, the feature unit key and the screen-goldens rule now; (b) build what today's pockets use, and add each other part with the first pocket that needs it.
- **Choice:**
  - Node is the only runner: a test fails only on an assertion (AssertionError or ERR_ASSERTION in the failure body); any other failure, a skipped, todo or cancelled test refuses the run. Gradle (`--rerun` and the timestamp rule) and pytest join, each with its regex extension and tests, in the first pocket that records such a run.
  - Check 3 reads the pocket's own XML. The full-suite clause of CLAUDE.md change T19 and `progress.py names <dir>` arrive with P001-A.B version 3.
  - The spec is `specs/<unit>/spec.md`, and the unit is the pocket id for every pocket in the ledger today (D-171; folders renamed in 68c4767). The feature-code unit key joins with the first pocket whose title carries one.
  - The screen-goldens rule of D-167 joins with the first pocket that changes a screen.
  - `record` refuses a command the whitelist does not fully match, runs it (the command writes its XML into `evidence/<id>/tests/`), deletes the XML and refuses if `scripts/scan-logs.mjs` finds a secret or personal data, and writes `run.txt` with the command, its start time in IST and its exit code. `tests.txt` is no longer read; A, I and PROG are re-recorded after the merge, and B keeps its `tests.txt` until its version 3.
  - Check 4 re-runs a recorded command in one `git worktree add --detach` per run, links the main checkout's `node_modules`, uses a minimal environment with a fresh HOME, kills the whole process group on timeout, and always removes the worktree.
  - `status` (with `--json`), `mark`, `record` and `update` stay; `seed` and `add` stay only if the build names a user for each.
- **Reason:** D15 and the owner's rule 16: no code without a user; each deferred part has a named pocket that will need it, and every protection of checks 1 to 4 stays.
- **Undo:** build the deferred parts now.
- **Amended by D-219:** `progress.py names <dir>`, or what replaces it, arrives with P001-A.S4's re-aim, and so does `evidence/suite/`; the full-suite clause of CLAUDE.md change T19 is cut until a pocket needs it.

## D-192 · On pause, the deep-read maps are committed (amends D-178)
- **Status:** decided, 2026-12-08, by the orchestrator (CLAUDE.md D13) when the owner paused the session ("safely pause karna hai", 8 Dec 2026). It amends D-178's "do not commit the summaries" until D-178's index is done.
- **Evidence (measured):**
  - plan/maps is 30 files and 18,054 lines, untracked (this entry commits it; history keeps it at bab9f46); the register cites it 12 times, conflicts.md 2 times and the simplicity audit 25 times (`grep -c plan/maps`).
  - The session container is temporary: untracked files are lost when it is reclaimed, and the deep read took many agent-hours that the owner's usage would pay again.
  - The four books the maps summarise are already tracked in `docs/books/`.
  - `node scripts/scan-logs.mjs plan/maps` reports 10 hits (the same on the tree at bab9f46), all false: the books' own fixture addresses on reserved test domains (`example.test`, `example.invalid`, `calendar.example`, `calendar.try.example`) and one microsecond range read as a card number.
  - The maps index and the conflict check were stopped half-way; their raw outputs are in `evidence/paused-2026-12-08/maps-synthesis/`.
- **Options:** (a) keep the maps untracked and read again after the pause; (b) commit them now, as second-hand reader notes outside the order of truth, and finish D-178 later.
- **Choice:** (b). On resume, D-178 continues: write the index of about 111 lines, move the checked conflict candidates into `plan/conflicts.md`, turn every `plan/maps` citation into a book page or guide line, then delete `plan/maps/` from the tree (history keeps it at bab9f46).
- **Reason:** reading again would spend the owner's usage twice, and 39 citations would point at nothing; the books themselves are already public in this repository.
- **Undo:** `git rm -r plan/maps` (D-178's choice; the maps fold ran it, and history keeps plan/maps at bab9f46).

## D-193 · The lucid look: galaxy at the back, content brightest, liquid glass controls
- **Status:** decided, 2026-12-08, by the orchestrator at the owner's request during the pause: "Glassy design elements aur bi diya hua hai. Sabko ache se dekhna . Fir decide krna lucid aesthetic UI kaisa ho. Appeling hona chiye aankhon ko sophisticated lage. Beautiful pretty". P006 builds it; everything else stays paused.
- **Evidence (looked at, 8 Dec 2026):**
  - the owner's 7 screenshots: 4 of the LiquidGlass site and 3 of a short video of the same kind of controls (GALAXY-GLASS §1, rows 8 and 9);
  - all 21 LiquidGlass components (version 3.2) in light and dark at rest (42 captures), and 17 of them pressed or held (29 frames; the Sweep demo did not start in the headless browser);
  - each component's "use it for / not for" list, and the kit's three build rules: one renderer for all the glass, which stops when nothing moves; a plain look without WebGL2 or with reduced motion, never a blank box; keyboard, focus and ARIA from a separate behaviour layer;
  - the captures stay out of the repository: they show the site's sponsor photos and other people's posts.
- **Options:**
  - (a) keep GALAXY-GLASS as written: glass on all the chrome, the controls' behaviour unspecified;
  - (b) copy the kit's look: white glass on light grey; it drops the galaxy of Diamond Rule 6;
  - (c) the galaxy at the back, the content brightest, and every control a piece of liquid glass with one behaviour, used with the kit's restraint.
- **Choice:** (c), written as GALAXY-GLASS §2A. It refines §2's "never bounces": a lens or a knob may land with one overshoot of at most 4 % of its travel (C-018).
- **Reason:** Rule 6 asks for lucid, glassy, glossy and galaxy; the owner asks for appealing, sophisticated and beautiful. The kit looks sophisticated because of restraint: plain content, one accent, and glass only on the control that matters, each with one physical behaviour. The same restraint keeps the glass budget of CLAUDE.md section 6 (at most 2 live layers, 60 fps on the budget phone). The 10 directions of §3 are still built and scored on real phones; they now differ in galaxy, colour and type, and share these controls.
- **Undo:** revert the commit; §2A, rows 8 and 9 of §1, and C-018 go.

## D-194 · Target load: 1 million concurrent users (the owner, 9 Dec 2026)
- **Status:** decided, 2026-12-09, by the owner's message (order of truth 1): "resume coding the worlds ost powerful platform which can handle 1 million concurrent users perfectly in all parameters and ways." The same message restates D12 and D13: "do not rush. it must be the perfect execution as per the plan", and "if you need to ask me a question move to the next pocket and if needed next phase but do not stop ever."
- **What the target means** (the definition the load tests use):
  - 1,000,000 signed-in users with the app open at the same moment, across the three products, at India's evening peak.
  - Load model until the pilot measures the real one: [guessed] about 10 API requests per user per minute at peak (feed pages, playback links, access checks, likes, watch progress), so about 170,000 requests a second. Video and live bytes never pass through the API (Mux and LiveKit carry them, CLAUDE.md section 3), so this is control traffic.
  - "Perfectly" is Benchmark Law metric 18 at that load: p95 and p99 latency inside the budgets the API phases set, zero double charges and zero lost writes under the chaos tests, and a waiting room (never an error page) when a burst passes the tested capacity (P084).
- **Where it is built and proven:**
  - Metric 18 names this target (CLAUDE.md section 2, `benchmarks/metrics.md`); every engine B phase measures toward it, and P084 (G20, high-traffic release readiness, k6 load lanes and edge admission) proves it.
  - Every API pocket keeps what scale needs: stateless API instances, pooled connections with `SET LOCAL` only (section 5), index-backed reads, and no supplier call inside a user's request.
  - Hosting: D-190's single API service and single database stand until a load test shows they cannot reach the target; that evidence and the move then go in this register (CLAUDE.md section 3). The published limits of App Platform and Managed PostgreSQL (instance counts, sizes, read-only nodes, connection pooling) are not verified yet; they are checked at their source, with links, before the first load test.
  - The monthly cost at this load (API, database, Mux delivery and LiveKit) is written in `OWNER-ACTIONS.md` before any paid scale-up (owner-only, section 8).
- **What it does not change:** one live audience of millions stays a recorded gap (`benchmarks/gaps.md`). The target counts every user across many rooms; the size of one room comes from the live-class phases.
- **Options:** (a) treat scale as a launch concern for P084 only; (b) set the target now, so every engine pocket is designed for it and every B phase measures toward it.
- **Choice:** (b).
- **Reason:** scale is cheap to design in and expensive to retrofit: a stateful API, a supplier call inside a request or an unindexed read chosen now would cap the platform later. The target is measured, never claimed (Benchmark Law).
- **Undo:** remove the target from metric 18; P084 keeps its own.

## D-195 · P001-A pockets C to Z re-aimed
- **Status:** decided, 2026-12-09, by the orchestrator (CLAUDE.md D13), from three plans and three skeptic reviews of P001-A C to Z (planning notes, not evidence). It amends C-002 (plan/conflicts.md:16) for G, H, J, K, L, M, T and U, and extends C-014 (:28). It fixes what each pocket is for; each kept or re-aimed pocket records its own decision when it lands (CLAUDE.md:379). Amended by D-198 (never ask): OA-08 is decided, so the first live check waits for the owner's OA-08 steps, not for an answer (:710).
- **Evidence (measured: file and line in this repository; documented where a page is named):**
  - The guide's P001 proves an Emergent pod (memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:15, :38-72); the stack is CLAUDE.md section 3 (:209-280), and C-002 already chose CLAUDE.md (conflicts.md:16).
  - G: the worker goes, and the claim-and-re-read rule now runs in the API's own loop (D-181, register :435-436, :447; D-190 :624; CLAUDE.md:226, :316; books set C, TRY_02_Engineering_V3, p. 29).
  - H: there is no preview pod and no shim (D-190, register :616, :624); P001 deploys nothing (P001.md:11); a public URL is owner-only (CLAUDE.md:385); hosting waits for OA-08 (OWNER-ACTIONS.md:16).
  - J: no emulator here (D-157, register :44); the client is generated, never hand-written (CLAUDE.md:227); P002-A.I and P006-A.1O own it (P002.md:30; P006.md:34).
  - K, L, M: Mux converts and serves video and takes the bytes straight from the phone (CLAUDE.md:250, :262-263; D-186, register :546; C-011 at conflicts.md:25; D-188, register :578, :584); resume and per-request session checks are tested in P013 and P017, and P016-A.B records that Mux packages (P013.md:31, :48, :76; P016.md:76; P017.md:31); the confirmation test belongs to the first video pocket (CLAUDE.md:260).
  - T: start time and memory are measured where each process is built (P001.md:38, :74); device numbers come only from real phones (CLAUDE.md:192); every metric takes at least 10 runs (CLAUDE.md:160).
  - U: one report line per pocket with labelled claims replaces findings.md (CLAUDE.md:394-398; D-177, register :376-381; C-014 at conflicts.md:28).
  - N: images and files use one object store (D-188, register :587). Q: sign-in is a mobile number and a PIN (OWNER-ACTIONS.md:15, :64; D-185 superseded, register :516). R: the database is DigitalOcean's managed PostgreSQL (CLAUDE.md:245; D-190, register :611-626). S: one app module and one baseline-profile module (D-180, register :415-431). V: work runs on a disposable PostgreSQL until a live preview is needed (CLAUDE.md:243). X: a decision is recorded when it is taken (CLAUDE.md:379).
  - Process: kinds are computed from paths (D-167, register :199-202; scripts/progress.py:38-39, :185-198 at 004aa45); check 4 re-runs done code pockets at HEAD (D-191, register :643; scripts/progress.py:285, :295 at 004aa45); `scripts/` is production code for the tests-first gate (gate.config.json:23); throwaway prototypes are an exception asked for first (books set C, TRY_02_Engineering_V3, p. 23); one-off tools go once their outputs are committed (D-170, register :254); the ledger cannot lose a guide pocket and has no "retired" status (CLAUDE.md:408; scripts/progress.py:33, :126-135 at 004aa45).
- **Options:**
  - (a) Keep and re-aim all 23 pockets, as C-002 says.
  - (b) Keep, re-aim or retire each pocket by its purpose today, and give every protection it carried a named later pocket and guide line (CLAUDE.md:115).
- **Choice:** (b).
  - Kept: C, D, E, F, O, P, W, Y, Z. Re-aimed: N, Q, R, S, V, X. Retired: G, H, J, K, L, M, T, U. No pocket is added to P001-A.
  - How a phone reaches the API (old H and J): V records the method; the first emulator call is P006-A.1O in CI; the first live /api check is P002-A.Y (P002.md:46) on the first deploy, once the owner has followed OA-08's steps (the guide deploys nothing without the owner's word: P002.md:11, P100.md:31); the first real-phone call is P006-B (OA-02, OA-03). Until a server is live, the debug app runs in demo mode (CLAUDE.md:449).
  - D chooses the PostgreSQL major version for the session, CI and DigitalOcean. R records the managed host's facts and limits, and writes a register entry only if a fact forces a decision.
  - F, O and S are throwaway prototypes, the exception of set C p. 23, asked for here. Each commits its tool under `evidence/<id>/`, then the outputs, each naming the tool's commit and path, then deletes the tool in its closing commit (D-170, register :254). They are doc pockets: check 4 never re-runs a deleted tool, and `scripts/` keeps only production code. W deletes I's spike tree and lists every spike path with its last commit.
  - A retired pocket closes as a doc pocket: `specs/<id>/spec.md` is its note (what moved where, with guide lines); it has no `plan.md` or `tasks.md`, since it builds nothing (this narrows D-171, register :271); one review pass covers all retired notes, with its typed findings in each `evidence/<id>/review.md`; the report section starts "retired". Its row keeps the guide title and is marked done, and the report line and the progress update say it was counted with no work, the same way CLAUDE.md:409 asks to say so when added rows move the percent.
  - M, N, O, P and Q post their restatement for the owner (CLAUDE.md:287); work moves to the next pocket until the owner has seen it.
  - Labels: an entry labels a document fact `documented`, with its link (register :6) and read date; a report line links the entry and labels any number taken from it [inferred] (CLAUDE.md:397).
  - "The first video pocket" of CLAUDE.md:260 is P013-A.B; its budget-phone runs wait for OA-02 (OWNER-ACTIONS.md:10).
  - In the same commit: C-002's Winner and Decision cells and C-014's cells change, two conflict rows are added (Mux's token subject against set G p. 951; a pre-release on a public repository), and OA-01's Needed by names the first phone-app pre-release.
- **Reason:** the owner's rules 15 and 16 (D15, D16): no pocket without a purpose today, and the smallest proof that answers its question. Every protection a retired pocket carried has a named later pocket with its tests (CLAUDE.md:115), except one Mux cannot give: a token replayed by another viewer plays until it expires, a gap C-019 records and bounds by the token's lifetime. Spikes as doc pockets keep check 4 honest and `scripts/` production-only, while their raw outputs stay committed.
- **Undo:** set a retired row back to `todo` with a re-aimed spec; restore C-002's and C-014's cells and drop the two rows; bring a spike tool back with `git show <commit>:<path>`.
- **Amended by D-221:** row C (P001-A.C) is "Resource budget: the limits where work runs": `df` Avail and the memory cgroup's limit are the budget; peak build memory moves to F and P001-A.S, the count of heavy jobs gives way to the headroom under the limit, and C no longer depends on I.
- **Amended by D-222:** one review pass for all retired notes becomes two: G, H, J, K, L and U first (reviewed 9 Dec, refreshed at 8bf9486), then M and T.

## D-196 · Sign-in: a mobile number and a PIN the user sets, forgot PIN, codes by SMS (supersedes D-185)
- **Status:** decided, 2026-12-09. The form is the owner's answer to OA-07 (order of truth 1, CLAUDE.md:16-17), verbatim (8 Dec 2026): "Login bas mobile number pin banao forget pin. Otp launch se phle lagayenge pipeline bna lena" (OWNER-ACTIONS.md:69). In English: sign-in is only a mobile number and a PIN the user sets, with forgot PIN; OTP by SMS goes live before launch, and its pipeline is built now. The details are technical, so the orchestrator decides them (CLAUDE.md section 8); the owner sees them in P007's restatement before any sign-in code is written (CLAUDE.md:287). Amended by D-198 (worldwide, D19): a number is stored with its country code (E.164); the screen opens on +91 and accepts only country codes that have an SMS route (India alone at launch); the Screens line (:746) and the design (`docs/design/sign-in.md`:30, :163, :276 and :302) change in place to match, and OA-08 is decided (D-198, never ask).
  - Supersedes D-185. Amends D-182: sign-in replays by its consumed challenge, and only while the session row is live. Adds one named exception beside D-183: the Play review login (REVIEW_PHONE and REVIEW_CODE; the conflict row on Play's review sign-in).
  - P001-A.Q (re-aimed by D-195) gains two measurements, 10 runs each on the API's instance size if known: PIN checks a second with at most 2 hashes in flight, and the delay of other thread-pool work (dns.lookup) with no cap and with the cap.
  - Carried by P007 (A02) with two added pockets, P007-A.OTP (the code pipeline) and P007-A.PIN (the PIN), both built before P007-A.Y; and by P100-A.SMS (real SMS and the review login), before the launch gate P100-A.J.
- **Evidence (documented: page or link, read 8-9 Dec 2026; measured: file and line in this repository, or one run on 9 Dec 2026 (Node v24.22.3, 4 CPUs) that is not yet in the repository; P001-A.Q and P007-A.PIN re-run it and commit it; inferred where said):**
  - The owner: OWNER-ACTIONS.md:69 asks for a mobile number, a PIN and forgot PIN, and says nothing about Google, passwords or email. OA-08 stays open: "Baad me dekhte" (OWNER-ACTIONS.md:77).
  - Books: A02 assumes one issuer with PKCE (memory/product/TRIBE-BUILD-GUIDE/phases/P007.md:26, :31, :76). "Avoid building a custom credential protocol." (GE p157). "A new owner of an old phone number should gain no automatic right to the previous profile. Hold sensitive changes while a trained reviewer checks available recovery evidence." (CP p58). "Return a uniform 202 response across valid and unknown accounts. Control abuse without exposing whether a user exists." (GE p158), where CE p60 lists "409 REQUEST_OPEN". "A missing value must never default to adult." (CE p65). "Redact codes and credentials from all logs." (CE p58). "The proposed adult pilot stops account creation" (CP p64). "Signing out of all sessions must end access from the original phone." (CP p59).
  - NIST SP 800-63B-4 (nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-63B-4.pdf): codes of "at least six decimal digits (or equivalent) in length using an approved random bit generator", "invalid unless completed within 10 minutes" and accepted "only once during the validity period" (§3.1.3.2); failures "no more than 100", and "Generating a new authentication secret SHALL NOT reset the failed authentication count." (§3.2.2); a password used in multi-factor sign-in needs "a minimum of eight characters in length" (§3.1.1.2); "Use of the PSTN for out-of-band verification is restricted" (§3.1.3.3), and §3.2.9 asks to "Offer subscribers at least one alternative authenticator that is not restricted"; "Replacement of a forgotten password where the subscriber can authenticate with one or more other authenticators is considered to be the binding of a new authenticator" (§4.2), with a notice "via a mechanism independent of the transaction binding the new authenticator" (§4.1.2.1).
  - OWASP: ASVS 5.0.0 at Level 2 [inferred from 6.6.1: "For L3 applications, phone and SMS must not be available as options."]; items used: 6.1.1, 6.2.3, 6.2.4, 6.3.3, 6.4.3, 6.5.1 to 6.5.5, 6.6.1 to 6.6.3, 7.1.1, 7.1.2, 7.2.3, 7.4.3 and 7.5.2. Password Storage Cheat Sheet: "Use Argon2id with a minimum configuration of 19 MiB of memory, an iteration count of 2, and 1 degree of parallelism." and "Consider using a pepper to provide additional defense in depth". API4:2023: "Configure spending limits for all service providers/API integrations." MASWE-0038 (L2), the basis for FLAG_SECURE: "The app removes or masks sensitive data from its views when moved to the background, when being recorded or when a screenshot is taken."
  - The PIN study (arxiv.org/abs/2003.04868): "against a throttled attacker (with 10, 30, or 100 guesses ...), using 6-digit PINs instead of 4-digit PINs provides little to no increase in security"; in its Table VI, 24 of 369 first-choice 6-digit PINs fall within 10 guesses.
  - India: TRAI 05 of 2026 (trai.gov.in/sites/default/files/2026-09/Regulation_18092026.pdf) makes "OTPs for authentication, such as app login, password reset, two-factor authentication etc." Service messages. TRAI's Regulation of 12 Feb 2025 (trai.gov.in/sites/default/files/2025-02/Regulation_12022025.pdf) asks for the "-S" suffix, "physical verification of the entity" and "biometric authentication of the authorized person of the entity". DPDP Rules 2025 r.6(1)(e), which apply from May 2027 (r.1(4)), keep logs "for a period of one year"; IT Rules 2021 r.3(1)(h) keep data 180 days after a cancellation; SPDI Rules 2011 r.3 lists "(i) password" as sensitive data.
  - Play (support.google.com/googleplay/android-developer/answer/15748846): "make sure to provide reusable login credentials that can bypass these requirements".
  - Prices: MSG91, ₹0.18 to ₹0.25 per SMS + 18 % GST (msg91.com/in/pricing/otp), and it takes our own code: "pass your own value in `otp`" (docs.msg91.com/otp/sendotp.md). Firebase phone sign-in: "India (IN)|$0.07 / 1 count" (cloud.google.com/identity-platform/pricing).
  - Node: crypto.argon2 was "Added in: v24.7.0" (nodejs.org/api/crypto.html); package.json:15 allows ">=24 <25", so the API's engines field becomes ">=24.7 <25".
  - Measured: Argon2id at these parameters takes 23.37 and 38.69 ms median per hash (40 runs each). With 64 hashes queued and no cap, an unrelated dns.lookup took 580.4 ms median; with at most 2 in flight, 0.21 ms, at 62.7 hashes a second. The NCSC list in SecLists has 11,076 six-digit entries. Each of the six SMS templates fits one SMS.
  - The first build (reference only, D-179): sessions of 30 days and 12 hours (packages/policy/src/config.ts:34-35); a missing key exits 78 (config.ts:54-55); tokens derived from AUTH_SECRET, not random (apps/api/src/auth.ts:23-24); the age verdict defaulted to 'adult' (db/migrations/0005_accounts.sql:174).
  - Reviews of 9 Dec 2026 (the design's section 12): removed the 72-hour wait, "Stop it", the dormant rule, "Start fresh" and detached accounts (M0), the ticket (M3), the sessions list and its label (M5), the global ceiling and the per-code cap (M6), accounts.status (M10) and the SMS User Consent API (M11); refused, because no cited rule requires them (D15): a wait before a reset on a bound phone (S10) and a 1-hour shared-session lifetime (S14, in part).
- **Options:**
  - (a) Sign in with Google (D-185). The owner said no.
  - (b) The books' issuer (Keycloak) with phone codes. It is one more service to run (D-190), and the owner's PIN does not fit an issuer login.
  - (c) A PIN that only unlocks a key on each phone (NIST's activation secret, §3.2.10). A new phone would then open the account with the SMS code alone, so a swapped SIM or a re-issued number would be enough.
  - (d) A managed phone sign-in (Firebase): $0.07 per SMS, its own codes, and no PIN.
  - (e) One PIN per account, checked by the API, with bound phones. A phone that is not bound needs a fresh code, then the PIN. Forgot PIN works by code only on a bound phone; everything else goes to staff.
- **Choice:** (e).
  - Screens: "Sign in or sign up" (CP p60) asks for the number, its country code opening on +91 (D-198), after the 18+ line and a notice block. A new number gets a code, then A03's 18+ step, then sets a 6-digit PIN; an account is created only after A03 answers 'eligible' for this verified number, with no default (P009.md:30). A bound phone asks only for the PIN. Any other phone asks for a code, then the PIN, and the number gets an SMS that a new phone signed in. "Using a shared phone?" never binds the phone, keeps the token in memory, and drops it after 1 minute [guessed] in the background.
  - Forgot PIN: on a bound phone, a code, then a new PIN, with no token issued. Anywhere else, "Find my work" (POST /v1/recovery-requests, the same 202 for every number); staff decide in P081, before launch.
  - Every PIN write (change or reset) clears every counter, ends every other session and every live code, keeps other phones bound, and sends a pin_changed SMS. A payout-detail change after a recent pin.reset is held (P047, P081 R1).
  - The PIN: 6 digits; the top 3,000 six-digit entries of the NCSC list are refused, and so is the person's own number; Argon2id (m=19456, t=2, p=1), with a pepper kept outside the database; 5 wrong tries [guessed] lock that path, counted before the compare; at most 2 hashes in flight per instance.
  - Codes: 6 digits, 10 minutes, accepted once; tied to one number, one phone and one purpose; made by HMAC-SHA-256 of the challenge id and a random salt, under a key derived from the pepper, so nothing secret is stored; limited per number, per (number, phone) for a reset, and per IP or IPv6 /64.
  - The pipeline is built now: one send() in the identity file (D-186), with kind unions; the outbox, with the SMS as its first remote call (D-181); a test sender only in the test module (D-183). Production builds only the real sender, and exits 78 without it, without SMS_API_KEY or without AUTH_PEPPER. No flag skips or turns off a code. The one exception is the Play review login: REVIEW_PHONE and REVIEW_CODE, both secret, and the PIN is still needed.
  - Data: accounts (phone, pin_hash, pin_failures); sessions (one row per account and phone, holding the binding, an optional token and this phone's counter); otp_challenges (new); recovery_requests (CE p60's table, with phone, device and reason); nine audit events, with full numbers in staff-only columns, kept one year and at least 180 days after an account is deleted; deleting them waits for the owner (OA-06).
  - Endpoints (9): POST /v1/auth/start, /verify, /sign-up, /sign-in (oneOf bound | code), /pin-reset and /sign-out; POST /v1/me/pin; POST /v1/me/sessions/revoke {pin}; POST /v1/recovery-requests.
  - Sessions: 256-bit random tokens, stored as SHA-256; 30 days personal and 12 hours shared, documented as a departure from NIST §2.2.3 (ASVS 7.1.1); ended by app.session_epochs (D-182).
  - Order: OA-09 and OA-06's sign-in items; then P100-A.SMS (pulled forward when OA-09 is done) writes the supplier's sender and the review login; then OA-10. At the first server outside tests (a live preview or the launch), real SMS starts at sign-up, at a sign-in on a phone that is not bound, and at forgot PIN, together with the two notices.
  - Not now: Google, passwords, email, the SMS User Consent API, the SMS Retriever, Phone Number Hint, the Digital Credentials API, Play Integrity, changing one's own number, and push notices.
  - The full design: docs/design/sign-in.md.
- **Reason:** the owner decides what people see (order of truth 1). Binding phones keeps "mobile number + PIN" and stops PIN spraying: without a code on other phones, 10 guesses on each of 1,000,000 numbers would open about 65,000 accounts at the study's first-choice rate [inferred]. One PIN per account means a swapped SIM or a re-issued number alone opens nothing, and a code alone never resets a PIN (CP p58). Our own codes, behind one sender file, keep the supplier swappable (CLAUDE.md:248) at ₹0.18 to ₹0.25 per SMS. No identity service runs (D-190), and production cannot start without real SMS. The security (19 findings), compliance (11) and simplicity (14) reviews of 9 Dec 2026 cut what no rule required and added only what a cited rule requires (the design's section 12); every protection stays (CLAUDE.md:115).
- **Undo:** D-185's Google design and the first build's OIDC path are in git. The down migration removes the PIN columns, otp_challenges, the sessions changes and the new recovery_requests columns.

## D-197 · A finding shown wrong is answered "refuted", with its proof (amends D-172)
- **Status:** decided, 2026-12-09, by the orchestrator, during the reviews of P001-A.A, P001-A.I and P001-A.PROG.
- **Evidence (measured):**
  - D-172's three types fit a finding that is right: it breaks R<n>, it asks for a new requirement, or it asks for a cut. A reviewer can also be wrong, and D-172 names no answer for that.
  - Builders filled the gap with words a reader cannot check: the version 4 builder of P001-A.PROG typed 22 of its 68 answers "gone by design" and 1 "rejected". Its review table, `evidence/P001-A.PROG/review.md`, marks each retyped row.
- **Options:** (a) keep three types, and answer a wrong finding "not needed, D15"; (b) a fourth answer, "refuted", given only with its proof.
- **Choice:** (b).
  - A "refuted" row carries its proof in the same row: a command and its output, a file:line, or a decision id with the sentence that settles the finding.
  - Nothing is built or cut for a refuted finding.
  - No other word is an answer. "Gone by design", "rejected" and the like are retyped before a review table is committed.
- **Reason:** (a) would record a wrong finding as a valid request that is only not needed. A proof keeps the answer checkable, which is why D-172 commits the findings.
- **Undo:** delete this entry and the amendment note in D-172's Status; refuted rows become "not needed, D15".

## D-198 · The owner's rules of 9 Dec evening: saved skills, lean context and specs, the world's best against YouTube, Instagram and OnlyFans; measures against forgetting
- **Status:** decided, 2026-12-09, by two messages of the owner (order of truth 1). **Evidence (documented):** the owner's two messages, quoted below; for OA-08, D-190's Evidence (DigitalOcean's docs: the Deploy button "can't connect to managed databases"); for Classplus, GUIDE.md:43 and `docs/books/CROSSWALK.md` rows L08 to L13 and L30; for tips, GUIDE.md:528.
  - The second added three rules, now Diamond Rules 17 to 19 (CLAUDE.md section 11.1, verbatim, which the heading of section 1.1 points to) and part of the golden rules (the end of GUIDE.md, where Part 1 points, so no line of the guide moves): "ज़रूरत पड़ने पे जिन skills की ज़रूरत पड़े, वो use करो"; "lean context और specs को तो ज़रूरी use करो ... But important credit से ज्यादा important है perfect बनाना worldwide"; "better than YouTube and Instagram and OnlyFans at all parameters"; and "Add these to the golden and diamond roll too."
  - The first restated Diamond Rules 8 to 13 ("Take all the decisions completely by yourself", "editing or working in a packet will not effect or disturb another packsts"), tightened rule 13's "Wait for me to visit then ask" to "Never ask me anything", and asked: "वो सारे उपाय करो जिनसे तुम भूलो नहीं और हमेशा plan perfect चलता जाए".
- **What changes:**
  - CLAUDE.md: D1 (section 1.2) adds deep-research (`anthropic-skills:deep-research` in the owner's Claude account, not the parked samber skill), and each unit's `specs/<unit>/plan.md` (a retired pocket's `spec.md`) names the skills its pockets use (every unit already planned adds that line in its running version before it merges: P001-A.A, P001-A.B, P001-A.I and P001-A.PROG, P001-A.S4 on its work branch, and the retired notes of G, H, J, K, L and U), and section 4, step 2 (:288) lists that line among plan.md's contents; section 11.2 says how the three rules are enforced (D17 to D19).
  - Rule additions are appended (CLAUDE.md section 11; the end of GUIDE.md) and other edits change lines in place, so no cited line of CLAUDE.md or the guide moves and every pocket's citations stay true (rule 8).
  - Rivals (CLAUDE.md section 2, :148):
    - OnlyFans is a rival on every metric its app or mobile web allows ("at all parameters"), and for the creator economy: subscriptions, paid posts, the creator's share and payouts, content protection, privacy, identity and age checks. Messages, paid or free, are never compared: "no paid private chat or direct messages" never moves (CLAUDE.md:14; C-115). Tribe has no tips at launch, because the books park gifts (GUIDE.md:528; V-03 at :689), so OnlyFans' tips join the metrics not comparable at launch (CLAUDE.md:187); C-123 records the clash with "at all parameters".
    - Classplus, named with the three in the owner's words of 7 Dec ("better than YouTube, Classplus, OnlyFans, and Instagram at once", GUIDE.md:43), is a rival for the features Tribe shares with it: live classes, courses and tests (the books' chapters on live classrooms, paid enrolment, test series and quizzes; `docs/books/CROSSWALK.md` rows L08 to L13 and L30).
    - What cannot be measured the same way is compared from the rival's published documents; such a capability is won only when Tribe's, measured or proven by a test, beats every rival's, each with its source and read date in `benchmarks/metrics.md`. The comparison is of capabilities, never of content. CLAUDE.md:70 (D5) changes in place to name this one exception.
    - The gates (CLAUDE.md:200, :204) say "every rival" instead of "both rivals". C-026 (the maps fold) is amended to match.
    - `benchmarks/metrics.md` gets the two columns, the creator-economy and class metrics, and the same wording in its rivals and gates lines, and `benchmarks/gaps.md` gets OnlyFans' tips with Tribe's own target (CLAUDE.md:187-189), and `benchmarks/devices.md`:19 gets the setup of a rival measured on mobile web, in a doc pocket, P001-A.RIV, added to the ledger with the next additions (after PROG version 4); it uses deep-research.
  - Worldwide (D19): nothing in the design may assume one country where a worldwide audience would need it changed later. The first market stays India, as planned (CLAUDE.md section 3; D-196, OA-09). D-196, its Screens line (:746) and its design (`docs/design/sign-in.md`:30, :163, :276 and :302) change in place to match: a number is stored with its country code (E.164); the screen opens on +91 and accepts only country codes that have an SMS route (India alone at launch), so a new market needs one entry in that constant list and an SMS route, not a new screen or a migration.
  - Never ask (rule 13 as tightened): every decision is taken and recorded (D13); what only the owner can do waits as a ready-to-sign sheet in `OWNER-ACTIONS.md`, never as a question (C-113 amended, C-124, C-125; START-HERE.md:12 changes in place to match). CLAUDE.md:213 changes in place: a model other than Opus 5.5 is reported in the first line, and the work goes on: that session only reads, checks and reviews, and code, architecture and plans go to Opus 5.5 agents (CLAUDE.md:35). CLAUDE.md:99 (D13) says so in place, and the end of GUIDE.md records it, so the guide's visit list (Part 6) collects no questions. OA-08, the one question still open, is decided under it on D-190's evidence (the Deploy button "can't connect to managed databases"): ready-to-sign steps replace the button. OA-08's row and sheet, the Status of D-190 and D-195, C-017, register :710 and CLAUDE.md:238-242 (T9, `evidence/simplicity-audit/REPORT.md`:750-767, with the roles named), OA-01's and OA-04's rows and sheets, CLAUDE.md:288, and plan/repo-map.md:56 and :75, which cited :238 for a worker, change in place.
  - Against forgetting:
    - `HANDOFF.md` is updated and `tribe` is pushed after every merge to `tribe`, not only at the end of a session (CLAUDE.md:459), so a replaced container loses nothing that is merged (only pushed work persists, D-157). Unmerged work branches live only in the session's container, so `HANDOFF.md` names each branch in flight with its last commit, and that work can be redone.
    - The orchestrator keeps its live state (running work, the fold queue, the next free numbers) in a scratch file that it re-reads after every context summary; the 3-hour task reads it, `HANDOFF.md` and the Diamond Rules first.
    - Register, conflict and owner-action numbers are given only at the fold, one fold at a time. [inferred: from the maps fold's first branch, which is not kept] The maps fold's branch numbered its rows from C-021, which D-196 had taken first; they were renumbered from C-025 before its merge.
  - Pocket isolation (rule 8) already holds by construction: one worktree and branch per pocket; a pocket edits only its own files; shared files change only in the orchestrator's fold commits; every test that passes at a pocket's start commit still passes at its end commit, compared by name (D8).
  - The restatements of M to Q (CLAUDE.md section 4, step 1) were posted on 9 Dec, and the owner's later messages came after them: they are seen.
- **Options:** (a) keep the rules in the chat; (b) write them into CLAUDE.md and the guide verbatim, with how each is enforced, and OnlyFans as the only new rival; (c) as (b), and Classplus a rival too, for the features Tribe shares with it.
- **Choice:** (c).
- **Reason:** the owner asked for it; rules kept only in the chat are lost at a context summary, and CLAUDE.md is what every session and every builder reads. Classplus: the owner named it as a rival on 7 Dec, the books build its features, and rule 19 sets the bar at the world's best; leaving out a rival the owner named would lower it.
- **Undo:** remove CLAUDE.md section 11 and the pointer in section 1.1's heading, the end of GUIDE.md and its pointer in Part 1, and AGENTS.md's rules 17 to 19; remove deep-research and the added sentence from D1; restore :70, :99's first line, :148's rivals, :187, the "both rivals" of :200 and :204, :213's "ask the owner to switch", :238-242 and :459; remove the amendment notes in the Status of D-190, D-195 and D-196 and in C-017 and C-113, and C-123, C-124 and C-125; restore C-026 (plan/conflicts.md:40) to its old text: remove its note and the words "; see the amendment below"; restore START-HERE.md:12, OA-01's and OA-04's rows and OWNER-ACTIONS.md:28, :29 and :49, :288's list of plan.md's contents and plan/repo-map.md:56 and :75; restore register :710 and :746, `docs/design/sign-in.md`:30, :163, :276 and :302, and OA-08's row and sheet; drop P001-A.RIV's ledger row if it was added.


## D-199 · The owner's Ruby Gold Rules: quality first; Sonnet 5.5 for subagents only where quality cannot drop
- **Status:** decided, 2026-12-09, by the owner's message (order of truth 1), verbatim: "1. 1st priority is quality 2. If possible then you can use sonnet 5.5 for works where it doesnt risk quality for subagents. Add these two as ruby gold rules  means never ever break rule 1 and rule 2 only if follows rule. Ruby gold rules are above than fiamond and gold rules." They stand above the Diamond Rules and the golden rules. Amended the same evening by the owner's order, verbatim: "Jo crucial taska hain opus 5.5 krega and sonnet 5.5 baki kaam. Architecture likhne ka kaam opus 5.5 kuch bi pdhne ka kaam sonnet 5.5. 30% all phase only (crucial jobs opus 5.5 baki 7p% of all phases sonnet.)Ensure koi error na ho ruby , diamond and gold follow ho lean context and spec usekrna. Resume the work"
- **What changes:**
  - CLAUDE.md section 12, appended so no cited line moves: 12.1 is the owner's words, verbatim; 12.2 is how they are enforced (RG1, RG2).
  - CLAUDE.md:17 (order of truth, item 1) puts the Ruby Gold Rules first, and :33 points to section 12; both change in place. The end of GUIDE.md and of AGENTS.md carry the rules, verbatim, pointing to section 12.
  - Reviews: every lens of a review runs as at least two independent agents, and three for units that touch money, sign-in, permissions or deletion (CLAUDE.md:287) and for the release gates; their findings are answered together (section 12.2).
  - Lean mode (CLAUDE.md section 12.3), decided by the orchestrator (D13) after the owner's message at 23:15 IST, verbatim: "Yaar aise me toh i think ye 50 lakh se upar ka kaam hai coz aaj ka kharch 1 lakh ho chuka and 1% bi kaam hua nahi. Thoda baat kro mujhse". One review round per pocket (two lenses at most), one Opus fix round, then merge; a second review only for money, sign-in, security or deletion; minor findings left open go to the open-issues list; no more review rounds on rule documents; the cost per pocket is measured and reported; pockets are grouped into features and a thin working app comes first.
  - Models, by the owner's order (about 30% of the subagent jobs crucial, about 70% the rest): Opus 5.5 writes architecture, designs, specs, production code and tests, answers findings, makes rulings, verifies findings as a skeptic and decides merges; it also reviews every unit that touches money, sign-in, permissions, deletion or security, and the release gates, with three reviewers per lens. Sonnet 5.5 does every other review lens, with at least two reviewers per lens, and all reading: exploring, fact checks, reproducing evidence, mechanical edits from exact text. A finding Sonnet reports is checked by an Opus skeptic before a fix round acts on it when it is blocker or major. Haiku is not used.
- **First measurement (9 Dec):** one review lens (the fact check of P001-A.I version 3d at 317cf0d), the same prompt, three findings known from that round's review: the report line has no complexity numbers; open issue 4 says no rule names a case that a rule does name; review.md:105 still says D-NEW-1 has no options, which :139 contradicts. One agent per run; cost from each run's token counts at the API prices in the claude-api skill's table (cached 3 Nov 2026):
  - Sonnet 5.5, 3 runs: 0 of the 3 known findings in each run [measured]; $0.52, $0.77 and $1.12.
  - Strongest model, 3 runs: 1, 2 and 1 of the 3 (4 of 9; all 3 between them) [measured]; $11.00, $11.53 and $12.12.
  - Strongest model with the lean-context skill loaded, 3 runs: 2, 1 and 2 of the 3 (5 of 9; all 3 between them) [measured]; $9.79, $9.86 and $9.23.
  - Strongest model without the cap, 3 runs: 1, 1 and 1 of the 3 (3 of 9) [measured]; $11.79, $10.71 and $10.23. Each run also found real defects the known list does not hold, so the cap did not limit recall.
  - Over the nine strongest-model runs, one agent found 44% of the known findings on average, any two together 66%, and any three 78% [measured: computed from the per-run table in `evidence/model-measurement/review-lens-2026-12-09.md`]. These are minor findings of one lens of one pocket.
  - This result was reported to the owner (21:45 IST) before the owner's order of the same evening; under that order the non-crucial review lenses move to Sonnet with two reviewers each and an Opus skeptic on every blocker or major finding, and crucial units stay on Opus with three. Lean context cost 15% less at the median (10% to 24% between runs) and found as much; it stays on (rule 18). One reviewer per lens misses too much (RG1).
- **Options:** (a) use Sonnet 5.5 for subagent work wherever it seems safe; (b) use it only where a measured comparison shows no loss, with its results checked, and go back at the first miss. For reviews: (c) one reviewer per lens; (d) at least two, and three where a miss costs most.
- **Options, lean mode:** (e) keep reviewing each pocket until a round finds nothing; (f) one review round, one fix round, merge, with a second round only where a miss costs most.
- **Choice:** (b) and (d), with the owner's split; (f).
- **Reason:** rule 2 holds only under rule 1, and a guess is not proof (D5). The first measurement shows the risk is real: on a review lens Sonnet missed every known finding. One reviewer per lens found under half of the known findings; a second raised that by half, and a third by less, so three go where a miss costs most: money, sign-in, permissions, deletion, and the release gates. The owner then set the 30/70 split, which decides where Sonnet runs; the Opus skeptic and the Opus fix round are the checks RG2 asks for. Lean mode: foundation pockets went through four to six review rounds each (A to round 4e, I to 3f, D to D5), at $9 to $12 per Opus reviewer [measured: the table in `evidence/model-measurement/review-lens-2026-12-09.md`], and later rounds found mostly minor findings; blockers and majors still stop a merge, so quality holds where it matters.
- **Undo:** remove CLAUDE.md section 12 (12.1 to 12.3) and the end sections of GUIDE.md and AGENTS.md; restore :17 and :33; reviews go back to one reviewer per lens, on the strongest model, and pockets go back to review rounds until one finds nothing.

## D-200 · Lint is the law: one number per concern, one meter, no inline exceptions (P001-A.LINT)
- **Status:** decided, 2026-12-09, by the orchestrator (CLAUDE.md D13), from the lint research and synthesis, three independent judges (simplicity, agent effectiveness, practicality) and a refutation pass, all planning notes, not evidence; where they split, the owner's rules 15 and 16 decided, then CLAUDE.md, then this register, then the measurements. P001-A.LINT carries it as versions 1a, 1b and 1c, built back to back; version 2 adds Kotlin. It amends:
  - CLAUDE.md:113 (the meter is lizard; shell gets lines only) and :125-141 (the "Lint is the law" list), including :129 (detekt CognitiveComplexMethod stays off), :140 (no number looser than its tool's default, in place of "stricter") and :141 (no inline disables);
  - D-166 at register :162 (progress.py may have 420 formatted code lines) and :182 (the whitelist accepts `.test.ts`, in a PROG version); D-176 at register :354-362 (a pre-merge-commit hook beside pre-commit; sonarjs, unicorn, import-x and jscpd added; knip waits for its first user; Kotlin with P006-A.1B; the meter is lizard).
- **Evidence (each line labelled; measured: an output committed under `evidence/P001-A.LINT/lab/` that names its script's commit and path, or a file and line in this repository; documented: the page linked after the fact, read 9 Dec 2026; inferred: reasoning from the facts it names):**
  - [measured] Planted set: the draft's TS and JS rules catch all 119 planted cases they target (3 of them for rules this entry drops) and 51 of the 54 agent-pattern files (tsc flags t44, one of the misses; the others are left to the review questions [inferred: M12]); no agent-pattern file is caught only by a rule this entry drops; 58 of the 80 hand-configured ESLint entries fired on no own line at the base or the measured commits; max-statements flags the planted clean file t05-fnlen.ok.ts.
  - [measured] Base: the lab ran at 502ef28, 64 commits behind bab9f46, and A v4 (be7e996) has since replaced platform-facts.mjs, which held 305 of the 1,050 own ESLint problems; at bab9f46 22 lintable files were on neither of the report's lists, 18 of them among evidence/'s 34 code files; at the measured commits (tribe bab9f46, A v4 af68284, I v3 f75ebc2, PROG v4 f9d6da7, S4 d4ed0ff) 10 of 10 own JS files fail `prettier --check` at width 100; folder lines cut the skip list from 874 lines to 111 and survive Step 4's `git mv` of 550 of those paths [inferred: the move goes under legacy/, a folder line (CLAUDE.md:479)].
  - [measured] Counting: ESLint `complexity` 8 'modified' passes a 10-case switch over a union; Ruff 0.17.6 C901 scores 1 plus every case except `case _` (a 7-variant match passes at 8, an 8-variant one fails), and mypy's exhaustive-match flags a missing variant with no `case _`; a 6-variant match ending in assert_never fails the draft's C901 6, PLR0912 6 and PLR0911 5, and passes at C901 8 with the other two off; at the measured commits: complexity 8 and 10 flag the same own function (verify-steps.mjs:23, ESLint complexity 11), cognitive complexity finds nothing complexity 8 misses, and PROG v4 has 15 Ruff findings under either set.
  - [measured] Operands, parameters, length: expression-complexity counts operators (at 3, 4 operands pass and 5 fail) and PLR0916 counts operands (4 fail at 3); at the measured commits: expression-complexity 2 adds no own hit; max-params 2 would raise own JS hits from 2 to 10 and PROG v4's PLR0913 from 4 to 6; formatted own functions over 40, 50 and 80 lines number 16 (1 of them in verify-steps.mjs, the others in tests), 6 and 1; 5 own test files exceed 250 lines; no own test nests callbacks past 3.
  - [measured] Format: prettier at 100 takes own JS at the measured commits from 1,651 to 2,897 lines; ruff format at 100 takes PROG v4 from 379 to 530 code lines and D-166's sketch from 270 to 420; shfmt 3.15.0 accepts a 280-column line with max_line_length = 100 in .editorconfig.
  - [measured] Escapes: `// prettier-ignore`, `# fmt: off` and jscpd's ignore markers each turn a failing check green, and lizard honours `#lizard forgive`; a stray sub/ruff.toml with `ignore = ["ALL"]` silences Ruff under discovery but not with `--config`; a stray .prettierignore hides a file even with `--config`, and `--ignore-path` closes that; the draft's budget.sh accepted a suppression naming any `D-[0-9]+`; a described `@ts-expect-error` gets no message; ESLint 10.16.0 applies any eslint-suppressions.json; Node 24.22.3 reports a failing `expectFailure` test as passed; the draft's tsc step passed when tsc could not run, and its hand-kept include missed p001-android-sdk.integration.mjs.
  - [measured] Gates and setup: with git 2.43, `git merge --no-ff` commits past a failing pre-commit hook, and a pre-merge-commit hook stops it and leaves the merge for `git commit` to complete; with core.hooksPath=.githooks in the clone's shared config, a linked worktree runs its own failing hook and refuses the commit; the session that ran repo.sh started in another repository's folder, tribe's .claude holds only skills/ and core.hooksPath is unset; the draft's edit hook exits 0 silently outside $CLAUDE_PROJECT_DIR, where every pocket worktree sits; every node_modules link in tribe and its worktrees resolves to one old install (eslint 9.39.5; no sonarjs, unicorn, import-x, jscpd or prettier); PATH has ruff 0.16.9 and mypy 2.3.1, and no shellcheck, shfmt, lizard or jscpd; npx queried the registry even with --no-install; the lab's TS lint install takes 177 MB, with 32 GB free; 33 of the last 40 first-parent commits on tribe up to bab9f46 are direct.
  - [measured] TS: Node 24.22.3 runs a `.ts` test and writes its JUnit (Node 22.23.5 also strips types); tsc 5.9.3 accepts it only with root `"type": "module"` (TS1287, TS1295), and erasableSyntaxOnly rejects an enum (TS1294); the tracked `.js` files under the root package.json use ESM syntax; ESLint 10.16.0 loads a `.ts` formatter and plugin; PROG v4 (f9d6da7) accepts only `.test.mjs` and `.test.js` (progress.py:205, :256); at the base, own JSDoc casts are all in S4's files (d4ed0ff); apps/api uses experimentalDecorators; lizard finds no function in `.mts` files.
  - [measured] Boundaries, knip, jscpd, Kotlin: per-pair zones with createNodeResolver flag only the planted cross-part import (without a resolver only import-x/no-unresolved fires, 5 times); knip 6.53.0, given own-file entry and project patterns, still reads inherited files and exits 1 at bab9f46 (38 unlisted dependencies, all in db/, frontend/ and legacy/, and 2 unused devDependencies in the root package.json); detekt with compose-rules gives 142 and 165 issues on the lab fixture (tasks detekt and detektMain), MagicNumber 64 in each; the draft's authored files total 340 lines; at the measured commits: own code imports one own module, a test helper; jscpd finds 1 clone on own JS at -k 50 -l 4, 1 at -l 5 and 9 at -k 30 -l 3; S314 fires once on PROG v4; every own hit of unicorn/max-nested-calls is in a test; the repo config gives the same results on ESLint 9.39.5 and 10.16.0.
  - [measured, PyPI and OSV read 2026-12-09] lizard 1.26.1 (2026-11-16): 8 releases since 2026-06-12, packaged LICENSE.txt MIT (PyPI classifier: Freeware), wheel 188,521 bytes, no OSV vulnerability, `lizard -m` reads 11 own files at the measured commits in 0.251 s at load average 3.58 on 4 CPUs. shellcheck-py 0.11.0.1 (2025-08-09): no release since 2026-06-12, MIT, Linux wheel 3,800,600 bytes, no OSV vulnerability; on bab9f46's shell, the draft's rc file gives only SC2292 notes, and SC2312 adds notes on one guarded line (android-sdk.sh:27). No published checksum for the ShellCheck 0.12.0 asset has been read.
  - [documented] Defaults: ESLint complexity 20, max-depth 4, max-lines-per-function 50, max-lines 300, max-params 3 and max-nested-callbacks 10 (https://eslint.org/docs/latest/rules/<rule>); sonarjs/expression-complexity 3 (https://cdn.jsdelivr.net/npm/eslint-plugin-sonarjs@4.2.3/docs/expression-complexity.md); import-x/max-dependencies 10 (https://raw.githubusercontent.com/un-ts/eslint-plugin-import-x/master/docs/rules/max-dependencies.md); Ruff C901 10, max-args 5, max-statements 50, max-bool-expr 5, max-nested-blocks 5, max-locals 15 (https://docs.astral.sh/ruff/settings/); detekt 2.0.0-alpha.7 CyclomaticComplexMethod 14, LongMethod 60, LongParameterList 5 and 6, NestedBlockDepth 4, ComplexCondition 3, ReturnCount 2, with CognitiveComplexMethod and ForbiddenAnnotation inactive (https://raw.githubusercontent.com/detekt/detekt/v2.0.0-alpha.7/detekt-core/src/main/resources/default-detekt-config.yml).
  - [documented] ESLint 9 reached end of life on 2026-08-06 (https://eslint.org/version-support/); unicorn 66 and later need ESLint 10.4 or later (https://registry.npmjs.org/eslint-plugin-unicorn); typescript-eslint 8.75.0 needs TypeScript below 6.1.0 (https://registry.npmjs.org/typescript-eslint/8.75.0); lizard's language list has no shell (https://raw.githubusercontent.com/terryyin/lizard/master/README.rst); ShellCheck 0.12.0 came out on 2026-12-02 (https://raw.githubusercontent.com/koalaman/shellcheck/master/CHANGELOG.md); DAGP's changelog sets AGP 8.10.0 as its minimum and tests against AGP 9.3.1 at most (https://cdn.jsdelivr.net/gh/autonomousapps/dependency-analysis-gradle-plugin@main/CHANGELOG.md), and the project is on 9.5.3 (register :104); shfmt 3.15.0 ignores EditorConfig when given a printer flag (https://raw.githubusercontent.com/mvdan/sh/v3.15.0/cmd/shfmt/shfmt.1.scd); Claude Code overrides a Stop hook after 8 blocked stops in a row (https://code.claude.com/docs/en/hooks); deny rules do not stop a Bash subprocess from writing files (https://code.claude.com/docs/en/permissions).
  - [measured] This repository: D-170 (register :254) and D-195 (:712) delete a one-off tool once its outputs are committed and move a tool to scripts/ only with a second real user; with D-180 (:415-431), P006-A.1B makes the first lasting app module; D-166 designs progress.py as one typed file (:162, :178); D-194 needs stateless API instances (:684); D-159 prefers registries and needs a GitHub-only asset to match its published checksum (:64); CLAUDE.md:86 (D8) allows about 300 changed lines per pocket, and :88 has lint enforce part boundaries.
- **Options:**
  - (a) D-176 as written.
  - (b) The lint report's draft: per-language numbers plus cognitive complexity, a debt list, ShellCheck 0.12.0 from GitHub, inline exceptions citing a D-NNN, Claude Code hooks for setup and edits, and boundaries later.
  - (c) (b) as revised by the judges and the refutation pass.
- **Choice:** (c), as 35 decisions, 1-20 and M1-M15.
  - 1, 2 · One number per concern in every language, none looser than its tool's default (amends CLAUDE.md:140), each tool counting its own way on formatted code. Complexity 8: ESLint `complexity` 'modified' (a whole switch counts once), Ruff C901 (1 plus each case except `case _`, so one match takes at most 7 variants; a larger union is split by sub-union) and detekt CyclomaticComplexMethod with ignoreSimpleWhenEntries; defaults 20, 10 and 14.
  - 2, 15 · Nesting 3: max-depth, PLR1702, NestedBlockDepth (defaults 4, 5, 4). Functions: 40 formatted lines everywhere, tests included, no test override (max-lines-per-function, LongMethod; defaults 50, 60); Python 20 statements (PLR0915; default 50). Parameters 3: @typescript-eslint/max-params (its default, not verified), Ruff max-args (default 5), LongParameterList (defaults 5 and 6). Boolean operands 3: sonarjs/expression-complexity 2 (it counts operators; default 3), PLR0916 3 (default 5), detekt ComplexCondition 3 (its default). max-lines 250 and max-nested-callbacks 3 everywhere; import-x/max-dependencies 8; Ruff max-locals 8.
  - 2 · Off, as second measures of a concern another number limits: sonarjs/cognitive-complexity, PLR0912, PLR0911 and detekt ReturnCount (branching), max-statements everywhere (length), PLR0917 (parameters). detekt CognitiveComplexMethod stays at its inactive default (amends CLAUDE.md:129). LINT version 2 re-measures the Kotlin numbers on planted Kotlin files before they freeze.
  - 3 · One width, 100, as checks only (`--check`, `shfmt -d`; nothing runs `--write`): prettier 3.10.2 at printWidth 100 (other options at defaults), ruff format at line-length 100, ktlint at 100 with Kotlin. shfmt has no width, so budget.sh fails an own shell line over 100 columns; shfmt runs with explicit flags, so no .editorconfig steers it. Every size rule counts formatted, committed code.
  - 4 · The one meter is lizard 1.26.1 from PyPI with hashes (pygments and pathspec too): `make size` runs `lizard -m` on formatted own TS, JS, Python and Kotlin for code lines and CCN (total and highest function) at both commits. Shell gets formatted line counts only, an exception to CLAUDE.md:113 that the line states. `#lizard forgive` fails; the lint rules stay the gates. D1: compared with per-linter size rules (no totals), radon (Python only) and shellmetrics; LINT 1c commits the registry and OSV reads.
  - 5 · ShellCheck 0.11.0 as shellcheck-py==0.11.0.1 from PyPI, hash-locked: a D1 exception (no wrapper release since 2025-08-09; upstream 0.12.0 came out on 2026-12-02), compared with the 0.12.0 release asset, bashate and shellmetrics. rc file scripts/lint/shellcheckrc via `--rcfile`; the report's 8 optional checks on; require-double-equals (SC2338, 0.12.0 only) and check-extra-masked-returns (SC2312) off. A register line moves to 0.12.0 when shellcheck-py publishes it, or when the release asset's published checksum is read and matches (D-159).
  - 6 · Own JS becomes `.ts` (not `.mts`) in steps, run by Node's type stripping: new own non-test code is `.ts` from LINT on (scripts/lint/agent-format.ts and plugin.ts included; only the ESLint config stays `.mjs`); root package.json `type: module`; scripts/lint/tsconfig.json adds erasableSyntaxOnly, verbatimModuleSyntax and allowImportingTsExtensions; apps/api keeps its own tsc build. Tests stay `.test.mjs` until a PROG version accepts `.test.ts` (v4 if it can still take it, else PROG's next): D-166's whitelist becomes `\.test\.(m?js|ts)` in both places in progress.py; make lint fails an own `.js`, `.mjs` or `.cjs` file added since BASE, except `*.test.mjs` until then. The LINT version after PROG's change drops that exception, points test:harness at `*.test.{mjs,ts}` and updates the CLAUDE.md line; local/no-jsdoc-cast and the JS-only block go once the last own `.mjs` converts. Owning pockets convert their files in their next versions, tests only after PROG's change; LINT converts nothing.
  - 7, M1 · scripts/lint/skip.txt replaces ESLint bulk suppressions (an eslint-suppressions.json fails) and feeds every tool. Committed commands write it, the own-file list, the generated tsc project, jscpd's scope and rules.md's own-hit counts at LINT's real base, and measure the full make lint run time (the hook latency) there. Folder lines: legacy/, .emergent/, docs/, memory/ and tests/ (plus backend/, frontend/, mobile/ and test_reports/ while they exist) and evidence/ (outputs, and one-off tools until their carriers delete them); file lines where own and inherited files share scripts/, apps/, packages/ and db/.
  - 8, 9 · One list, no debt.txt and no `make lint-debt`: own files that fail at the base and on the named in-flight tips get `<path> <pocket>` lines. BASE is `git merge-base HEAD tribe` at commit and merge (HEAD on tribe) and the start of the pushed range in CI. Once BASE has `.githooks/` (after 1b merges), skip.txt gains no line, and a lintable file added under a listed folder fails, net of deletions and renames, where BASE is HEAD and in CI, with D-170's and D-195's fix text; so a spike may commit its tool on its own branch and must delete it before it merges. LINT deletes nothing under evidence/. A pocket version deletes its lines in the commit that fixes those files; versions started before LINT keep theirs until their next version, and a file such a branch adds after the list was generated is linted at its merge (the branch merges tribe first and makes it pass); mechanical acceptance in progress.py waits for PROG's next version after LINT merges.
  - 10 · Boundaries now, in version 1: import-x/no-restricted-paths, one zone per pair of part folders under apps/api/src, generated when the config loads (another part only through its `api.ts`; root files and packages/contracts/ open; no zone until two part folders exist), with `createNodeResolver({extensions: ['.ts', '.js']})` and import-x/no-unresolved on; the cross-app no-restricted-imports pattern stays, and the apps/api block repeats the shared no-restricted-syntax and no-restricted-imports arrays. Konsist (its version pinned and verified then) comes with version 2; eslint-plugin-boundaries is not adopted.
  - 11 · Neither eslint-plugin-llm-core nor eslint-plugin-slop is adopted (their versions were not run here: not verified).
  - 12 · jscpd 5.4.3 with `-k 50 -l 4 --exit-code 1`, configured from scripts/lint/, on every own language (TS, JS, Python and shell; Kotlin with version 2), measured at the base before it gates; its `jscpd:ignore-start` and `jscpd:ignore-end` markers fail.
  - 13 · Kotlin lint is LINT version 2, from the first commit that adds a lasting apps/android module (P006-A.1B, which carries D-180's Android modules, register :416, although its ledger title reads 'Fresh Expo app'; with D-195) and before any Kotlin feature pocket; spike Kotlin under evidence/ (S) is not linted. It brings detekt 2.0.0-alpha.7 pinned exactly (2.0.0 if stable by then) with scripts/lint/detekt.yml, compose-rules 0.6.10, the ktlint wrapper at 100, Android Lint with warningsAsErrors, checkDependencies and the 5 compiler flags, detektMain and detektTest in `check` and make lint, Konsist (pinned then), and ForbiddenAnnotation on @Ignore and @Disabled; MagicNumber and ReturnCount off; the marker grep's Kotlin patterns replace ForbiddenSuppress's 125 entries; DAGP deferred. The lab's verified detekt.yml and fixture build are committed with their log before LINT, then deleted; version 2 recovers them with `git show`.
  - 14 · No inline exception in any language (amends CLAUDE.md:141): ESLint linterOptions.noInlineConfig; @typescript-eslint/ban-ts-comment bans ts-expect-error, ts-ignore and ts-nocheck; one marker grep in budget.sh over every own file fails, whatever D-number it names, noqa, `type: ignore`, `mypy:`, `pyright:`, `ruff:`, `shellcheck disable`, `prettier-ignore`, `fmt: off`, `fmt: on`, `fmt: skip`, `jscpd:ignore` and `lizard forgive`, and with Kotlin `@Suppress`, `@file:Suppress`, `@SuppressLint`, `@file:SuppressLint`, `tools:ignore`, `ktlint-disable` and baselines. An exception is a per-file config entry in scripts/lint/ naming its D-NNN (an ESLint files block, a Ruff per-file-ignores entry or a mypy override), each in its own small LINT version with its register line (D9, D10); shell is rewritten instead.
  - M13 · All lint config lives in scripts/lint/ and lint.mk, and each tool gets its path: ESLint `-c` (the root eslint.config.mjs moves there), prettier `--config` and `--ignore-path`, ruff `--config`, mypy `--config-file`, shellcheck `--rcfile`, shfmt by flags, jscpd's config by path, tsc `-p` on the generated project; no root .editorconfig, prettier config or pyproject lint section.
  - 16 · Exact pins, none with ~ or ^, each verified on the planted set except shfmt-py, whose version no committed output shows (not verified); an upgrade is a register line that re-runs it. npm: eslint 10.16.0, @eslint/js 10.0.1, typescript-eslint 8.75.0, typescript 5.9.3, eslint-plugin-sonarjs 4.2.3, eslint-plugin-unicorn 80.0.0, eslint-plugin-import-x 4.19.0, globals 17.15.0, jscpd 5.4.3, prettier 3.10.2. PyPI, a hash for every package and dependency (pip --require-hashes): ruff 0.17.6, mypy 2.4.1, shellcheck-py 0.11.0.1, shfmt-py 4.3.0, lizard 1.26.1. knip waits (M10).
  - 17, M6 · Each fix text names the fix: a skipped, todo or expectFailure test, 'make the test pass now; if it cannot pass in this pocket, delete it, set the pocket's ledger status to `blocked` and write what blocks it (D13, D-177)'; a focused test, 'remove `.only`'; a stub, the same text starting 'write the implementation now'. expectFailure joins the skip selector; Kotlin's @Ignore, @Disabled and TODO() (NotImplementedDeclaration) reuse the texts. No text suggests a lookup table: the complexity and nested-ternary texts say an exhaustive switch (or match) over a union, or an early return.
  - 18, 19 · No Stop or SubagentStop hook now, and no permissions.deny on the lint files (the bypass-command denies wait). make lint's gate-switch check reads scripts/lint/, lint.mk, .githooks/ and .github/workflows/lint.yml by name (the Gradle lint blocks once Kotlin is linted) and fails a missing noInlineConfig, continue-on-error, ignoreFailures, abortOnError false or a baseline; its register tie fails any change since BASE to scripts/lint/ (removed skip.txt lines aside), lint.mk, .githooks/, lint.yml or the lint packages' lines in package.json without a change to plan/02-decision-register.md.
  - 20 · No separate fix and no rule change: LINT's base follows PROG v4's merge with its fix rounds, which clears the 4 no-regex-spaces errors in p001-progress.test.mjs that the B baseline's lint run reports (plan/repo-map.md:88), and every own file still failing there gets a skip line, so make lint is green before the hooks go on; if PROG v4 stalls under D13's three strikes, the file is listed under P001-A.PROG, or a PROG hygiene commit applies `eslint --fix`. The hooks reach tribe with 1b's merge, and 1b is done only when make lint exits 0 with them on; at that merge tribe's checkout still links the old install, so the pre-merge-commit hook stops with "run `make lint-tools`, then `git commit`", which refreshes the checkout and completes the merge.
  - M2, M3 · `.githooks/pre-merge-commit` (`exec make -s lint`) beside pre-commit. One hash-locked tool set per checkout, and no Claude Code hook: scripts/lint/requirements.txt pins ruff, mypy, shellcheck-py, shfmt-py and lizard with their dependencies' hashes; `make lint-tools`, once in each checkout (the main clone and every worktree), runs npm ci from that checkout's lock (removing a node_modules link first, never its target), installs the PyPI tools in a gitignored venv and sets `git config core.hooksPath .githooks`, and does nothing when both locks' stamps match. make lint first fails, naming `make lint-tools`, when a tool is missing or differs from its lock or core.hooksPath is not .githooks (make verify inherits this), and calls only node_modules/.bin and the venv, never a tool found on PATH.
  - M4, M5 · One scope: lint.mk computes the own-file list once (git ls-files, minus skip.txt, minus the planted-fixture folder by name), and every tool runs on it from node_modules/.bin or the venv, never npx. tsc fails closed on a project generated from that list with scripts/lint/tsconfig.json's options (no hand-kept include; exit status decides; output never filtered), and that project feeds ESLint's type-aware rules. Version 1 has no edit hook and no `F=` mode.
  - M7, M11 · scripts/progress.py may have 420 formatted code lines (D-166's sketch at width 100), a per-file cap in budget.sh naming D-166; every other Python file stays at 250 (amends D-166's "about 280 typed lines"). PROG v4, at 530, gets a skip line under P001-A.PROG until its next version reaches 420; when that version takes progress.py off skip.txt, a small LINT version adds Ruff S314's per-file ignore in scripts/lint/, naming D-166, with its register line. The reason, recorded now: S314 fires once on PROG v4, but progress.py reads the JUnit files the project's own test runs write, so the input is trusted (D-166), and S314's fix would add a dependency, against rule 15 [inferred]; no defusedxml dependency is added.
  - M8 · CI is a detector, added in 1c: .github/workflows/lint.yml runs on every push and pull request, installs with `make lint-tools` and runs `make lint BASE=<start of the pushed range>` with enough history; actions are pinned by commit SHA; nothing is a required check. It goes in its own last commit; if the push is refused for the `workflows` permission, the merge is redone without it and the owner action is recorded.
  - M9 · D-194's scale rules in apps/api/src: no-await-in-loop, no call to a `*Sync` function, no module-level let or var and no module-level new Map or new Set; each message names the fix: Promise.all or one query, the async API, state in the database or the request.
  - M10 · knip waits for its first user, the first own TS module imported by another own module (expected in P002's first apps/api pocket); a small LINT version adds it then, its config measured at that base and its tags in the marker grep (amends D-176).
  - M12 · evidence/P001-A.LINT/rules.md, an output of the planted run, gives each configured rule's number, default, planted case and own hits at the base; a rule with neither a planted case nor an own hit is dropped, and unicorn/max-nested-calls goes now. The report's review-only questions go into every independent review's brief (D-172), question 16 rewritten as "does this version delete the skip.txt lines of the files it fixed?".
  - M14 · Version 1 ships as three versions built back to back (D8), each measuring its authored lines: 1a is lint without a gate, 1b the gate, 1c the meter, CI and the records; 1a splits by language if it passes about 300 authored lines.
  - M15 · The evidence follows D-195's pattern: before LINT starts, the orchestrator commits under evidence/P001-A.LINT/lab/ the lab scripts and inputs (the detekt.yml and fixture build among them), then the outputs, each naming its script's commit and path (planted and fixture logs, registry and OSV reads, measurements), then the scripts' deletion. REPORT.md, the judges' notes and the refutations are planning notes; this entry cites committed outputs and repository lines only.
- **Reason:**
  - The owner's rules 15 and 16: one number per concern reads at a glance and gives an agent one message per problem; an exhaustive match over a union must pass, and the draft's Python numbers failed one, so where a tool caps a match at 7 variants the cap is written down; exceptions in one reviewed folder show at a glance, while inline comments and stray configs hid them (measured).
  - CLAUDE.md:140 asked for stricter numbers; two stay at their defaults: parameters at 3, because 2 takes own JS hits at the measured commits from 2 to 10 (measured) and packing arguments into objects adds lines [inferred]; ComplexCondition at 3, to match the 3 operands of TS and Python.
  - [inferred] Merges are local, only tribe is pushed and sessions start outside tribe, so the gate lives in git hooks set by a make target, not in Claude Code settings, and CI detects. D-159 prefers registries and a published checksum, and D1 records each exception. D8 and D-194: the boundary and scale rules are written now, so no later pocket edits LINT's config, and three versions keep each near 300 lines. D-170 and D-195: evidence holds outputs only; a spike's tool may land on its branch but not survive its merge.
- **Undo:** delete scripts/lint/, lint.mk, .githooks/ and .github/workflows/lint.yml; restore the root eslint.config.mjs, the Makefile's lint target and package.json; unset core.hooksPath; restore CLAUDE.md:113 and :125-141.
- **Amended (14 Dec 2026, P002-A.E's ruling Q1):** choice 6's scripts/lint/tsconfig.json also sets experimentalDecorators, so NestJS's legacy decorators type-check (TS1241 without it, measured); erasableSyntaxOnly and the other options stay, and code with decorator syntax runs from its tsc build, since Node's type stripping cannot load it.
- **Amended (14 Dec 2026, P001-A.LINT 1a's fold):** 1a merges after three fix rounds (T009, then two in T010). Its defects list runs as four lists, one per test file that catches each defect (`specs/P001-A.LINT/defects/1a-numbers.json`, `1a-escapes.json`, `1a-scope.json`, `1a-skip.json`; 154 defects, each list at `--test-concurrency=1`), so a later change re-runs only the lists its files touch (Rule 20). Every rule added in a fix round is pinned on its pass side and its fail side, each with a planted defect, and the last fix check only confirms closure (the head's rulings R-f and R-g). After T010, a new spelling of an evasion family already pinned is a minor and a 1b follow-up, unless a builder would write it in normal work. `plan/crucial-paths.txt` lists LINT's code, tests, defects and evidence (nine entries).
- **Implementation note (P001-A.LINT 1b, 22 Dec 2026):** Choices 8, 9, 18 and 19 apply to the staged change against BASE. Changes to lint package lines require a register entry. A spike can keep a one-off tool on a topic branch until merge. The new-file check applies when BASE is HEAD or the caller supplies the CI range. The merge and activation on tribe remain T018.
- **Amended (22 Dec 2026, P001-A.LINT 1b, Rule 20).** The 1a reruns reached 19 of 34 scope defects and 15 of 23 escapes before interruption after about 80 minutes. Neither run produced evidence. Divide the three lists that read `lint.mk` by the assertions that catch each defect, as mapped in `specs/P001-A.LINT/plan.md`. Each part keeps its original test file, both helpers and every original target bound. The runner checks a clean baseline before and after each part. All 154 original defects remain, 76 in numbers and 78 in the 15 parts. The full clean suite, review and closure rules stay in force.

## D-201 · PostgreSQL 18 for the session, CI and DigitalOcean
- **Status:** decided, 2026-12-09, by P001-A.D (D-195). Amends D-157 consequence 3 (register :46); the guide's "15 or 16" gives way (C-126). Upgrade by 7 May 2030.
- **Evidence (measured, `evidence/P001-A.D/postgres.txt`, 2026-12-09 15:44 to 15:45 UTC at 20b039f, the setup script's check run again at 5384101 with the guard line committed in fd81ba5; 4 CPUs, load average 2.84 to 3.68):**
  - Here: 16.15, with JIT (`llvmjit.so`); Ubuntu's verified lists carry 16.16, and the installed changelog does not name CVE-2026-120154. 10 primary keys default to the built-in `gen_random_uuid()`; pg_stat_statements and btree_gist ship with 16 and 18.
  - 18 with no change to the system (checked before and after): apt, with its paths in scratch folders, ran the image's own PGDG setup script (unchanged since install; its keyring holds only key B97B0AFCAA1A47F044F244A07FCC7D46ACCC4CF8) with no signature or hash error; these checks stop the run when they fail. An install without recommended packages takes six packages, 10.2 MB: postgresql-18 and postgresql-client-18 18.7, liburing2, and newer libpq5, postgresql-common and postgresql-client-common. postgresql-18-jit (9.96 MB, plus 28.7 MB for libllvm19; 48.9 MB in all) is only recommended, so this 18 has no JIT. No maintainer script fetches anything or creates a cluster while 16/main exists; service starts are refused here. The extracted server prints `postgres (PostgreSQL) 18.7`.
  - Per new container (its apt lists are empty), each of three runs fetched 36.8 MB of indexes (the setup script's `apt-get update`) and 10.2 MB of packages. The setup script took 10.979, 31.241 and 45.935 s, while apt printed 3909, 1230 and 824 kB/s; the download 1.435 to 1.681 s.
  - Licences, from the copyright files: PostgreSQL for postgresql-18, postgresql-client-18 and libpq5, with BSD, Apache-2.0, Tcl and other terms for some files; GPL-2+ for postgresql-common and postgresql-client-common; MIT, LGPL-2.1+, and GPL-2 with the Linux syscall note for liburing2.
- **Evidence (documented, read 9 Dec 2026):**
  - DigitalOcean: new clusters offer 15 to 18 (Standard) and 16 to 18 (Advanced), default 18 (https://docs.digitalocean.com/products/databases/postgresql/details/limits/, last verified 18 Nov 2026), at the latest minor (https://docs.digitalocean.com/products/databases/postgresql/how-to/create/, last verified 8 Dec 2026). Standard's end of availability and end of life: 16, 9 May and 9 Nov 2028; 17, 8 May and 8 Nov 2029; 18, 7 May and 7 Nov 2030; Advanced has no dates (https://docs.digitalocean.com/products/databases/version-support-policy/, last verified 29 Oct 2026). A major upgrade runs in place, with downtime not predictable in advance, cannot be undone, and older backups stop serving point-in-time recovery; fork and test first (https://docs.digitalocean.com/products/databases/postgresql/how-to/upgrade-version/, last verified 12 Nov 2026). Both extensions: 16 to 18, both editions (https://docs.digitalocean.com/products/databases/postgresql/details/supported-extensions/, last verified 6 Oct 2026).
  - postgresql.org: current minors 16.16, 17.12, 18.7, 19.0; final releases 9 Nov 2028 (16), 8 Nov 2029 (17), 14 Nov 2030 (18); "always run the current minor release" (https://www.postgresql.org/support/versioning/). 16.16 fixes 43 listed vulnerabilities, two in row security, such as CVE-2026-120154; none listed for 18 is open in 18.7 (https://www.postgresql.org/support/security/). PGDG, its key and the setup script the image ships (https://www.postgresql.org/download/linux/ubuntu/). JIT "is beneficial primarily for long-running CPU-bound queries" (https://www.postgresql.org/docs/18/jit-decision.html). Features (https://www.postgresql.org/docs/17/release-17.html, https://www.postgresql.org/docs/18/release-18.html, https://www.postgresql.org/docs/18/functions-uuid.html).
  - GitHub: `ubuntu-24.04` carries 16.16 and `ubuntu-26.04` 18.7; `ubuntu-latest` was announced to move to 26.04 in November 2026 (https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md, with `Ubuntu2604-Readme.md`); standard runners for public repositories (https://docs.github.com/en/actions/reference/runners/github-hosted-runners).
- **Options:** (a) 16: installed here and on `ubuntu-24.04`; (b) 18: DigitalOcean's default, on `ubuntu-26.04`, installed here once per new container. 17 loses to 18: the same install, a shorter life, on neither image. 19 is out: DigitalOcean does not offer it.
- **Choice:** (b), at the current minor: today 18.7 here, on `ubuntu-26.04` and at postgresql.org; DigitalOcean's is read with `select version()` once the cluster exists.
  - Upgrade by 7 May 2030, DigitalOcean's end of availability for 18 on Standard: after it no new 18 cluster to rehearse the upgrade on [inferred]. Advanced has no date yet, so this date holds for both editions. The session and CI move with the database.
  - E: the bootstrap starts 18 from `/usr/lib/postgresql/18/bin` and installs nothing. One re-runnable script in `scripts/` (D-157 consequence 5), test-first in E, runs the image's `/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y` and `apt-get install -y --no-install-recommends postgresql-18`: no JIT, which mainly helps long CPU-bound queries; load is measured on the managed database (P084).
  - CI: a workflow that needs PostgreSQL runs on `ubuntu-26.04` by name.
  - D-157 consequence 3 becomes: "3. The engine's PostgreSQL is 18 (D-201): one re-runnable script installs it from the PostgreSQL project's apt repository once per new container, before the bootstrap; nothing else is installed with apt at session start, and the bootstrap installs nothing."
- **Reason:**
  - Timeline: no deadline (CLAUDE.md:66); launch, P100, has no date (ROADMAP-100.md:116). On 16, new clusters end 9 May 2028 and support 9 Nov 2028, so the live database would likely need a major upgrade near launch [inferred]; 18 moves both about two years later.
  - This schema and D-194. Matter: 17's WAL and VACUUM gains for write-heavy tables such as `app.outbox_events`; 18's asynchronous I/O; `uuidv7()` for the 10 random key defaults, so inserts stay on the newest index pages, chosen per table since a v7 key reveals its creation time [inferred]; pg_upgrade keeps statistics (DigitalOcean's use of it is not documented); `EXPLAIN ANALYZE` shows buffers (CLAUDE.md:317). Not now: skip scan, OAuth, MD5's deprecation (logins use SCRAM), virtual generated columns, WITHOUT OVERLAPS, RETURNING OLD/NEW, JSON_TABLE. 18 runs AFTER triggers as the role that queued them; the one AFTER trigger (0005_accounts.sql:115) is not deferred, so nothing changes [inferred]; E's database tests confirm it on 18.
  - Minors: 16.15 lacks 16.16's 43 fixes and this platform relies on row security (CLAUDE.md:245), so 16 also needs `apt-get update` and an install per new container; it would save the PGDG source and its checks, and keep JIT [inferred].
  - Cost of 18 (CLAUDE.md:61-63): the project's own repository, current (it carries 18.7), with no listed vulnerability open in 18.7; every licence above allows use, commercial use included, and their conditions bind copying and redistribution, which this project does not do [inferred]; key, signatures, hashes and maintainer scripts checked. A real install, the setup script and download above plus about 1 to 3 s to unpack and configure, takes about 13 to 51 s [inferred from these runs, the 0.472 s extraction of 7.7 of the 10.2 MB, and the maintainer scripts: no cluster, no start]: the time follows the fetch rate apt prints, which varies between runs. Alternatives: Ubuntu's archive keeps one major per release (16 on 24.04); the official Docker image needs a Docker daemon, which does not answer here (register :41).
- **Undo:** before production data exists, choose 16 again (E's binary path and script, CI on `ubuntu-24.04`, OA-05's line, D-157 consequence 3). After it, a major cannot go down in place: dump and restore into a new 16 cluster [inferred].
- **Amended by D-223:** the E bullet gains "The script is `scripts/pg-install.sh`; it first refuses a `postgresql-common` that `dpkg -V` shows changed, and `make testdb` runs it before the bootstrap (D-223)." (P001-A.E).

## D-202 · The cost plan: the best platform for the fewest credits (plan/03-cost-plan.md)
- **Status:** decided, 2026-12-09, by the orchestrator as CTO, on the owner's order (order of truth 1), verbatim: "trust you. You are my CTO. You have to take all the decisions. Do not ask me these things. Do not stop the work in disguise of asking me. Take all the decisions yourself. I know you will take the right decision. You are brilliant. You have a great mind. I have given you full authority over the platform. Build me the perfect platform. Always follow the golden rules. Just do not stop. Keep working in pockets and phases. Give your best. Always work in small and perfect pockets. Work in a way such that editing or working in a packet will not effect or disturb another packsts. Do not rush. Give your best. Be very, very sensitive to what we have already built. We have done great work. We are at the last phase of our application platform, so be very, very sensitive. Remember, we are building the world's lightest, most efficient, more importantly, most powerful, ultra-capable platform for my needs, and that must be perfect. Always follow the diamond rules. Now it's your responsibility कि मेरा best platform कम से कम दाम में कैसे बन सके। Best भी होना चाहिए और कम से कम दाम में भी होना चाहिए। ये तो बहुत ही ज्यादा खत्म ही नहीं हो रहा है, ऐसा हो गया। I trust you, तुम airtight plan बनाओ, जिससे मेरा credit एकदम कम से कम लगे और quality भी एकदम ना गिरे। जब तक plan नहीं बन जाता, बाकी काम रोक दो।" Work stopped at 23:30 IST until this plan was written; the three running fix rounds were stopped with their uncommitted work saved.
- **Evidence (measured, `scripts/cost-report.py` on this project's orchestrator session, 8 and 9 Dec):** $2,974 at API list prices (as of 23:45 IST); Opus 99%; reviews and skeptics 41% of the total; for Opus subagents, cache reads 46%, output 33%, cache writes 21%; the median subagent starts at about 64,000 tokens, about 60,000 of it the same fixed overhead in every agent, and takes 81 turns. [inferred from the review records] Five P001 units took four to six review rounds each.
- **Options:** (a) keep lean mode alone (CLAUDE.md 12.3); (b) the ten rules K1 to K10 of plan/03-cost-plan.md: ceremony once per feature, machines check first, context packs with turn caps and a smaller fixed context, the 30/70 model split, one review round, short documents, a budget per feature with a stop switch, the thin app first, P001's spikes proved by real work, and a lean orchestrator; (c) cut reviews further.
- **Choice:** (b).
- **Reason:** the cost comes from repetition, wandering agents and heavy documents, not from the quality bar. (b) removes those and keeps every check that finds defects: tests first, lint, the gate, mutation testing, and three Opus reviewers per lens on crucial code (RG1). (c) would risk quality. Escapes found by later gates are logged, and a kind of review that lets two through gets stronger again.
- **Undo:** delete plan/03-cost-plan.md, plan/cost-ledger.csv, scripts/cost-report.py, its test, its red log and evidence, the P001-A.COST ledger row and CLAUDE.md section 12.4; P001's spikes go back to their own pockets (D-195).

## D-203 · The fixed context floor: read-only jobs run as Explore agents (D-202 K3)
- **Status:** decided, 2026-12-09, by the orchestrator (D13), under D-202 K3.
- **Evidence (measured, 9 Dec, one-turn probe agents on Sonnet 5.5 told to reply "OK" with no tool call; first-call context from each transcript's token counts):** general-purpose 59,474 tokens; Explore (no CLAUDE.md, no edit tools) 52,104. A custom agent type written during a session is not offered until a new session starts ("Agent type 'lean-worker' not found").
- **What changes:**
  - Reviewers, skeptics and readers run as Explore agents (`agentType: 'Explore'` in workflow scripts). Their pack carries the CLAUDE.md sections they need (K3), because Explore does not load CLAUDE.md.
  - Builders and fixers stay general-purpose: they edit files.
  - `.claude/agents/lean-worker.md` (core file and shell tools only) is committed, for sessions that start in this repository. The first such session measures its floor and records it here.
  - The rest of the floor (about 52,000 tokens) is the harness's own prompt and the account's connectors. The levers that remain are fewer turns and fewer agents (K3, K5).
- **Options:** (a) keep every agent general-purpose; (b) Explore for read-only jobs, with the rules in the pack.
- **Choice:** (b).
- **Reason:** it saves about 7,400 tokens on every turn of every read-only agent, and the reviewer still gets the rules it needs, by section, in its pack.
- **Undo:** workflow scripts drop `agentType: 'Explore'`; delete `.claude/agents/lean-worker.md`.

## D-204 · God's Plan: one rulebook of 100 rules, and $10,000 for the whole build (GODS-PLAN.md)
- **Status:** decided, 2026-12-10, by the orchestrator as CTO, on the owner's order of 9 Dec, 23:46 IST (order of truth 1), verbatim: "तो final एक guide बनाओ। पहले ऐसे मत करो, जल्दबाज़ी मत करो। 100 और rules का, जिसमें मेरे diamond, ruby, सारे rules भी हों, but proper। मतलब, मेरी भी गलती है कि मैंने तुमको ज़्यादा ही कह दिया, तो तुमने सब कुछ में opus लगा के बार-बार जो भी कर दिया। ऐसा कुछ करो जो हमारा पूरा project $10,000 में बन जाए। जो बीत गया, उसको भूल जाओ, समझ रहा? Give your best। मुझे लगता है कि overview अगर ऊपर 5.5 करें और 30% काम और 70% काम student 5.5 करे, और तुम बहुत सारे rules and regulation लगा दो, तो बार-बार बिना मतलब का काम ना करना पड़े, बार-बार पढ़ना ना पड़े। हर कुछ का एक summary हो। मतलब, तुम better कर सकते हो, तो शायद हम लोग इसको कर सकते हैं $10,000 में, but Ruby नियम याद है ना: quality नहीं गिरना चाहिए। Best guide बनाओ, take your time, don't rush. अभी सिर्फ guide बनाना और कुछ मत करना। guide bna kr save kr lo. 100 rules - naam do gods plan sare rules isi ke ho ge pdf mujhe bi dena yaad kea diya krunga"
- **Evidence:**
  - [measured] D-202: $2,974 over 8 and 9 Dec, 99% on Opus 5.5.
  - [measured] D-199: Sonnet 5.5 found none of the known findings on a review lens, so every reviewer stays Opus 5.5.
  - [measured] `ROADMAP-100.md`: 111 features, 7 foundation units, 9 wave gates, 1 launch phase.
  - [inferred] Rule 22's prices and Rule 21's caps ($8,740, and $1,260 in reserve).
  - One Opus review (Rule 75): 8 major points, all fixed in place.
- **What changes:**
  - `GODS-PLAN.md` is the one rulebook; `docs/GODS-PLAN.pdf` is the owner's copy. Rules 1 to 18 are the owner's rules; Annex A holds the owner's words.
  - The build costs at most $10,000 of model usage from 10 Dec 2026 (Rule 19). Quality still wins (Rules 1 and 20).
  - Opus 5.5 is the head, Sonnet 5.5 the hands (Rules 29 to 37). The owner's words of 9 Dec amend "coded by Opus 5.5 everywhere" (CLAUDE.md section 1.1).
  - Annex B lists the older lines that give way; they are edited in place when work resumes.
  - Other work is paused by the same order; unmerged work is kept in `evidence/paused-2026-12-10/`.
- **Options:** (a) separate rule files plus a budget; (b) one rulebook above them all.
- **Choice:** (b).
- **Reason:** the owner asked for one guide that holds every rule. One file is read once, and the drift between rule files, which caused repeated work, ends.
- **Undo:** delete `GODS-PLAN.md`, `docs/GODS-PLAN.pdf`, CLAUDE.md section 12.5 and the pointers in `AGENTS.md` and `plan/03-cost-plan.md`.

## D-205 · The owner's band: Opus 5.5 builds 28% to 32% of the code (God's Plan version 2: Rules 21, 22, 25, 29, 30, 32)
- **Status:** decided, 2026-12-10, on the owner's words (order of truth 2; Rule 100), verbatim: "Most important work (min 28% max 32% will be done by opus 5.5 and rest of the work by sonnet 5.5)". Then, starting the work: "Start following the gods plan. Give your best and build me the world's most efficient, ultra-powerful, ultra-capable, ultra-modern, ultra-aesthetic platform for my needs. It should be perfect."
- **Evidence:**
  - [inferred] At version 1's targets Opus built about 23% of the pockets.
  - [computed] With 3 head-built pockets in each of the 61 ordinary units and 10 in each of the 57 with crucial pockets (`plan/crucial-units.csv`), the share is 31.9%.
  - [measured] D-199: Sonnet does not review.
- **What changes:**
  - Rule 32 sets the band, counted in pockets built over the whole build; the head's overview (specs, reviews, rulings) is on top. Rules 29 and 30 give the head the hardest other pockets the band needs.
  - Rule 22: an ordinary unit's target rises from $50 to $52. Rules 21 and 25: caps $8,922, reserve $1,078.
  - Annex A9 and A10 hold the owner's words. This is version 2 of the plan and of its PDF.
- **Options:** (a) the band over all model work, reviews included; (b) the band over the building work, with the overview on top.
- **Choice:** (b).
- **Reason:** (a) would move most reviews to Sonnet, which found none of the known findings (D-199), and break Ruby 1. The owner was told reading (b) on 10 Dec ("Opus code ka 28–32% likhega, plan aur review uske upar se karega") and then said go.
- **Undo:** restore Rules 21, 22, 25, 29, 30 and 32 and the summary from version 1 (commit 61d6f2d); Annex A9 and A10 stay.

## D-206 · CLAUDE.md becomes the always-on core; the old text is docs/CLAUDE-DETAIL.md with the same line numbers (GODS-PLAN.md Rule 45, Annex B)
- **Status:** decided, 2026-12-10, by the orchestrator, under God's Plan Rule 45 and its first step.
- **Evidence:**
  - [measured] D-203: a general-purpose agent starts with 59,474 tokens and an Explore agent with 52,104; most of the gap is CLAUDE.md, then 545 lines, read on every turn [inferred].
  - [measured] The repository holds 485 citations of the form `CLAUDE.md:NN` (`git grep -hoE 'CLAUDE\.md:[0-9]+' tribe | wc -l`).
- **What changes:**
  - `CLAUDE.md` is 116 lines: the owner's words verbatim, the rulebook pointer, the model split, how a session starts, how to work here, the safety lines, and where the detail lives.
  - `docs/CLAUDE-DETAIL.md` is the old `CLAUDE.md`. Its line 1 says what it is now; 9 other lines are edited in place, one line for one line (Annex B), and no line that quotes the owner changed.
  - `AGENTS.md` points to `GODS-PLAN.md` first. Superseded lines of `plan/03-cost-plan.md` point to the rules that replace them.
- **Options:** (a) split the old file into topic files; (b) keep it whole as one detail file with the same line numbers.
- **Choice:** (b).
- **Reason:** every old citation still resolves, packs quote the detail by section number, and nothing is rewritten twice.
- **Undo:** restore `CLAUDE.md` from `docs/CLAUDE-DETAIL.md` at the merge's parent, and delete the detail file.

## D-207 · Classes, live rooms and course sales are built as one separable block, ready to be white-labelled (the owner's request of 10 Dec, last priority)
- **Status:** decided, 2026-12-10, on the owner's words (order of truth 2), verbatim: "Ek chota sa request hai jab  classplus and only fans ke.modules banana toh uske modules ek copy ko alag se bi save rkhna including live classes , courses , videos , live room , one on one live room , selling courses. Taki hum coaching ko bi unka white branding krke bech paye and mera ek.project hai jeelive.ai usme integrate kr paye. But यह एकदम last priority है, मतलब easily possible हो तो ठीक, नहीं तो no worries. हमारा एकमात्र priority है God's plan and the guide. You know everything, right? You are the best."
- **Evidence:** [inferred] A second copy drifts: a fix made in one is lost in the other (Diamond Rules 15 and 16). A block with its own folders, its own API contract and brand settings costs only a boundary line in each unit's plan.
- **What changes:**
  - The units of courses, videos for courses, live classes and live rooms, one-to-one teaching rooms (D22, as a class, never a paid private chat: Rule 81), course sales, and the fan club's memberships and paid videos keep their code in their own folders. They import only contracts and adapters (Rule 78), never another Tribe feature, and read the brand (name, logo, colours) from settings.
  - Each such unit's `plan.md` says so. Nothing extra is built now. A white-label product (several brands with their own sign-in and payments, or a jeelive.ai integration) is a separate project, costed when the owner asks.
  - Annex A11 holds the owner's words.
- **Options:** (a) keep a second copy of the modules; (b) one separable block.
- **Choice:** (b).
- **Reason:** the same reuse with no drift, at almost no cost now.
- **Undo:** drop the boundary line from those units' plans.

## D-208 · How crucial work is found, split and kept with Opus 5.5 (the owner's order of 10 Dec)
- **Status:** decided, 2026-12-10, on the owner's words (order of truth 2), verbatim: "The great work: follow God's plan with 28% to 32% of Opus and the rest by Sonet. Opus will do the crucial work. That is very important. It shouldn't happen that normal work is being done by Opus and tough and crucial work is done by Sonet. No. 28% to 32% of the whole project is very crucial, so Opus must do that crucial work. Now, how to find those pockets? How to find the place over there? Maybe one pocket can also contain both of the works. That is very important."
- **Evidence:**
  - [measured] `plan/crucial-units.csv` marks 57 of 118 units crucial; by Rule 22's counts the head builds 31.9%.
  - [measured] W0-tools was planned before this test. Under it, budget, cost-report, summaries and the defect lists are crucial. The hands built them as Rule 33 trials under full review; the head owns them from round 2.
- **What changes:**
  - `plan/crucial-test.md` decides each pocket: 12 crucial kinds and 4 tags (`[head]`, `[head-band]`, `[hands]`, `[overview]`). One task line is one pocket.
  - A mixed pocket is split into a crucial core pocket and an ordinary shell pocket, so Rules 29 to 32 stay as written.
  - Pocket P001-A.CRUCIAL adds `plan/crucial-paths.txt` and a gate check: no hands commit changes a listed path, and every new task line carries one tag that agrees with the list.
- **Options:** (a) whole units only; (b) a test per pocket, core and shell splits, and a gate check; (c) the head builds every pocket of a crucial unit.
- **Choice:** (b).
- **Reason:** (b) answers the question where the work happens and is checked by code (Rule 60). (c) would push the head far past 32%.
- **Undo:** drop the check and the list. The tags stay.

## D-209 · `scripts/planted.mjs` is kept beside the mutation runner (GODS-PLAN.md Rule 63; spec P001-A.GP R18)
- **Status:** decided, 2026-12-10, by the head.
- **Evidence:** [measured] `planted.mjs` plants faults in the harness's own inputs: a secret, a bad log, a false number, a missing red log. It then runs the real tools and counts what slipped through. `mutate.mjs` plants defects in source code and runs a test command. The inputs, the oracle and the output are different, so folding one into the other would need two code paths behind one name.
- **Options:** (a) fold `planted.mjs` into `mutate.mjs`; (b) keep it as the harness self-test and keep `mutate.mjs` as the one runner for code defects.
- **Choice:** (b).
- **Reason:** Rule 63 asks for one runner for every list of planted code defects, and `mutate.mjs` is that runner. `planted.mjs` tests the harness, not a unit's code.
- **Undo:** move its faults into a defect list for `mutate.mjs`, then delete it.

## D-210 · The Sonnet trial of the kind "tool script" did not pass; tool scripts stay with Opus 5.5 (Rule 33)
- **Status:** decided, 2026-12-10, by the head, from the W0-tools reviews.
- **Evidence:** [measured] The three trial jobs, each reviewed by two independent Opus reviewers with planted defects:
  - budget (GP2): 2 majors the machine checks missed (a forecast of $0 when a unit is done; W0-tools never counted);
  - pack (GP3): 1 major (a byte count was not tested);
  - summaries (GP4): 4 majors (code fences hid paths; staleness was read from seconds; empty index choices; the doing state was untested).
  - Planted defects that survived the builders' own tests: 5 of the first 12 in budget, then 9 of a reviewer's 10 more; 8 of the first 12 in pack.
- **What changes:**
  - Tool scripts are `[head-band]` (D-208) until a new trial of three jobs passes.
  - A new trial gives the hands the reviewers' adversarial defects in the brief.
  - The G12 pack fix (Sonnet, round 2) counts as that trial's first job, checked like the others.
- **Options:** (a) keep giving tool scripts to Sonnet; (b) stop until a new trial passes.
- **Choice:** (b), as Rule 33 says.
- **Undo:** record a passed trial here.

## D-211 · A fix check of a proof tool blocks a merge only for a finding that normal work can cause; deliberate tampering with git's internals is a known limit (Rules 70, 72)
- **Status:** decided, 2026-12-10, by the head, after the owner asked on 10 Dec whether time was being wasted.
- **Evidence:** [measured] Recent fix checks of the proof tools:
  - progress.py: versions 4c to 4h.
  - W0-tools: rounds 1 to 4.
  - The checks of 4g and of round 3 found real holes that ordinary work can cause: a GIT_DIR or GIT_INDEX_FILE exported to a hook, a user's filter.
  - They also found holes that need someone to tamper with git's internals on purpose: a graft file, a loose object rewritten under its own id.
- **What changes:**
  - The proof tools (gate, mutate, redlog, pack, summaries, progress.py) trust three things: the git binary, the interpreter and the bytes of HEAD. Everything else under .git, the caller's environment, and user or system config are untrusted. One hardened git runner, a byte check of the worktree and an object hash check neutralise them. Each tool's spec lists every git call with its guard.
  - Once that list has been reviewed, a later fix check blocks a merge only for a finding that normal work can reproduce: a hook, an exported variable, a user's config, a crash, a race, or ordinary input. A finding that needs deliberate tampering with git's internals or with the tools themselves goes into the spec as a known limit, with its repro. It does not start a new round.
  - Product code keeps the grades of Rule 72 unchanged.
- **Options:** (a) a new round for every reproduced finding; (b) this boundary.
- **Choice:** (b). Quality comes first, but the agents that write here are ours, and each extra round costs one to two hours of Opus.
- **Undo:** delete this entry.

## D-212 · The owner's pause of 11 Dec and resume the same day; the standing order is restated (quality first, cost second, never one for the other)
- **Status:** recorded, 2026-12-11, by the head.
- **The owner's words, verbatim:**
  - 11 Dec, 02:45 IST: "Stop until sun 2 pm indian standard time"
  - 11 Dec, 15:59 IST: "Resume . Remember the god plan. Do not rush. You are the best. trust you. You are my CTO. You have to take all the decisions. Do not ask me these things. Do not stop the work in disguise of asking me. Take all the decisions yourself. I know you will take the right decision. You are brilliant. You have a great mind. I have given you full authority over the platform. Build me the perfect platform. Always follow the golden diamond rules and God's plan. Just do not stop. Keep working in pockets and phases. Give your best. Always work in small and perfect pockets. Work in a way such that editing or working in a packet will not effect or disturb another packets. Do not rush. Give your best. Be very, very sensitive to what we have already built. We have done great work. We are at the most important phase of our application platform, so be very, very sensitive. Remember, we are building the world's lightest, most efficient, more importantly, most powerful, ultra-capable platform for my needs, and that must be perfect. Always follow the diamond rules. Always remember: 1. Priority 1: quality. 2. Priority 2: being inexpensive. But the  rule is: never compromise on priority 1, that is, quality. Priority 1 and priority 2 always go hand in hand. Be vigilant, be perfect, give your best."
- **What happened:** at the pause, both builders were stopped, a planted-defect run was stopped (it put its planted file back itself), and the two branches in flight were saved on `tribe` in `evidence/paused-2026-12-11/`. The resume came before Sunday, so the Sunday reminder was deleted. The container survived, so the branches are taken up where they stopped.
- **Choice:** nothing in God's Plan changes. The work continues in the order of HANDOFF.md, one small pocket at a time, each in its own branch and worktree so that no pocket disturbs another; merged work is changed only through a new pocket with its own tests and review.
- **Undo:** none (a record).

## D-213 · Smart expense: the cheapest path that still proves quality; reviews stop when they run dry (amends Rule 70's fixed count; Rules 21, 22, 44)
- **Status:** decided, 2026-12-11, by the head, on the owner's words of 11 Dec: "Quality से कभी समझौता नहीं, यह बात एकदम सही है, लेकिन it has to be the smart expense, right? तो inexpensive तरीका हमेशा ढूंढना है और quality ensure करना है। … अगर quality ensure करने के कारण रास्ता महँगा है, तो फिर महँगा रास्ता चुनना होगा।" And, the same day: "Sonnet 5.5 से नीचे नहीं जाना है। हल्का करने के चक्कर में एकदम 100% sure हो कि नहीं, यह काम तो यह दूसरा model कर ही लेगा, तो ही जाना उससे नीचे। … Quality: priority 1, being inexpensive: priority 2, but दोनों hand in hand जाना चाहिए। एक-दूसे को support करना चाहिए, ताकि हम लोग कम से कम दाम में world best बना सकें।"
- **Evidence:** [measured, from the session's own transcripts at list prices, 10 Dec 00:00 to 11 Dec 16:00 IST] subagents cost about $500 and the head's own session about $95. By unit: P001-A.PROG about $208 (versions 4c to 4j: eight fix-and-check rounds on one script), the God's Plan tools about $121 (five rounds), SUITE about $54, CRUCIAL about $39 so far, the tools' follow-ups about $41. Most of PROG's and the tools' later rounds found holes that need deliberate tampering with git's internals, which D-211 now names as known limits. On CRUCIAL, the first reviewer of each lens found the blocker and every major; the queue was paused before four more reviewers read code that was about to change.
- **What changes:**
  - Reviews of a crucial unit run until they are dry, not to a fixed count. Each lens (correctness; evasion in normal work) gets one reviewer on the build. After the fixes, one new reviewer per lens reads the fixed code; that review is also the fix check. A third reviewer on a lens runs only if the second found a new blocker or major there. A lens is done when a review finds no new blocker or major. So every lens still gets at least two independent readers, and more only when the code shows it needs them.
  - When a review finds a blocker or a design flaw, the reviewers still queued are paused, the head rules, and they read the fixed code.
  - The convergence rule is the rule for every unit: build, review, one fix pass, one check. A minor goes to a follow-up pocket; only a blocker or major starts another round.
  - Before a pocket starts, the head writes its expected cost in the brief. If it reaches twice that, the head stops it, finds out why, and re-plans before spending more.
  - Long runs are done once, at the final code: a whole defect list runs once per fix pass; checks spot-run defects and compare blobs. Nothing expensive is run twice to learn the same thing.
  - Every progress update states the spend since 10 Dec; the head tracks cost per unit with the transcript totals.
  - The model floor is Sonnet 5.5. No pocket, review or helper runs on a smaller model unless the head is certain, from a measured trial on that exact kind of job, that the result is the same; until such a trial exists, nothing runs below Sonnet 5.5. Opus 5.5 stays the head and every reviewer (D-199).
- **Options:** (a) the fixed count of Rule 70 (three readers per lens and three on the fix diff, nine Opus reviews per crucial unit); (b) reviews that stop when dry.
- **Choice:** (b). It keeps two independent readers per lens as the floor and adds readers where the findings say they are needed; it does not lower the bar a fix must pass.
- **Undo:** delete this entry; Rule 70's count returns.

## D-214 · The owner's article of 11 Dec ("Opus plans, a cheaper model types") weighed against God's Plan: nothing in D-208 changes, and its band is judged on the finished build; no advisor mode, no Haiku; the hands boundary guards against accident and drift, not a hostile agent (Rules 21, 22, 32, 33, 70; D-208, D-211, D-213)
- **Status:** decided, 2026-12-11, by the head, on the owner's question of 11 Dec, verbatim: "Is your plan better than this. Talk something to incorporate but remember the gods plan and alsotoday." The owner pasted an XDA article of 9 Dec 2026 on Claude Code's `opusplan` alias (Opus plans, Sonnet builds) and its experimental advisor mode (Sonnet or Haiku builds and consults Opus). The owner's words that follow it are kept in the session: full authority to the head, quality first and cost equal without lowering quality, small pockets that do not disturb each other, "be very, very sensitive" to what is built, "i am very scsred please be cautious while working".
- **Amended the same day** on the owner's answer, verbatim: "Bhai maine bas pdhne ke liye diya krna whi jo ho shi. Crucial always opus 5.5. Final 28-32% opus 5.5 . Rest sonnet 5.5 at the end. Shuru ka hisab se koi fark nahi pdta." The first version's bullet "The head does not start any other new crucial unit before that, except to finish units already open" is withdrawn. Work follows God's Plan's own order, and the order is never bent to move the share early.
- **Evidence:**
  - [measured, the session's transcripts at list prices, 10 Dec 00:00 to 11 Dec 23:00 IST] Opus subagents $583.59, Sonnet subagents $3.43, the head's session $127.81: Sonnet did 0.5% of the spend. Every unit since 10 Dec was crucial (the proof tools, PROG, SUITE, CRUCIAL), so this is D-208 working as written, but it means the article's saving (Sonnet's tokens cost half of Opus's) has not started yet.
  - [from the article, not measured here] `opusplan` saved about 16% against Opus alone on one small build. The advisor mode cost more: Sonnet with an Opus advisor $0.87 against Opus alone $0.46, because each consultation re-reads the whole conversation without the prompt cache; Haiku with an Opus advisor $0.28 on one small task.
  - [measured] P001-A.CRUCIAL took four review rounds on 11 Dec. Every major was real, and A3's last one (a Sonnet commit on a pinned branch, merged by the head) is exactly what a Sonnet builder finishing an old branch would do. Some minors were exotic, such as a Unicode long s in a file name or a commit stored in UTF-16; they cost little to close.
- **What changes:**
  - God's Plan already splits the work the way the article recommends, at a finer grain. The head writes the spec, the tests and every crucial pocket. Sonnet builds ordinary pockets from an exact task line. Every diff gets an independent Opus review, which neither `opusplan` nor the advisor gives. Nothing in D-208 changes.
  - Crucial work is always Opus 5.5. D-208's band, 28% to 32% Opus 5.5 with the rest Sonnet 5.5, is judged on the finished build, as the owner says; the share early in the build means nothing. Once the hands boundary (P001-A.CRUCIAL) is in the gate, ordinary pockets go to Sonnet 5.5 in God's Plan's order, as trial jobs of their kinds (Rule 33). `scripts/budget.py share` is watched in each progress update, and Rule 32's corrections are applied so the finished build lands in the band.
  - No advisor mode. A Sonnet builder that hits a hard question stops and puts it in its report, and the head answers from its own cached context. That gives the same help without paying for uncached re-reads.
  - No Haiku. The article's Haiku figure comes from one small task, which is not the measured trial on our own kind of job that D-213's model floor requires.
  - The hands boundary is built against accident and drift by our own agents following their briefs, and against every ordinary tool, hook, config and input. It is not built against an agent that sets out to defeat it. Each review round still blocks a merge on any blocker or major that ordinary work could cause. After CRUCIAL's fourth fix pass and its one fix check, a finding that only deliberate evasion could produce goes into the spec's known limits or a follow-up pocket (D-211), not into a fifth round.
  - Caution for what is built: every pocket stays on its own branch and worktree; `tribe` changes only by a merge after the gate passes, checked again after the commit; nothing is ever force-pushed; nothing outside the scratch folder is deleted.
- **Options:** (a) switch to `opusplan` or the advisor mode for the hands' work; (b) keep God's Plan, start Sonnet's share as soon as the boundary holds, and draw the boundary's threat line.
- **Choice:** (b). It keeps an independent Opus review of every diff, which is the quality bar, and it reaches the article's saving through the band of D-208.
- **Undo:** delete this entry.

## D-215 · The owner's list of 43 open-source repos and the rea-video repo, sent on 11 Dec "only if useful": none is added to Tribe now; four go on a watch list for the units that may need them (Rules 1, 77, 80; D-214)
- **Status:** decided, 2026-12-11, by the head. The owner sent a video's chapter list, "43 Free Repos You Can Sell" (Scrapling, Dify, OpenSEO, Metabase, Paperless-ngx, Invoice Ninja, Listmonk, WhisperX, Pipecat, Chatwoot, Twenty, Activepieces, Formbricks, Documenso, Uptime Kuma, Typebot, Frappe HR and others), and the repo JuneYaooo/rea-video, with these words, verbatim: "Dekho kuch kaam ho toh hi use krna. Full satisfy ho tog decision khud lo." and "Yha jakar bi dekh lena lekin decide tum krna mai bas random de rha."
- **Evidence:**
  - [read, the list] The video sells outcomes to small businesses: each repo is self-hosted and run for a client as a service (price reports, invoices, inboxes, surveys, camera alerts, fleet GPS). None of them is a part Tribe's plan is missing.
  - [read, rea-video's README of 11 Dec] It breaks a video down shot by shot (filmed, AI-made or coded, and how to remake it) into a VIDEO.md file, as a Python tool run inside a coding agent. It analyses ads and clips for remakes; Tribe hosts and plays its creators' videos through Mux (Rule 77) and needs no such analysis.
  - [from God's Plan and this register] Rule 77 rents the best engine for video, live and payments; every self-hosted server would add a machine to run, patch and watch. The books' privacy rules already rejected hosted viewer analytics and the trackers Exodus lists (E11, C-010).
- **Choice:** nothing is added now. Work stays on God's Plan's order; a repo is never added because a list names it.
- **Watch list:** if a later unit needs uptime checks, a support inbox, bulk email or admin dashboards, its spec weighs Uptime Kuma, Chatwoot, Listmonk or Metabase against a rented service then, by Rule 80's numbers and the privacy rules, and records the result in that unit. rea-video belongs to the owner's ad work, outside Tribe.
- **Undo:** delete this entry.

## D-216 · One file-wide ShellCheck directive in `scripts/p001/platform-facts.sh` (SC2016)
- **Status:** decided, 2026-12-12, by the head at the merge of P001-A.A version 4e; proposed 2026-12-09 by version 4c (rework-A4b) and kept in versions 4d and 4e. The directive has been line 5 of the script since be7e996.
- **Evidence (measured, `evidence/P001-A.A/lint.txt` part 1, made at cc80185 with the script as committed in 3ca4490):** ShellCheck 0.11.0 on the script exits 0. The same file without line 5 gives five SC2016 notes (severity info: "Expressions don't expand in single quotes, use double quotes for that") and exits 1, at the file's lines 14, 26, 27, 28 and 31. Each note is on a command in single quotes that the script prints as written and then runs with `bash -c` (spec R2), so its `$` must reach `bash -c` unexpanded: the single quotes are the intent.
- **Options:** (a) one file-wide directive, with its reason on the same line; (b) one directive above each of the five commands (five lines); (c) no directive: ShellCheck exits 1 on the script at its default severity; (d) ShellCheck at `--severity=warning` for every script (P001-A.LINT), which hides every info note everywhere.
- **Choice:** (a): `# shellcheck disable=SC2016  # the single-quoted commands are printed as written, then run by bash -c`.
- **Reason:** one line instead of five (D15); only SC2016 is off, so every other check stays on for the whole file, and the reason sits beside the directive.
- **Undo:** delete line 5 of the script; ShellCheck then exits 1 with the five notes (`lint.txt` part 1).

## D-217 · D-158, D-161, D-162 and D-170 after P001-A.I version 3e (amends D-158, D-161, D-162 and D-170)
- **Status:** decided, 2026-12-09, by the orchestrator on the third independent review of P001-A.I (41 findings) and its re-reviews (13, 8 and 5 findings) and the fix check of version 3f (no blocker or major), all typed in `evidence/P001-A.I/review.md`; text by the builder of P001-A.I versions 3d and 3e (branch rework-I3b), folded by the head on 12 Dec 2026, after the merge of version 3f (it was left out of that merge by mistake). It adds "Amended by D-217" lines to D-158, D-161, D-162 and D-170; their choices stand, except D-170's "Keep the SDK manifest check that D-161 cites".
- **Evidence (measured, `evidence/P001-A.I/`, branch rework-I3b: version 3e's runs at 7721f90 and 83fd573; each line still holds for version 3f's final code, 8e03dbf, checked by the head at the fold):**
  - `scripts/p001/android-sdk.sh` has no `--check` (D-170). curl runs as `curl -q -fsL`; the CLI runs with HOME, ANDROID_USER_HOME and the XDG folders inside `<sdk>/.android`, its stdout on stderr and its stderr dropped; a CLI that exits non-zero ends the install with exit 5.
  - The CLI prints its notice of the SDK terms on stderr, so the script prints the link itself before the CLI runs (I1 in `integration-green.log`; the unit test "R1 from zero, …").
  - On a /tmp that was empty before the run, the install left one entry outside the SDK folder: `/tmp/hsperfdata_root`, an empty folder that the CLI's JVM creates when it is missing (`integration-green.log`: at 7721f90, version 3e's final code, and again at 40d23c4 for version 3f's). While it runs, the CLI also writes its repository index in `java.io.tmpdir` as `repo-index<digits>.tmp` and `repo-index<digits>.tmp.part`, and removes both before it exits; with a `java.io.tmpdir` that is not writable, the install exits 5 (the re-review of version 3c, break-it 0, typed in `review.md`; the second review's strace saw the same files, `review-v2.json`).
  - The one-off tools (`version-sources.sh`, `catalog-versions.py`, `sdk-manifest.py`) and `counts.txt` left `evidence/` (D-170); `version-sources.txt` names `git show a161025:evidence/P001-A.I/version-sources.sh` and the two tools it calls, `sdk-manifest.py` among them, at the same commit.
  - The release APK's download size moves by a few bytes with the debug signing key (`apk-sizes.txt`, header); the spike's builds wrote Kotlin daemon logs into /tmp through java.io.tmpdir (`build-times.txt`, problem 5).
- **Options:** for D-170's "Keep the SDK manifest check that D-161 cites": keep `sdk-manifest.py` in `evidence/`, or keep only its output (`version-sources.txt`, commit a161025) and let git hold the tool.
- **Choice:** the second, under D-170's first Choice line. The other lines below correct statements of fact that P001-A.I versions 3, 3c and 3d made stale (`docs/CLAUDE-DETAIL.md` section 9, check 6, D-206). Each line goes last in its entry; the old text stays as written.
- **Reason:** D-170's first Choice line deletes a one-off tool once its output is committed, and the manifest check ran once: its output is in `version-sources.txt`, which names commit a161025. Check 6 asks the register to describe the code and evidence it cites; an amendment line keeps each entry's old text next to what changed.
- **Undo:** `git show a161025:evidence/P001-A.I/sdk-manifest.py` brings the tool back; delete the "Amended by D-217" lines.

## D-218 · The app has one theme, dark, with the galaxy behind the glass; the owner's 11 UI videos are read into `GALAXY-GLASS.md` §12 (Rules 7, 92)
- **Status:** decided, 2026-12-12, by the head, on the owner's messages of 12 Dec (God's Plan Annex A12).
- **Evidence:** the owner's words; 14 videos received, 11 distinct by sha256 (the last three were byte for byte V3, V6 and V4). The head and the UI agent studied all 11 as contact sheets of frames taken at 1 to 8 a second [looked at]. Ten show glass controls, icon motion, loaders or a launch film; V1, V3, V4, V5, V6 and V7 show them on light or bright backgrounds, V2 (but for its last scenes), V9, V10 and V11 on dark, V8 both. `GALAXY-GLASS.md` §1 lists them by length and sha256 prefix; §12 gives 56 rows (each element, its Tribe place, its dark form, its motion and its budget-phone fallback) and 16 rows not taken, with the reason for each. The videos are not in the repository: it is public, and they show other products' names and designs (as for the captures of D-193).
- **Options:** (a) dark and light, as Rule 92 and the detail said; (b) dark only; (c) dark by default, light built later.
- **Choice:** (b). `GALAXY-GLASS.md` §4's light theme is removed, §5's Pull Cord and Theme Switch are not used (they were theme controls), and the gates of §11, Rule 92 and the detail check the dark theme only. Answers to the UI agent's three questions: the error colour stays for P006 §2G, which must make it differ from `accent.warm` and pass contrast on `space.deep`; the PIN strength row waits until the sign-in unit decides whether easy PINs are refused (no rule today in `docs/design/sign-in.md`); Pull Cord and Theme Switch get no new job.
- **Reason:** the owner's word ("Our app is to be dark background"); one theme halves the screenshots and checks of every design gate (Rule 92) and the colour tokens to build and test; the galaxy and the glass read best on dark. A light theme later would be a new decision, not a half-built one. Nothing built is deleted: the earlier Expo app's light tokens (`memory/product/phase4/`) stay as history.
- **Undo:** restore "dark and light" in Rule 92, `docs/CLAUDE-DETAIL.md` lines 345, 357 and 445 and `GALAXY-GLASS.md` §1, §3, §5 and §11, and §4's light theme from git history; every design gate then checks both themes again.

## D-219 · P001-A.B version 3 is cut to what has a user now: the full-suite XML, `names` and `comm` move to P001-A.S4, and the full-suite clause of check 3 waits for a pocket that needs it (amends D-168 and D-191)
- **Status:** decided, 2026-12-12, by the head (rulings B1 to B4 on the B version 3 re-aim at 15dec3b). It amends D-168 (plan/02-decision-register.md:213-232) and D-191 (:637-652). P001-A.B version 3 carries it (`specs/P001-A.B/reaim-v3.md`).
- **Evidence (measured at d6ddeb4):**
  - No layer writes JUnit XML yet. `package.json:22-26` passes no junit reporter, `scripts/suite.mjs:31-32` gives node only its spec and events reporters, and `evidence/suite/` does not exist.
  - `scripts/progress.py` has no `names` subcommand (:603-620). Its `judge` (:332-350) refuses a skip or a failure without an assertion, so it cannot read a full suite with inherited failures.
  - The only pocket that needs a by-name comparison of every layer before P002 is P001-A.S4. S4 moves `backend`, `frontend`, `mobile` and `test_reports`, and must measure its own before and after right around the move. A baseline taken in B now would be stale by then.
  - The harness layer is already judged by name at every run: P001-A.SUITE (`scripts/suite.mjs:51-59` with `scripts/test/test-names.json`, and `scripts/test/known-red.json`).
  - A commit's XML can only be committed in a later commit. So "the newest full-suite XML" in the full-suite clause of check 3 (D-191 :646; CLAUDE.md change T19) never holds the pocket's own tests.
  - `Makefile:25` chains the five layers with `&&`. At version 1's baseline, mobile-unit failed (`reports/P001-A.md:71`), so the two database layers after it never ran in `make test`.
- **Options:** (a) build all of D-168 in B now: XML per layer, masking, `names`, and a baseline with `comm -23`; (b) B keeps only what has a user now, and the rest moves to the one pocket that needs it.
- **Choice:** (b).
  - P001-A.B version 3 retires `scripts/verify-steps.mjs` and its test, deletes version 1's outputs that test deleted code, and makes the `test` recipe loop over the five layers. `make -k -s verify` stays the one command (D-168).
  - D-168's per-layer JUnit XML in `evidence/suite/<commit>/`, its masking, `scripts/progress.py names <dir>` and the `comm -23` proof move to P001-A.S4's re-aim. S4 decides how it proves its move by name. One option it weighs is extending `scripts/suite.mjs` to the other layers as a P001-A.SUITE follow-up, so that there is one name-proof mechanism, not two.
  - D-191's sentence "The full-suite clause of CLAUDE.md change T19 and `progress.py names <dir>` arrive with P001-A.B version 3" reads: "`progress.py names <dir>`, or what replaces it, arrives with P001-A.S4's re-aim (D-219). The full-suite clause of CLAUDE.md change T19 is cut until a pocket needs it; that pocket's decision brings it back with a design that does not need a commit's own XML."
  - D-191's evidence line "`evidence/suite/` does not exist; P001-A.B version 3 creates it (D-168)" reads "... P001-A.S4's re-aim decides it (D-219)".
- **Reason:** D15 and D16 (the owner's rules 15 and 16): no code without a user, and the smallest proof that answers the question. Rule 10 stays proved by name: SUITE proves the harness at every run, and S4 proves every layer around the move. The clause would add a second check to the proof tool whose fix rounds have cost the most (D-213), and it has no working design yet.
- **Undo:** delete this entry. D-168 and D-191 read as before, and B builds the XML, `names` and the baseline.

## D-220 · The template parts to remove, each once its replacement is proven (the Lightness list of plan/repo-map.md; D-178)
- **Status:** decided, 2026-12-12, by the head. It moves the Lightness list of `plan/repo-map.md` (:63-80, version 1 of P001-A.B) into the register, as D-178 chose. The map itself is deleted after P001-A.S4 merges (D-178). Each pocket id was checked against `plan/progress.csv` on 12 Dec; titles there are the guide's.
- **Choice:** each part is removed only once its replacement is proven, by the pocket named. For the four folders of step 4, the proof is S4's own before-and-after run (D-219).
  - `backend` (the old FastAPI and MongoDB server, and the shim copy at `backend/server.py`): nothing in the engine reads it. Proved by P001-A.S4.
  - `frontend` (the old React web client): the same proof. Phase one builds web pages only where a browser is required. P001-A.S4.
  - `mobile` (the Expo SDK 58 shell): the same proof for the move. The native Kotlin app replaces it: the build path was proven in P001-A.I, and the app shell is P006-A.1B. P001-A.S4, P001-A.I and P006-A.1B.
  - `test_reports` (the old tester's output): the same proof. Tests and their output now live in `evidence/<pocket>/`. P001-A.S4.
  - `.emergent` (pod image, cron and markers): this container builds and tests with no Emergent file (D-157, P001-A.A), and the hosting spec `.do/app.yaml` replaces the pod. P001-A.V and P002-A.Q.
  - `.gitconfig` (the Emergent bot's identity): nothing to replace, since git never reads it. It is removed with the move. P001-A.S4.
  - The supervisor programs `backend` (uvicorn on :8001) and `mobile` (Expo on :3001): the API starts as a plain process here, and as the App Platform API service from `.do/app.yaml`. There is no worker component (D-190). P001-A.V and P002-A.Q.
  - The preview shim `apps/shim/server.py`, with `scripts/switch-to-engine.sh` and `scripts/rollback-legacy.sh`: App Platform routes `/api` to the API service, so no shim is needed (D-190; P002-A.R is retired). P001-A.V and P002-A.Q.
  - The Expo preview tooling (`scripts/mobile-switch.sh`, `scripts/metro-consumer-check.sh`, `scripts/test/mobile-switch.test.mjs`): replaced by the Kotlin app's Gradle build and its own tests. P006-A.1B.
  - The Chromium "Android profile" runner (`scripts/ui-runner.mjs`, `scripts/test/ui.test.mjs`, `scripts/test/e2e/`): replaced by Compose UI tests and Macrobenchmark on the Kotlin app; device numbers come only from real phones. P005-A.H.
  - The old app's probes (`scripts/legacy-probe.sh`, `scripts/legacy-counts.py`): nothing to replace, since they probe the old preview URL and MongoDB. They are removed with the move. P001-A.S4.
  - The pod paths in `scripts/secret-scan.sh` (`/app/.pgdata-app.env`, `/app/mobile/.env`): the scanner reads values from the environment it runs in, and also scans the git history. P005-A.U.
- **Reason:** the guide's lightness rule (P001 pocket B). The list must outlive the map that held it.
- **Undo:** delete this entry; the list is in git history at `plan/repo-map.md`.
- **Amended by D-229:** `.emergent` is deleted by P002-A.Y after its first live `/api` check, the proof for App Platform; the session's proof is F's plain-process run (`specs/P001-A.F/spec.md:65-70`). P001-A.V deletes nothing; P002-A.Q writes `.do/app.yaml` (P001-A.V, Q4 A).
- **Amended by D-229:** the supervisor programs `backend` and `mobile` are deleted by P002-A.Y after the same check; the API starts as a plain process here and as the App Platform service from `.do/app.yaml` (P001-A.V, Q4 A).
- **Amended by D-229:** the preview shim `apps/shim/server.py`, `scripts/switch-to-engine.sh` and `scripts/rollback-legacy.sh` are deleted by P002-A.Y after the same check, since App Platform routes `/api` to the API service with its prefix kept (`evidence/P001-A.V/sources.txt:32`); they are production paths, so P002-A.Y is L2 (D-226; P001-A.V, Q4 A).

## D-221 · Resource budget: the session's Avail and its memory cgroup's limit are the budget; no per-consumer budget; each later place's size is read by the pocket that first uses it (P001-A.C)
- **Status:** decided, 2026-12-12, by P001-A.C (D-195), as P001.md:33 asks. Amends D-195's row C (the row of the table in `reports/P001-A.md` that D-195 set): peak build memory moves to F and P001-A.S, and the count of heavy jobs gives way to the headroom under the memory cgroup's limit. The guide's per-consumer budgets (P001.md:32) give way. Keeps D-157 consequence 2 (register :45).
- **Evidence (measured, `evidence/P001-A.C/resources.txt`: the block of `specs/P001-A.C/plan.md` run at b3b1fea, 2026-12-11T23:10Z; 4 CPUs, no CPU quota, load 1.40 to 1.45):**
  - Disk: Size 270553174016 bytes, Used 45230563328, Avail 28579958784 (26.62 GiB). The 196742651904 bytes between them are held back by the mount's `resv_strict,resuid=65534` and cannot be written here [inferred from the options]. Ten writes of 268435456 bytes lowered Avail by 268083200 to 268603392. So Avail, not Size, is what a session can write.
  - Consumers: the working tree 82068166 bytes, the git directory 69550633, every node_modules of `npm ci` 78450597 (7959 files), the Gradle home 2378945881, the Android SDK 759592614, the npm cache 511468519; the session's scratch folder 15364000153, the largest. No PostgreSQL 18 and no `.pgdata` here.
  - Memory: the session's memory cgroup limit is 14338387968 bytes (13.35 GiB), 40960 bytes below D-157's 14338428928, read in another container. In 10 samples, each field read by name, the cgroup's usage had a median of 7709076 KiB, of which total_cache 5800428 and total_rss 64750; the working set (usage minus total_inactive_file, 3009738) had a median of 4699324 KiB, so 9303008 KiB (8.87 GiB) was free under the limit; its peak was 8687856 KiB. MemAvailable showed about 0.90 GiB in use.
- **Evidence (documented):** Claude Code on the web states no per-session disk, CPU or memory allowance (https://code.claude.com/docs/en/claude-code-on-the-web, read 11 Dec 2026). The guide's 6.4 GB `/app` was a pod's (P001.md:31); there is no pod (D-157, register :39; D-190, :619).
- **Options:** (a) the guide's budgets for node_modules, the PostgreSQL data dir and the media scratch space; (b) no per-consumer budget: the session's Avail and its memory cgroup's limit are the budget, and each later place's size is read, with its link, by the pocket that first uses it.
- **Choice:** (b).
  - Session: free disk is `df` Avail, never Size; memory is the session's memory cgroup limit, read where it matters, since it differed by 40960 bytes between two containers.
  - Read by: App Platform instance sizes and build limits, V and P002-A.Q before `.do/app.yaml` names a size (P001-A.Q's PIN runs use it, D-196, register :734); Managed PostgreSQL sizes, R, before the cost goes in OWNER-ACTIONS.md (docs/CLAUDE-DETAIL.md:242); GitHub runner sizes, the first pocket that writes a workflow (P002-A.U, or P006-A.1O if U is retired); 18's data dir, E; peak memory, where each process is built: F (the API) and P001-A.S (the first Gradle release build; S's spec must carry it).
  - Media scratch is retired in every place: no media byte passes the API (docs/CLAUDE-DETAIL.md:262; D-188, register :595; D-195, :702).
- **Reason:** the largest consumer the guide names, node_modules, is 0.3% of Avail [inferred: 78450597 of 28579958784 bytes]; a budget that nothing checks is a pocket with no purpose today (D15, D16); a later place's size is a document fact, read where it is used, not guessed here.
- **Undo:** add a number per consumer to this entry, with a check that reads it.

## D-222 · Retired notes are reviewed in two passes (amends D-195)
- **Status:** decided, 2026-12-09, by the orchestrator (CLAUDE.md D13), when the first six retired notes were written. It amends D-195's "one review pass covers all retired notes".
- **Evidence (measured: file and line in this repository, at 479408d):**
  - D-195 retires G, H, J, K, L, M, T and U, and one review pass covers all their notes (D-195's Choice).
  - M waits for the owner: it posts its restatement, and work moves on until the owner has seen it (D-195's Choice; CLAUDE.md:287). When the first pass started, the restatement had been posted but not yet seen; D-198 records it as seen.
  - T's note is a pointer: its start time and memory are measured where each process is built, and its device numbers come only from real phones (register :701). Writing it needs no number from F.
  - The six other notes are written: `specs/P001-A.G/spec.md`, `.H`, `.J`, `.K`, `.L` and `.U`, at 97dd7d2.
- **Options:** (a) one pass for all eight, so the six wait for M's restatement to be seen; (b) one pass per note, as each is written; (c) two passes: the six first, then M and T.
- **Choice:** (c). Each pass is one independent review, with its typed findings in each `evidence/<id>/review.md` (D-172, as amended by D-197). The second pass writes and reviews M and T next: M's restatement is seen (D-198), and T's note is the pointer in register :701.
- **Reason:** D13: work moves to the next pocket that does not depend on a blocked one (CLAUDE.md:100), and the six depended on nothing blocked. (b) costs a review per note; (c) costs one review more than D-195's one.
- **Undo:** delete this entry and the "Amended by D-222" line after D-195's Undo; a retired note not yet reviewed then waits to be reviewed with the rest in one pass.

## D-223 · PostgreSQL 18 here: one shared cluster in the main checkout's root, reached through git's common dir, with a lock and a reach check (P001-A.E)
- **Status:** decided, 2026-12-12, by P001-A.E (D-195, D-201; the head's ruling E2). Amends D-157 consequence 5 (register :48) and D-201's E bullet (:905), as quoted below; keeps D-201's choice of 18 without JIT.
- **Evidence (measured):**
  - Reach: the postgres user reaches the main checkout and not the scratch folder where pocket worktrees live (`evidence/P001-A.D/postgres.txt`, R2: exit 0 and exit 1); `/app`, the old bootstrap's data dir, does not exist here.
  - At 062ef1b, in a detached worktree of e-v1 (`evidence/P001-A.E/restarts.txt`, 10 runs each, 4 CPUs): the bootstrap brings 18 back with a committed row after a fast stop (median 0.403 s), a killed postmaster (0.399 s; at once, waiting for the zombie, 1.993 s), every server process killed (0.436 s) and an empty data dir (1.157 s); the no-op run takes 0.285 s.
  - `make testdb` exits 0 in 0.477 s on the shared cluster; the database tests pass 24 of 27 on 18, the 3 others fail at the tribe base too; the secret scan checks 4 of 4 role passwords, 0 hits (`evidence/P001-A.E/pg18.txt`).
  - Tests E1 to E15 (`scripts/test/pg/`): E14 runs the bootstrap, `scripts/test-db.sh` and the scan from a second worktree and finds the main checkout's data dir and env file; E15 starts two bootstraps together (one failed without the lock, in the review's 3 of 3 tries); E13 keeps the env file and loses the data dir (K5); E7 refuses a data dir the postgres user cannot reach. Defect lists: install 7 of 7, restart 22 of 22 caught.
  - A killed postmaster stays a zombie until PID 1 reaps it, 1.56 to 1.71 s here, and `pg_ctl` takes a zombie for a running server; a server started by `pg_ctl` inherited the lock's descriptor until the start closed it.
- **Options:** (a) a data dir in each worktree's root: unreachable by the postgres user in the scratch folder, and one cluster and port per worktree; (b) a fixed folder outside the repository, such as one under `/var/lib/postgresql`: reachable, but outside the repository, and the git-ignored names at `.gitignore:108-109` go unused; (c) one cluster in the main checkout's root (`.pgdata/`, the env file `.pgdata-app.env` beside it), found through git's common dir by `scripts/pg-bootstrap.sh`, `scripts/test-db.sh` and `scripts/secret-scan.sh`; the bootstrap takes `flock` on `.pgdata.lock` beside the data dir and checks that the postgres user can reach the data dir's parent.
- **Choice:** (c). `PGDATA` moves the data dir and the env file together; `make testdb` runs `scripts/pg-install.sh` and then the bootstrap, so a new container needs that one command.
  - D-157 consequence 5, "Every machine-specific setup must live in a re-runnable script in the repository, because the container does not persist.", gains: "The dev database lives, git-ignored, in the main checkout's root, shared by its worktrees, and `make testdb` rebuilds it in a new container (D-223)."
  - D-201's E bullet, "E: the bootstrap starts 18 from `/usr/lib/postgresql/18/bin` and installs nothing. One re-runnable script in `scripts/` (D-157 consequence 5), test-first in E, runs the image's `/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y` and `apt-get install -y --no-install-recommends postgresql-18`", gains: "The script is `scripts/pg-install.sh`; it first refuses a `postgresql-common` that `dpkg -V` shows changed, and `make testdb` runs it before the bootstrap (D-223)."
- **Reason:** the measured reach decides where the data can live; one dev database serves every worktree, as `/app` did on the pod; the lock answers two worktrees' test runs starting together (normal work, review F5); the reach check names the fix instead of an initdb error. Nothing new is placed outside the repository (D15, D16).
- **Undo:** set `PGDATA` (and `PGAPP_ENV`) to another folder the postgres user can reach; for a data dir per worktree, change the default in the three scripts from `--git-common-dir` to `--show-toplevel` (E14 then fails, by design); delete the two quoted additions.

## D-224 · The Sonnet trial of the kind "documented read with quote" did not pass at its first job; documented reads stay with Opus 5.5 (Rule 33)
- **Status:** decided, 2026-12-12, by the head (ruling N3), from the trial check of P001-A.N T002.
- **Evidence:** [measured] Job 1 (P001-A.N T002, Sonnet 5.5, 3b08c3f), checked by one Opus reviewer who re-ran every block (byte-identical, 22 commands; hygiene clean):
  - 1 blocker: "not found" for ListParts, DeleteObjects, PostObject and the checksum headers, which the Spaces API reference lists; it would have flipped R3's resumable gate.
  - 3 majors: the Pro price block printed nothing and had no not-found line; R2's minimum part size reported not found; R2's price change split from its grandfathering sentence, a pattern kept from the aim's own block (the head's, 9c99db4).
  - 2 minors (R2's limit footnotes dropped; the free tier and minimum storage duration dropped) and 1 nit (markup fragments, lines over 200 characters, one not-found line for six facts).
  - No machine check caught any of them: scan-logs, secret-scan and the gate look at secrets and logs only.
  - The head's redo (9da8484) fixed all seven: one transcript run in one shell, each fact its own grep with its own not-found line, two runs byte-identical. The review of the whole pocket then found that two pages were still unread (F1), which the fix pass read (c32e137).
- **What changes:**
  - Documented reads are `[head-band]` (D-208) until a new trial of three jobs passes (Rule 34).
  - The new trial gives the hands these seven findings as adversarial defects in the brief (D-210's practice).
  - A machine check, "every grep prints a match or a not-found line, one per fact", goes to the follow-ups; it would have caught findings 2 and 7.
- **Options:** (a) go on with jobs 2 and 3 (O's and P's reads, ruling N1); (b) stop until a new trial passes.
- **Choice:** (b), as Rule 33 says.
- **Undo:** record a passed trial here.

## D-225 · Images and files: DigitalOcean Spaces in BLR1, two buckets; private images by short presigned reads from the origin, public ones as server-made copies through the Spaces CDN; Cloudflare R2 with edge tokens is the way out (P001-A.N; D-186, D-188)
- **Status:** decided, 2026-12-12, by the head, from P001-A.N's capability table (`specs/P001-A.N/spec.md`), after its review (rulings RN1 to RN4, RN6) and its fix check (RG).
- **Evidence (documented, `evidence/P001-A.N/sources.txt`, read 2026-12-12; each page's own date in the spec):**
  - Spaces Standard Storage is in BLR1 (docs.digitalocean.com/platform/regional-availability, :50). R2 has no India location: its hints are best effort and `apac` is the nearest [inferred] (developers.cloudflare.com/r2/reference/data-location, :367-375).
  - Both take a presigned PUT and multipart uploads with ListParts, parts of at least 5 MiB, 10,000 parts (:29-33, :105, :287-295, :330, :360-362). Spaces also takes a POST form upload (:113); R2 does not (:276).
  - Spaces' CDN does not cache presigned reads (:17, :198); a new bucket takes 800 operations a second (:21), 100 buckets per account (:13). Its edge TTL is one hour by default, set per bucket and per file in seconds (docs.digitalocean.com/products/spaces/how-to/manage-cdn-cache, :211-215), and a path or wildcard can be purged through the API (:219-223); how long a purge takes is not documented (:225). A bucket's file listing is private by default; a public one shows every key (:154-156).
  - R2's presigned URLs do not work on custom domains (:280); an edge-served private read needs a custom domain and WAF HMAC tokens on Pro or above (:282, :405), $20 a month billed yearly or $25 monthly (cloudflare.com/plans, :412).
  - Prices: Spaces $5.00 a month with 250 GiB and 1,024 GiB out, then $0.02 per GiB stored and $0.01 per GiB out (:57-67); R2 $0.0185 per GB-month for an account started from 1 January 2027, Class A $4.50 and Class B $0.36 per million, egress free (:245-255).
  - DigitalOcean spend alerts send email notifications when spending crosses a percentage threshold of a monthly budget (docs.digitalocean.com/platform/billing/spend-alerts, :232), for total spend or specific products (:234); Spaces is not named on the page (:238); members with the owner or biller role create them (:240).
  - [inferred] Worked months: 250 GiB stored and 1 TiB out, Spaces $5.00 and R2 $5.06; 1 TiB and 20 TiB out, Spaces $215.04 and R2 $93.88 ($118.88 with Pro). R2 is cheaper past about 1 TiB out a month, or 4.1 to 4.9 TiB with Pro. D-194's yardstick, 100,000 image reads a second, would need 125 Spaces buckets for origin reads, and about $247,000 a month of Spaces egress before any CDN.
  - [measured, legacy] Emergent Object Storage has no delete, no signed URLs and no multipart (`docs/storage/emergent-object-storage.md:23`, :25, :32).
- **Options:**
  - (a) Spaces in BLR1. Private images: presigned reads from the origin with a short expiry. Images the product shows publicly: server-made public-read copies under keys no one can guess, through the Spaces CDN.
  - (b) R2. Private images: edge tokens on a custom domain (Pro plan). Public images: Cloudflare Cache.
  - (c) Spaces for files and public images, R2 for private images.
- **Choice:** (a), with these binding constraints, each with its owner:
  - Two buckets in BLR1: a public one behind the Spaces CDN, a private one without it; file listing private on both (:156); one per-bucket key each (:41), and no bucket policies. Private reads then share their 800 operations a second only with uploads [inferred, design]. Owner: the storage owner pocket.
  - The phone uploads to the private bucket's origin endpoint with a presigned PUT or presigned parts, never to the CDN endpoint (8100 KiB, :35), always to a private key with `x-amz-acl: private` signed into the PUT (:98, :124); it resumes by ListParts; a lifecycle rule ends unfinished uploads within Spaces' 30 days (:15). Owner: the storage owner pocket.
  - Members-only and paid images: presigned GET from the private bucket, valid for minutes; never public-read. Owner: the storage owner pocket, which sets the number.
  - A public image (avatar, public post) is a server-made copy in the public bucket: metadata stripped, the format re-encoded and checked (legacy REQ-95 to REQ-98, Q-4 "0 metadata in served"), under a fresh key from a CSPRNG of at least 128 bits, never derived from an id. Owner: the storage owner pocket.
  - No worker is added, and D-190 stands: it chose no worker component, to be added when a need is measured (register :633-637), and N measures none. A public copy's bytes never pass through the API (`docs/CLAUDE-DETAIL.md:262`). Where the copy runs (an App Platform job or worker component, DigitalOcean Functions, or an image supplier) is the storage owner's choice, made by a register entry that amends D-190 with the measured need if it adds a component; the re-encoding CPU at D-194's load is measured there [inferred]. Owner: the storage owner pocket.
  - Make-private or delete removes the public copy and purges its CDN path (:219-223). The public bucket's edge TTL stays at one hour (:211), the longest a removed image is served if a purge fails or is slow. Versioning stays off, so a delete is a delete (:183-189). Owner: the storage owner pocket.
  - Every PUT and part carries x-amz-checksum-sha256 (:120, :136). Owner: the storage owner pocket.
  - The move trigger is counted where it is made: the API mints every presigned read, so it counts mints per second per bucket and alerts at 400 a second on the private bucket (:25), about 4,000 users viewing private images at once at the yardstick [inferred]. Owner: the storage owner pocket, which builds the counter and its alert.
  - The bill: a spend alert on total spend at a $100 monthly budget (:232-234), set by the owner (:240; OA-05). It counts every DigitalOcean product, so it fires at or before Spaces alone reaches $100, about 10 TiB out a month at 250 GiB stored [inferred]; when it fires, the head weighs (b) or (c).
  - The account-deletion sweep of both buckets: P080 (G12; `docs/decisions/0006`:23).
  - The storage owner pocket: no P010 pocket fits (A06's 26 pockets build field privacy; its photo appears only in the acceptance check, P010.md:196), so P001-A.X records the owner; the storage file and these controls exist before P010-A.2D, A06's contracts [inferred].
- **Reason:** (a) adds no supplier and no sign-up: the buckets sit in OA-08's DigitalOcean account. Its origin is in Bangalore beside the API and the database, and every must-have is documented: presigned PUT and POST, multipart with ListParts, checksums, deletion, lifecycle, a purgeable CDN and a spend alert. Its limits (no edge cache for private reads, 800 operations a second per bucket) bind at about 4,000 users viewing private images at once [inferred], and the counter says when; the one storage file makes the move cheap. (b) is cheaper past about 1 TiB out a month (4.1 to 4.9 TiB with Pro) and is the only documented edge-served private read, but it adds a supplier, a Pro plan, a custom domain, and has no India location.
- **Keeps:** D-190 (one API, one migration job, one database, one static site; no worker component). D-225 adds no component.
- **Undo:** switch the storage file to R2, (b) or (c), with a new owner sheet; objects are copied with an S3 tool.

## D-226 · Checking scaled to risk, a cap on every pocket, one unit per phase, and plans 04 and 05 as the builder and cost plan (owner, 12 Dec; the independent judge; amends Rules 21 and 22, D-213 and D-224)
- **Status:** decided, 2026-12-13, by the head. It answers the owner's order of 12 Dec (every pocket's builder, Sonnet 5.5 or Opus 5.5 at extra effort, and its cost range) and the independent judge's report (`evidence/paused-2026-12-12/notes/judge-fable.md`, 1,047 of 2,000). It was reviewed once by Opus 5.5 (1 blocker, 8 majors and 4 minors, all taken; `evidence/D-226/review.md`).
- **Evidence:**
  - [measured] The session meter stood $1,003.38 above its 10 Dec start on 12 Dec at 16:41 IST, for 16 of 3,733 pockets (0.43%; `evidence/D-226/meter-12dec.txt`, `plan/progress.csv`).
  - [measured, meter deltas] This week's pockets cost about $25 (P001-A.C), $70 (P001-A.E), $45 (P001-A.N) and $19 (M and T together). Each ran one full ceremony for one pocket, and most needed at least one fix round.
  - [documented] The judge scored cost efficiency 15, speed 8 and budget fit 5: at that pace the budget ends at about 4% of the plan. It names all-Opus building as a risk. Its three changes: (1) checking scaled to risk; (2) units with a dollar cap and a forecast; (3) machine checks, then a Sonnet trial on test-pinned code.
  - [documented] Prices per million tokens (claude-api skill, read 12 Dec 2026):

    | Model | In | Out |
    |---|---|---|
    | Opus 5.5 | $4 | $20 |
    | Sonnet 5.5 | $2 | $10 |

    - [inferred, `plan/05-builders-all.csv`] In P001 to P004, failed trials raise the maximum by about 1.5% ($2,126 against $2,095).
    - [inferred, same file] From P005 on, failed trials raise it by about 10.9% ($27,811 against $25,070).
  - [inferred] Shares of the session's cost to 12 Dec (`evidence/D-226/meter-12dec.txt`):

    | Part | Share |
    |---|---|
    | Cache reads | 40% |
    | Output | 31% |
    | Cache writes | 28% |

    Context size, turns and the number of agents drive the cost.
  - [inferred] Plan 05 with this entry's rulings (`plan/05-builders-all.md`), against $8,997 left:
    - minimum $11,302;
    - practical $19,662;
    - maximum $30,795;
    - Opus share of build pockets 31.7%.
- **Options:**
  - (a) Keep one full ceremony per pocket.
  - (b) Checking scaled to risk, a cap on every pocket, one unit per phase, and plans 04 and 05 as the builder list.
  - (c) Option (b), plus cutting pockets now to fit $8,997 at the practical cost.
- **Choice:** (b), with these binding constraints:
  - **Three levels.** Each pocket's row in plan 04 or plan 05 names its level.
    - **L1 crucial** (the kinds of `plan/crucial-test.md`):
      - Spec, then tests first with red logs, then a planted-defect list run to 0 survivors.
      - Reviews as D-213 runs them:
        - one reviewer per lens on the build;
        - then one new reviewer per lens on the fixed code, which is also the fix check;
        - a third per lens only on a new blocker or major, until dry.
      - Opus 5.5 builds. This overrides plan 04's earlier L1 wording.
    - **L2 ordinary code:**
      - Spec and tasks in one aim step, then tests first.
      - A planted-defect list run by `scripts/mutate.mjs` (Rule 63).
      - Two independent Opus reviewers on each slice (Rule 69).
      - A fix check only after a blocker or major. At most 2 versions.
    - **L3, work that changes no production path of `gate.config.json`** (a doc, spike notes, a retired note, evidence, STATUS):
      - One agent aims and builds. For a Sonnet pocket, the head writes the exact text or file list and Sonnet only applies it (Rules 29, 30).
      - One Opus review. A fix check only after a blocker or major. At most 2 versions.
    - A pocket that changes a production path is L2 at least.
    - A third version of an L2 or L3 pocket needs the head's written ruling.
    - A pocket fixes only blockers and majors, and minors go to follow-ups (D-213's convergence, register :1064).
  - **Slices.** A slice is reviewed at the level of its highest pocket. It holds at most 400 changed production lines with their tests (Rule 68).
  - **Caps.**
    - Each pocket's cap is its `high` in `plan/05-builders-all.csv`. For P001 to P004 the file takes plan 04's rows and adds UP-L2 to the open L2 code rows.
    - A pocket promoted to Opus, or built by Opus after a failed trial, takes its `max`.
    - Every brief states the cap.
    - At the cap the agent stops and commits what it has. The head then narrows the pocket, changes the method, or records the overrun and tells the owner (Rule 20).
    - This replaces D-213's stop at twice the estimate.
  - **Rule 22, amended.** A unit's target is:
    - the sum of its rows' `practical` in plan 05;
    - plus the head's work for its phase.

    At 1.5 times that target the unit stops. Rule 22's switch is otherwise unchanged.
  - **Rule 21, amended.**
    - A wave's cap is its practical sum in plan 05 (sheet "Wave wise").
    - After wave 0 and wave 1, the head corrects the bands from `plan/cost-ledger.csv` and runs `plan/tools/builders-plan.py` again.
    - When a wave passes its cap, the head starts no new unit in it until three things are done: the reason is recorded, the method is changed where it can be (Rule 20), and the owner has the new minimum, practical and maximum.
    - **Budget stop.**
      - Spend since 10 Dec 00:00 IST is the meter less $3,085.86.
      - Ordinary work stops at $8,922. The $1,078 above that is Rule 25's reserve, for defects only.
      - Before a unit whose cap would cross $8,922, the head stops and reports, because spending more is the owner's decision.
  - **Rule 100.** `GODS-PLAN.md` version 4, with Rules 21 and 22 as amended here, and its PDF are made before P002 starts (follow-up FU-D226-GP).
  - **Units.**
    - From P002 on, a phase is one unit. A phase with two features is one unit per feature.
    - Each unit has one aim and one fold. Its pockets are task lines, built in slices.
    - The pocket ids and `plan/progress.csv` stay as they are (`scripts/progress.py`).
  - **Measure.**
    - After every unit, the head writes its cost to `plan/cost-ledger.csv`, from the meter delta and the agents' reported token use.
    - Every progress report gives the owner the minimum, practical and maximum.
  - **Builders.**
    - Plans 04 and 05 name each pocket's builder.
    - At each unit's change plan (A.C), the head confirms the Opus list. It may promote a pocket to Opus.
    - A crucial pocket never moves to Sonnet.
  - **The head's rulings here:**
    - P004-A.R (time rules) is the clock, crucial kind 5: Opus, L1, $10-24.
    - P001-A.S4 is L1, because lint and the gate read its paths (kinds 8 and 11): $14-30.
  - **P001 finishes fast.** Its open pockets go as plan 04 lists them. CRUCIAL and GP stay L1.
  - **Sonnet trials (Rules 2, 33, 34).**
    - K1, code under Opus tests: P002-A.M, P003-A.T and P006-A.1F.
    - K2, edits from exact text: P001-A.W, A.Y and A.Z.
    - Each job gets two Opus reviewers. A kind goes back to Opus at its first miss.
    - Machine checks come first. For K1: the red log, the gate's crucial-path check and the defect list. For K2: the changed files must equal the list.
- **Reason:**
  - [inferred] Most of the money went on one full ceremony per pocket, repeated fix rounds and long contexts. The judge's first change, checking scaled to risk, removes repeated ceremony where no harm is possible and keeps every crucial check.
  - Rules 63 and 69 stay for all code. The first draft of this entry cut them, and the review caught it. Keeping them costs about $1,450 to $3,200 over the build (plan 05), less than shipping a defect.
  - With caps, an overrun stops at a number known in advance.
  - Option (c) is too early: the bands are inferred, and wave 0 measures them. Adding budget or launching smaller is the owner's money decision, made on measured numbers after wave 1.
- **Amends:**
  - Rule 21: wave caps come from plan 05, corrected after waves 0 and 1, and there is a budget stop.
  - Rule 22: a unit's target comes from plan 05.
  - D-213: the stop is at the cap, not at twice the estimate; an L3 pocket has one agent for aim and build.
  - D-224: documented reads go back to Sonnet only after FU-N1's sources-transcript checker exists (pause README :33) and a new trial passes.
- **Keeps:** Rules 20, 32, 33, 34, 63, 68, 69 and 70; D-210; D-214; `plan/crucial-test.md`.
- **Undo:** if an L2 or L3 pocket ships a blocker or major that a later review or test finds, that kind returns to the ceremony from before this entry: Rule 69's two reviewers on every slice, D-213's convergence, and planted defects for code. The head records which kind returned, and why.

## D-227 · Payments: Play Billing in the app for digital purchases, Razorpay for physical goods and unrecorded live 1:1 calls; the test double's design
- **Status:** decided, 2026-12-13, by the head, from P001-A.P's purchase table and design (`specs/P001-A.P/spec.md`), after its review, fix check and third reader (`evidence/P001-A.P/review.md`). Rulings Q1 A (digital goods in credits), Q2 A (Play alone in the app), Q3 A (one double per capability file).
- **Evidence (documented, `evidence/P001-A.P/sources.txt`, read 2026-12-13; 149 facts, 139 found; Play Console Help pages show no date):**
  - Play's Payments policy (support.google.com/googleplay/android-developer/answer/9858738): virtual currencies, subscription services and "app functionality or content" must use Play's billing "unless Section 3, 8, or 9 applies"; its billing "must not be used" for physical goods; apps "may not lead users to a payment method other than Google Play's billing system"; in-app virtual currencies are used only in the app they were bought for (:16-30).
  - Play's answers (answer/10281818): a 1:1 online paid service needs no Play billing only if it is between two individuals and "not recorded and cannot be accessed or used again"; a tip is peer-to-peer only if 100% goes to the creator and it grants nothing digital (:38-40). India (answer/13306652): an alternative billing system may be offered, at a fee 4% lower, with every transaction reported within 24 hours (:54-64). Registration: "a US$25 one-time registration fee" (answer/6112435, :84).
  - Play Billing (developer.android.com/google/play/billing, updated 8 to 11 Dec 2026): a purchase starts with `launchBillingFlow()`; verify before granting; acknowledge within three days or it is refunded; notifications through Pub/Sub; subscription states active, grace period, on hold, paused, canceled, expired, revoked (:115-173). Play Developer API: `orders.refund`, `subscriptionsv2.cancel` and `.revoke` (:180-202).
  - Razorpay (razorpay.com/docs, read as India's): test mode moves no real money; Orders in the smallest sub-unit; the payment signature `hmac_sha256(order_id + "|" + razorpay_payment_id, secret)` checked before fulfilment; webhooks signed in `X-Razorpay-Signature`, duplicates known by `x-razorpay-event-id`, order not guaranteed; payment, refund and subscription events and states; refunds whole or part, not after 6 months (:208-392).
- **Options:** (a) Play Billing alone in the app for every digital purchase, Razorpay for physical goods and unrecorded live 1:1 calls; (b) Play Billing plus Razorpay as India's alternative billing from the start; (c) no in-app sale of digital goods, the web only.
- **Choice:** (a). Routes: credit packs, memberships and the Professional fee on Play Billing in the app; gifts, tips, unlocks, digital products and recorded courses through credits; a group live class is not documented and is treated as Play; Razorpay for an unrecorded live 1:1 audio or video call (a chat consult goes through credits) and for physical goods. The double: two implementations behind the payments and store-billing capability files (D-186), every call naming its provider step or labelled inferred, both providers' order, refund and subscription states, all 16 subscription states mapped to an entitlement, scripted tokens and an injectable clock; never real money, a live key or the network. Its builder: P021-A.B by default (a finding for P001-A.X), an L1 pocket (crucial kinds 1 and 9).
- **Reason:** Play's own policy decides the in-app route, and (a) needs no India enrolment or 24-hour reporting now; the double lets every money test run with no account, key or real money.
- **Risks:** a group live class (not documented); credits bought on the web and in the app need two balances or a rule that keeps Play-bought credits in the app; Pub/Sub, service-account and Razorpay live-mode costs and activation steps are not read.
- **Keeps:** D-186 (one file per capability); OA-05 (the owner makes every account and key).
- **Undo:** swap a capability file's implementation (D-186); a route changes by a new entry when Play's policy changes; (b) is the next step if India's alternative billing is wanted.

## D-228 · Live rooms: access is cut by removal with a revocation time, never by expiry; tokens we mint last at most 10 minutes
- **Status:** decided, 2026-12-13, by the head, from P001-A.O's run (`evidence/P001-A.O/probe.txt`, tool commit 3406694) and the Measured section of `specs/P001-A.O/spec.md`, after its review, fix check and third reader, the head's ruling final (D-213; `evidence/P001-A.O/review.md`).
- **Evidence (LiveKit 1.14.0 built here from the Go module proxy in dev mode, not LiveKit Cloud):**
  - Measured: in 10 runs with a 2 s TTL the last accepted join came 59 s after `exp` and the first refused one 60 s after (leeway 60.0 s, resolution 1 s plus a join; :205 to :218). A joined participant stayed past `exp` plus 90 s (:233 to :240) and received a refreshed token whose `exp` is 590 s after the first (:234). The Node SDK's token carries `nbf`, the mint second, and no `iat` (:148).
  - Documented: `tokenLeeway = time.Minute` through `jwt.WithLeeway` (src:147, :149); expiry "only impacts the initial connection"; a refresh lasts 10 minutes or the original's remaining lifetime, whichever is longer; on removal or a permission update "their existing token is automatically revoked" (src:17, :43, :45). Read 3 names no leeway (src:15, :47), and no doc read names `revoke_token_ts`.
  - Read in v1.14.0's source (`pkg/service/`), not measured, since no rejoin after a removal was run: a refreshed token is sent at the join and every 5 minutes, valid for the longer of 10 minutes and the remaining lifetime (`roommanager.go:64-65`, :799-809, :1196-1211). Revocation is off unless `token_revocation` is enabled, and is checked only when a connection is authorised (`wire.go:243`, `auth.go:114`, `roomservice.go:272-274`). A removal revokes a token only if its `nbf` (else `iat`) is strictly earlier than the cutoff: the removal time minus 60 s, or `revoke_token_ts` when given, which must lie within 60 s of the server's clock (`auth.go:139-155`, `roomservice.go:262-270`). A revocation lasts 11m10s from its store by default, said to match LiveKit Cloud (`revoketokenclient.go:25-26`, :45-47; `localstore.go:324-353`, `redisstore.go:964-983`); a single server keeps it in memory (`localstore.go:52`, :68). Removing a participant not yet registered still stores the revocation, and with `revoke_token_ts` reports success (`roomservice.go:273-281`, :288-294).
  - So [inferred from the source]: without `revoke_token_ts`, a token minted or refreshed in the minute before the removal still joins; a token longer than 10 minutes outlives the revocation through its refreshes; a join already past the check when the revocation is stored stays; a token stamped after the revocation time joins; a restart of a single server drops its revocations.
- **Options:** (a) treat `exp` as the end of access; (b) mint short tokens at join time and cut access only by removal with a revocation time; (c) shorten the leeway and the refresh in our own build of the server.
- **Choice:** (b). P041 and P043 specify and prove the exact protocol as crucial code (security), under these rules:
  1. mint a viewer's token only at the moment of joining, with a TTL of at most 10 minutes (the server refreshes a joined participant itself);
  2. cut access (removal, ban, refund, a paid live's end) in this order: our token endpoint refuses that viewer in that room, under any identity; then the room service's removal with `revoke_token_ts` set to our clock plus 30 s (inside the server's 60 s window); 15 s later, check that the viewer is absent, and remove again until it is; never by expiry;
  3. any server we run enables `token_revocation` with a TTL of at least the default 11m10s and keeps revocations in Redis, or never restarts within 11m10s of a removal;
  4. their planted-defect list holds each gap the source shows, and each must end refused: a removal within 60 s of the join; a rejoin with the 5-minute refresh, 5 to 6 minutes after the join; a join in flight at the removal; a token minted after the revocation time; a restart within 11m10s; a new identity at our endpoint. On LiveKit Cloud, rules 2 and 4 count only once the first live-rooms pocket's test on the owner's sandbox shows that Cloud honours `revoke_token_ts` (not documented) and revokes as src:45 says.
- **Reason:** under (a) a removed or refunded viewer could rejoin with a refreshed token for about 10 minutes plus 60 s, or, with a longer token, until its `exp` plus 60 s. Each rule closes a gap the source shows; the gaps are races, so P041 and P043 plant each one as a defect rather than trust one rejoin after a removal. (c) forks the server we will run on LiveKit Cloud first.
- **Risks:** LiveKit Cloud's leeway, revocation and `revoke_token_ts` are not measured; a later version may change `tokenLeeway`, the refresh, the cutoff or the revocation TTL; the `nbf` of a server-refreshed token is set in the protocol module, not read here [inferred: the mint time]; a denied data send gives the sender no error (R5, :181 to :188), so the client must not take a completed send as delivered.
- **Keeps:** CLAUDE-DETAIL.md:271-274 (LiveKit Cloud in India first, our own server later); D-157 (no pod; "here" is this container).
- **Undo:** a new entry if LiveKit Cloud or a later version measures another leeway or revocation; (b) costs nothing to drop.

## D-229 · Wiring: how the session and App Platform reach, start, migrate, recover and undo the API (P001-A.V)
- **Status:** decided, 2026-12-13, by P001-A.V (D-195), on rulings Q1 to Q5 A; R1 to R8: `specs/P001-A.V/spec.md`'s answers, holding the detail. Amends D-220's three lines and P002-A.Y's rows (R6: L2, two reviewers, $9-22, for production-path deletions; D-226); keeps D-190, D-221, D-223 and R's Q1 ruling.
- **Evidence** (src:N: `evidence/P001-A.V/sources.txt`, read 2026-12-13; K: spec):
  - [measured] K1, K2, K6 to K12; the 1 s pool wait (`apps/api/src/db.ts:6`). [documented] K3, K5, K15, K12's `app_user` rule; [documented, parts inferred] K13, K14.
  - [documented] Readiness stops traffic, liveness restarts (src:22, :41); `termination` drains 15 s, then 120 s to KILL (src:43); an unset job kind becomes POST_DEPLOY (src:48).
  - Not documented. P002-A.Y, live: overlap (src:56), a rollback's or failed job's effect (src:64, :76), a process exit, the router's hops (src:102), the `/api` rule order, running `down`. P002-A.Q: BLR1's price (src:88), the static site's (not read), node-postgres's page date (src:120), its `sslmode=require` handling, two users per app spec, HOSTNAME's privacy, the certificate's names, the first deploy's order (src:106), plaintext's refusal (R :139).
- **Options:** (a) migrations at the API's start; (b) as the PRE_DEPLOY job, the API never migrating (D-190); for `/api`, (c) an ingress rule keeping the prefix; (d) its own host.
- **Choice:** (b), (c).
  - Reach here (R1): `make testdb`, `up`, the API on loopback 8002 as `app_user`, without TLS (the local mode); demo mode until a server is live.
  - On App Platform (R2): `/api` with `preserve_path_prefix: true` (src:32), the static site at `/`, `http_port`, `HOST` all IPv4 interfaces (src:114), HTTPS release builds. `trust proxy` stays loopback: one 1200-a-minute limiter bucket for every client [inferred], test data only; P002-A.Q (L1) makes the hop count configurable, tested at 0, 1 and 2 hops, and P002-A.Y sets and checks it live (R2).
  - Start (R3): `health_check` at `/api/health` (Q2 A), `timeout_seconds` above the pool's 1 s; one instance, so a readiness failure is a full outage [inferred]; liveness only TCP; default `termination`, which the 10 s drain fits [inferred].
  - Migrations (R4): the job, kind written PRE_DEPLOY, runs `up`, no `--with-test`, as `owner_migrator`; migrations only add, the old release serving the new schema until cutover [inferred from src:48].
  - Crash (R5): a database outage stops traffic, restarting nothing [inferred]; the 30 s idle close beats the NAT's expiry; a dead job's migration rolls back (its lock: R5).
  - Connections (R7): the API's 10 and the job's 1, direct, in the cluster's VPC (src:34), from the bound `DATABASE_PRIVATE_URL`'s parts, `sslmode` dropped (it overrides `ssl`, src:124), with `ssl: { ca: CA_CERT }`. Rules, each tested by P002-A.Q: outside the local mode, no `CA_CERT`, no start; the host check is never turned off (fallback: the public host, fully verified; R7); the API starts only as `app_user`. The job takes `owner_migrator` from the block's bindings; if no second user can be bound, the API takes `app_user`'s password from an owner-entered SECRET variable (R7).
  - The owner's part (R8): OA-08 (`OWNER-ACTIONS.md:89-92`), OA-05 (:54-58), the `vpc` field's VPC id, then the egress IP, then the app as trusted sources, before the app is relied on. Default if unread [inferred]: no trusted source during a first deploy running the job (password required; test data only, a named risk). The API and the job at `apps-s-1vcpu-0.5gb`, $5.00 a month (src:84, :86); P007-A.PIN re-runs at this size and may raise it (D-221). P002-A.Q reads the order, writes the steps.
  - Live (P002-A.Y, R7): `pg_stat_ssl` shows the app's connections encrypted; wrong CA, host name and plaintext refused; the private address and `app_user` seen; outside-VPC connections refused.
- **Reason:** (a) migrates as `app_user`, which the migrator refuses (R4); the job runs once, before traffic. (c) keeps one host and the API's paths; (d) adds a domain. Readiness, not liveness, keeps an outage from becoming a restart loop.
- **Undo** (R6): before the first deploy, remove from `.do/app.yaml` what this adds and revert P002-A.Q's TLS, user-guard and hop-count changes; after it, roll back (src:58, :60) and `down 1` per migration before real rows, by default from a PRE_DEPLOY job; a new entry supersedes this. P002-A.Y deletes the pod parts after its first live check (Q4 A).

## D-230 · $17,000 is the hard limit for the whole build, and 4 Jan 2027 the date; ordinary work stops at $15,300 and $1,700 is held for defects (owner, 13 Dec; amends D-204 and D-226)
- **Status:** decided, 2026-12-13, by the owner (order of truth 1), verbatim, about 21:20 IST: "Always follow.gods plan and  guides. Build me worlds best but being vigilant and inexpensive as much possible. 17000 is hard limit follow.it". Minutes later, verbatim: "For speed  i give you 20 days. Meaning 4th january2027". The first message answered the head's projection a few minutes earlier (about $20,000, range $17,000 to $31,000, 1.5 to 3 months, unproven until P002's first 10 pockets). Recorded by the head.
- **Evidence (measured 13 Dec, 21:15 IST):**
  - Spent since 10 Dec 00:00 IST (Rule 19's meter): $1,217, for 26 of 3,734 pockets (`plan/progress.csv`), about $47 a pocket; P001 holds the harness, gate and decision pockets.
  - `plan/05-builders-all.md` (D-226): minimum $11,248, practical $19,577, maximum $30,678 for all 3,734 pockets.
  - Left for ordinary work under this entry: $15,300 − $1,217 = $14,083 for 3,708 pockets, so about $3.80 a pocket on average: between the plan's minimum ($3.01) and its practical figure ($5.24).
- **Options:** (a) keep D-226's $10,000 stop and ask again at it; (b) the owner's $17,000 as a hard limit, with a defects reserve inside it.
- **Choice:** (b).
  - The whole build, by Rule 19's meter, never passes $17,000. Ordinary work stops at $15,300; the $1,700 reserve pays only for defects, under Rule 25. At $17,000 every model call stops, and the head reports what is built and what is left.
  - Rule 20 under a hard limit: the budget still never buys a quality cut. When the budget collides with a required check, the method changes first (slices of 3 to 5 small pockets per agent with one review per slice, shared cached packs, Sonnet 5.5 building every pocket its trials allow, fewer re-reads); if no method fits, the order changes: what the first release needs is built first, at full quality, and the rest waits for the owner's word. Two Opus 5.5 reviewers stay on money, sign-in, privacy and crucial code (D-226 L1 and L2).
  - Checkpoint: after P002's first 10 pockets, Rule 24's forecast (spent so far plus every remaining pocket at its measured cost) goes to the owner. If it passes $15,300, the head re-plans in the order above that same day and reports it.
  - Every report and every progress update gives the amount spent against $17,000.
  - The date: 4 Jan 2027. The whole plan by then needs about 3,708 pockets in 21.5 days, about 7 an hour around the clock, against the head's target of 4 to 5. So: up to 5 agents at once (not 3) wherever units share nothing and the machine's headroom allows (D-221); before P002 starts, the head writes the order of pockets that make a first release, so a working app at full quality exists early even if the whole plan does not fit by the date; the P002 checkpoint forecasts the date as well as the money.
- **Reason:** the owner's order; it replaces D-226's $10,000 stop, which the measured plan (practical $19,577) could never meet, and it forbids the overrun that Rule 20 allowed.
- **Amends:** D-204 and Rule 19 ($10,000 reads $17,000, a hard limit); D-226's budget stop ($10,000 with $8,922 for work reads $17,000 with $15,300 for work); Rule 20's last sentence (no overrun: the order changes instead); Rule 25's reserve ($1,078 reads $1,700); Rule 96 (against $17,000).
- **Undo:** only by the owner's word.

## D-231 · Priority order under D-230: the first release is waves 0 to 3 and then wave 8; waves 4, 5, 6, 7 and 9 follow in that order (owner, 13 Dec)
- **Status:** decided, 2026-12-13, by the head, on the owner's request of 13 Dec, verbatim: "Priority order banao na also video and live ka 100% infra banaoge ya 100% api loge ya mix . Mujhe kha account banana hoga ? Also database aws mumbai rkhe ?". D-230 asked for this order before P002 starts.
- **Evidence (`plan/05-builders-all.md:27-36`, practical sums):** W0 foundation $1,931; W1 accounts and the first video $2,104; W2 the paywall and the ledger $1,788; W3 a recorded course $1,695; W4 live batches $1,857; W5 money out, money back, reviewers $2,346; W6 micro-drama $1,963; W7 fan club $2,048; W8 safety, privacy and release $1,777; W9 the finish list $1,920. In the old order, W8 comes after $15,732 of practical cost: past D-230's $15,300, so no release would ship at the practical figure.
- **Options:** (a) keep W0 to W9 in order; (b) move W8 up so the first release ships first.
- **Choice:** (b). First release: W0, W1, W2, W3, then W8 (practical $9,295 in all; about 1,850 pockets, about 4 an hour to 4 Jan 2027). Then W4, W5, W6, W7, W9 while D-230's money and date allow. W8 covers what is built by then; each later wave carries its own safety and privacy pockets for what it adds. Real payouts, refunds and publishing stay owner-only.
- **Keeps (the owner's other questions, already decided):** video through Mux, which converts, stores and serves, behind one adapter (D-186, register :546-556); live rooms through LiveKit (D-228), its hosting read at W4 by measured cost; our own code is the API, the database, the ledger and the Android app; DigitalOcean in Bangalore for the API, PostgreSQL and Spaces, one account (D-190, D-201, D-225), not AWS Mumbai; outside accounts only when their phase starts (OWNER-ACTIONS.md OA-05, OA-08, OA-09).
- **Reason:** D-230: a working app at full quality before the money or the date runs out.
- **Undo:** the owner's word, or the P002 checkpoint's forecast showing all ten waves fit.

## D-232 · The owner's report format: pockets, work done, satisfaction out of 2,000 (owner, 14 Dec)
- **Status:** decided, 2026-12-14, by the owner, verbatim: "यार, ये सब update मत दिया करो। Number of pocket बताओ, work done बताओ, and satisfaction level बताओ, 2,000 point में से, 20 × 100 में से।"
- **Choice:** every report to the owner (the 3-hourly one and any answer to "update?") gives only: (1) pockets done, N of the ledger's total and the change since the last report; (2) work done, 2 to 4 short lines of what was finished; (3) satisfaction out of 2,000, twenty scores out of 100 in one table; and one line of spend against D-230's $17,000. The twenty, fixed so reports compare: 1 plan adherence, 2 code correctness, 3 test strength, 4 security and secrets, 5 review rigor, 6 records, 7 tooling, 8 scale readiness (D-194), 9 first-pass quality, 10 estimate accuracy, 11 pocket throughput, 12 pace to 4 Jan, 13 cost per pocket against the plan, 14 user-visible product, 15 Android app, 16 outside services ready (D-231), 17 parallel work, 18 reporting to the owner, 19 blocker handling, 20 confidence in the first release on time. Scores are the head's honest judgement; a low score names its cause in the work-done lines.
- **Keeps:** `scripts/progress.py`'s six lines are still written to PROGRESS.md and committed every 3 hours; only the message to the owner changes. Rule 96 (spend reported against $17,000) stays as the spend line.
- **Reason:** the owner's order: shorter reports that show the count, the work and an honest score.
- **Undo:** the owner's word.

## D-233 · The factory plan: the unit is the build unit, five lanes, one checklist (owner, 14 Dec; amends D-213, D-226)
- **Status:** decided, 2026-12-14, by the head, on the owner's order, verbatim: "रोको सभी काम को और new plan बनाओ, जो world best हो। ... खुश नहीं हो तो हर pocket के आदमी better क्यों नहीं करने का plan करते?"
- **Evidence:** 27 of 3,738 done, about $55 and 1 to 2 pockets a day against a plan of about $5 and 80 a day; the first release is 1,653 pockets in 100 units of about 26 (`plan/05-builders-all.csv`); reading context is most of the bill.
- **Choice:** `plan/06-factory-plan.md`: one spec, review and fold per unit in three stages; a golden unit and a generator; five lanes from `plan/queue.md`; review by risk once, one fix round, a closure check (R-g, R-f); `plan/builder-checklist.md` in every brief; a context pack per stage; mutation by sample except crucial money, auth and row security; Sonnet trials now. LINT 1c moves to a new W8 row. A pocket may build before its phase's gate and merges after it.
- **Amends:** D-213 (a fix check is a closure check after one fix round), D-226 (levels apply per unit stage, not per pocket). Where God's Plan says pocket for review, mutation run and fold, read unit stage.
- **Reason:** the owner's order; the bill is context read per agent run, so fewer, better-fed runs.
- **Undo:** the checkpoint after three units, or the owner's word.

## D-234 · Rebuild the first command and database controls from their tests (P002-A.A, C-063)

- **Status:** local decision, 22 December 2026. Applies Rules 52 and 97 and narrows D-179.
- **Evidence:** The build guide records the P004 ordering breach at `memory/product/TRIBE-BUILD-GUIDE/GUIDE.md` lines 616–619. `memory/product/try/P003/report.md` line 34 identifies B, G and O. A later mutation can show detection but cannot establish the original order of work.
- **Options:** Readmit these implementations after a new failure, or reproduce the required behavior from the books and tests independently.
- **Choice:** Rebuild the implementation introduced by 2e02d2a and the first P003 role bootstrap, row policies and append-only controls from failing tests. Exclude that production code from builder references, copying and restoration. Preserve the historical checkout. Work in the owning isolated unit, establish the failure without the old implementation, then write the smallest passing replacement. Preserve applied migration history and use a new migration for an existing database. Record the new source and tests at review. D-179 continues elsewhere.
- **Reason:** A green surrounding build cannot establish how an inherited control was developed.
- **Undo:** A later decision can correct the affected scope with primary evidence of test order. Rule 52 still applies.

## D-235 · Separate migration and API logins on fresh installations (P003-A.B, C-068)

- **Status:** local decision, 22 December 2026. Applies D-181, D-182, D-190 and D-234. Only the role question of C-068 is settled.
- **Evidence:** On a private PostgreSQL 18 cluster, the numbered chain needed SET ROLE for epoch_admin and failed on auth_tx_open without inherited auth_admin rights. The API needs neither. See `evidence/P003/roles.txt` in P003. Accounts tests need auth_admin and the old worker tests still use a worker connection.
- **Options:** Keep worker login, remove historical role names now, or retain the names without their own login.
- **Choice:** Give app_user the sole runtime login and owner_migrator a separate DDL login. Only the latter can assume auth_admin and epoch_admin. It inherits auth_admin rights only. Neither grant is delegable. Keep app_guest, app_staff and app_worker without login for historical grants. Do not install test_provisioner. Credentials are provisioned separately under D-190.
- **Reason:** The numbered migrations can run unchanged with one API pool. Retire epoch_admin with the old migration dependency. Port worker-dependent tests before switching the shared development setup. This decision changes no live roles.
- **Undo:** Keep the current cluster on its prior provisioning path. Supersede this decision and rerun the empty-cluster chain before changing the new-install role set.
- **Amended 22 December 2026 (sign-in lane):** app_worker has its own login since D-242, because the worker runs apart from the API. app_user may take app_staff for one transaction with `set local role`, after a strict staff session; it inherits nothing from it. Both provisioning paths say so (`db/provision/roles.sql`, `scripts/pg-bootstrap.sh`). app_user statements end after 900 ms, so a slow query frees its connection before the caller gives up.

## D-236 · The vertical drama app first: 225 pockets in 9 phases (owner, 22 Dec; amends D-186, D-231, D-233)
- **Status:** decided, 2026-12-22, by the head, on the owner's order, verbatim: "Let's build the vertical YouTube first, then we'll see about the whole networking thing." and "Firstly, let's build the infrastructure, the backend, so that 1 million concurrent users can watch the vertical drama."
- **Choice:** `plan/07-drama-first.md` is the build order, `plan/08-depth-plan.md` the plan with its ledger and its comparison with YouTube (D-243). Classes, live rooms, clubs, networking and payments wait. The old ledger of 3,738 stays as the record of the full platform and is not counted while the drama app is built.
- **Reason:** the owner's order; one product that people can use before the money or the date runs out (D-230).
- **Undo:** the owner's word.

## D-237 · The first five episodes of every drama are free, always (owner, 22 Dec)
- **Status:** decided, 2026-12-22, by the owner, verbatim: "5 episodes for every drama must be free always."
- **Choice:** a database rule, not a setting: `dramas.free_episodes` is at least 5, episodes count over the whole drama and not per season, a released episode keeps its number, and no locked episode goes out before episodes 1 to 5 have. A creator may give more. Guests watch free episodes without an account.
- **Undo:** the owner's word.

## D-238 · Our own vertical stream, CloudFront first and Bunny second (amends D-186, D-225 for dramas)
- **Status:** decided, 2026-12-22, by the head. No account is opened by this decision; the owner opens accounts.
- **Evidence:** list prices read on 22 December 2026: one hour at 1,000,000 viewers is about $34,000 at Mux and $60,000 at Cloudflare Stream, about $29,000 at CloudFront's last India tier at 0.9 Mbit/s, about $12,000 at Bunny Standard. DigitalOcean's Spaces CDN does not cache signed requests. CloudFront flat-rate plans cost $0, $15 and $200 a month without overage. Tests by two users found Cloudflare's lower plans sending Jio and Airtel traffic through Europe or Singapore.
- **Choice:** the worker converts with ffmpeg (H.264, 270 to 1080, 6 s segments), writes sealed packages to an S3-type store, and one small adapter signs for CloudFront or Bunny. The store beside CloudFront is S3 Mumbai unless a private Spaces bucket is proven to work as its origin. LiveKit for live rooms stays as decided, later.
- **Reason:** the bill at the owner's scale is the bill of delivered bytes; the adapter keeps the supplier a setting.
- **Undo:** a measured first-frame test on Jio, Airtel and Vi SIMs, or a written quote.

## D-239 · A light gate for feature code (amends D-145, D-213, D-226, D-233)
- **Status:** decided, 2026-12-22, by the head, on the owner's order to build lean.
- **Evidence:** one joined branch carried 14,772 lines of evidence, specs and plans for 1,196 lines of code; one edit to `db/testdb.mjs` made 16 mutation lists stale; 9 of 10 branches collided in one shared list and one shared card.
- **Choice:** kept: tests first with one red log per stage, row security on every table with a second-account test, database lint, the secret scan at every commit and in the gate, no skipped tests, one independent review by risk with one fix round and a closure check. Dropped for drama code: spec folders, cards, name inventories, crucial-path lines, per-list mutation runs on every merge. The lists that guard row security, sessions and receipts run once before a release.
- **Undo:** a fault that reaches `tribe` and that the dropped paper would have caught.

## D-240 · Nudity check on our own machine, a person for the unsure
- **Status:** decided, 2026-12-22, by the head, on the owner's words "With an AI to judge if its nudity".
- **Evidence:** Marqo's image model (Apache-2.0, 22 MB) takes about 100 ms a frame on one CPU thread. NudeNet's licence (AGPL) does not fit. No open model has a published result on Indian drama frames.
- **Choice:** the worker judges two frames a second plus scene changes before anything is public. Any frame at 0.9, or two in a row at 0.7, holds the episode as a likely refusal; any frame at 0.2 goes to a person; a dead or missing judge holds it. A verdict binds to the exact file. At least 2,000 labelled Indian drama frames are measured before launch (VD-222).
- **Undo:** the measured miss rate.

## D-241 · Short signed access token beside the 30 day session (amends D-196)
- **Status:** decided, 2026-12-22, by the head.
- **Evidence:** every signed-in request cost one database lookup before any limit; it reached about 6,000 to 10,800 a second on the shared 4-core machine. D-194 needs far more.
- **Choice:** the opaque session stays as the refresh credential; a 10 minute HMAC token is checked in memory for reads. Commands that matter still check the session row. An ended phone is refused everywhere within 5 seconds, from a small list of ended sessions each process reads. Sessions live 180 days from the last use. Public paths never look at identity.
- **Undo:** a measured session lookup that carries the full load.
- **Amended 22 December 2026 (sign-in lane and its join):** a session on a shared phone lives 12 hours and is not moved by use. The signing key is `ACCESS_TOKEN_KEYS`, one or two keys "new,old", so a key is changed in three rollouts without signing anyone out. The commands that read the session row are: end a session, change PIN or number, upload addresses, finish and cancel; publish, release, delete and payout join them with their lanes. A PIN set with a code holds the number, the seller details and the deletion of the account for 24 hours (ruling 21).

## D-242 · ChatGPT's 11 branches: what is taken (closes D-234 for code not yet rebuilt; amends D-235)
- **Status:** decided, 2026-12-22, by the head after four independent reviews of the 11 branches.
- **Choice:** taken: P002 (health, contract, limits, configuration, upload chain after two proven fixes), P003 and P004 (session epochs, row policies, receipts, signed inbox), P006 (Android shell, Galaxy Glass, Night Calm as the one direction for the drama app), P007-A02's design, the lint rules of LINT 1b. Parked in the tree without a caller: image publication and removal, payment inbox. Not taken: the second set of move checkers (P001-A.S4; a finished version exists), the whole-tree commit hook (a staged one replaces it).
- D-234 ordered working code to be rebuilt because its tests came late. That stops: such code is tested and reviewed where it stands, since finished work must not go to waste. D-235 keeps its split of logins, and `app_worker` keeps a login, because the video worker needs one.
- **Undo:** a fault found in taken code is fixed where it stands.

## D-243 · The depth plan: 125 planning pockets, 2,525 build pockets, 90 on every parameter (owner, 22 Dec; amends D-236)
- **Status:** decided, 2026-12-22, by the owner; the 53 rulings by the head.
- **Choice:** `plan/08-depth-plan.md`. 180 parameters with 100 points each, 1,193 checks, 2,525 pockets. A score is only what `plan/tools/depth.py score` adds up from proven pockets. `plan/depth/rulings.md` binds every pocket and amends D-238 (five qualities), D-240 (two frames a second), D-241 (sessions, ended phones) and the scrypt choice of P001-A.Q (Argon2id from Node's own crypto).
- **Reason:** the owner's mark is 90 of 100 on all 180; a mark needs a measure that nobody can type in.
- **Undo:** the owner's word.

## D-244 · Lint reads the services as what they are, and lets a test read untyped rows (amends D-200)
- **Status:** decided, 2026-12-22, by the head.
- **Evidence:** the services and packages compile to CommonJS (`tsconfig.base.json`), so `verbatimModuleSyntax` refused every import in them: 439 errors on three joined lanes, all of this one kind or caused by a missing build. In tests, five `no-unsafe-*` rules made nine of ten remaining findings, on database rows that `pg` types as `any`.
- **Choice:** `make lint` checks `apps/` and `packages/` with that one option off and everything else with it on. The five `no-unsafe-*` rules are off in the test files of `apps/`, `db/` and `packages/` only; every other rule holds there, and all of them hold in product code. Build before lint, because the packages are read from `dist`.
- **Reason:** a wrong field in a test fails the test; a cast on every row would say nothing more.
- **Undo:** a fault in a test that one of the five rules would have shown.

## D-245 · Six files of the joined base pass the gate once, each as one exact version (owner, 22 Dec; beside D-145 and D-242)
- **Status:** decided, 2026-12-22. The owner was asked whether these six files may get a written one-time exception so that the base can go to `tribe` when every other check is green, and gave the decision to the head.
- **Evidence:** `apps/api/src/drama/{feed,safety,social,studio}/index.ts` (four empty lane folders), `apps/api/src/drama/playback/play.ts` and `packages/policy/src/index.ts` changed before a red log existed. No log was made afterwards: a red run staged by putting files back proves nothing.
- **Choice:** `gate.config.json` names the six under `no_red_log`, each with its blob and this decision. The gate lets exactly that version through, lists it in its answer under `no_red_log`, and takes it as the file's base: the next change needs a red log like any other. A name without a blob or a decision fails the gate, and a test holds the list to these six.
- **Reason:** finished work must not go to waste (D-242), and work that lies only on one machine can be lost.
- **Evidence of the gate's own change:** `evidence/VD-gate-6/` (5 of 5 new tests red before it). It lies outside the ledger because its record also names `gate.config.json`, which is not a production file and had changed before.
- **Undo:** remove the entry once the file has its first red log. A seventh name needs a decision of its own.

## D-246 · Ten builders side by side, one join, checks by risk, pockets counted by a program (owner, 22 Dec; amends D-236, D-243)
- **Status:** decided, 2026-12-22, by the owner; the form of the checks by the head.
- **Owner's words:** "Coding bas [one named model] at max effort kregi with ultra code", "jaanch utna kro jitna jaruri ho bina matlab baar baar sab pocket mat kro", "Kam se kam 10 agent lagao alag alag phase ya feature pr baad me compile kr lena".
- **Choice:**
  1. At least ten builders work at once, each on its own feature, branch, worktree and database cluster. All code is written by the model the owner named, at its highest effort. A lane is a chain of short units; each unit gets a fresh builder.
  2. A lane runs its own test files, the build, the database lint and the commit hook. The whole suites, the whole lint, the rehearsal and the gate run once, on the joined tree.
  3. One independent reader looks once at a unit only where people can be hurt: sign-in, who may watch what, child safety, erasing data, rights, money, migrations of shared tables. Its blockers and majors are mended once. No other unit gets a second look, and no pocket is audited one by one.
  4. Each lane writes `plan/depth/proofs/<lane>.csv`: the pocket, the file, the exact name of the test, and in `open` every clause that nothing shows yet with what it needs. `python3 plan/tools/depth.py count <outputs of the joined run>` marks a pocket done when every named test passed there and nothing is open.
- **Reason:** in the first 40 hours the shared test line and repeated looks took more time than the code. The audit of the first 88 pockets let two stand; most of the others lacked one assertion. So the plan line is now the specification of the test, and a program compares names and results.
- **What one machine cannot show stays open:** page reads within 10 percent beside PIN work (VD-121.10) need the second service of ruling 56 on a machine of its own. The test here shows that a page never waits for a hash.
- **Undo:** the owner's word, or a join in which more than one in twenty counted pockets turns out false; then the reader returns for that lane.

## D-247 · Forty machines at once, three builders on each (owner, 22 Dec; amends D-246)
- **Status:** decided, 2026-12-22, by the owner; the split and the order by the head.
- **Owner's words:** "Sab lane ko 20 agent each do bhai 120 agent chalao", "120 agent use kro sab ke sab [one named model] max pr. ultracode mode me multiple phases ke pockets / features jo baad me compile ho ske", "ek sath 40 machine chalao sab pr 3 builder. 40 phase pr ek sath kaam kro sab builder ko 3 phase each do".
- **Choice:**
  1. `plan/factory/units.csv` gives every open pocket exactly one seat (`units.py check`): 84 seats for server and Studio on the machines M1 to M28, 36 for the phone on P1 to P12, 15 to 30 open pockets each. H are the seats that were taken before, Z the
     proofs that need real phones or the whole system.
  2. A machine is a cloud session on a branch of its own. `scripts/new-machine.sh` makes it ready, `plan/factory/open.sh` opens its seats, `plan/factory/lane.txt` runs its three builders, `plan/factory/deliver.sh` joins a seat into the machine's branch after build,
     contract, database lint, its own tests and the secret scan. The contract of a builder is `plan/factory/builder.md`, the order of a machine `plan/factory/machine.md`.
  3. Three on a machine, not twenty: a machine has four processors, and a build or a test run takes one or two of them. Twenty would wait for each other.
  4. All server machines start from one joined tree. It is pushed as a work branch as soon as it builds, applies its migrations and passes the secret scan; its whole run goes on beside them, and what that run mends reaches the machines through `tribe`. The
     phone's machines start when the ground of the app stands (`plan/depth/android.md`, section 14).
  5. The join is a tree: seat, machine, joiner, `tribe`. The whole suites run once on the end of it, and there the program counts the pockets (D-246).
  6. No more than thirty machines run at once here. So the machines P2 to P12 did not start, and their 33 seats are guests on the running ones, as a fourth builder (four machines have a fifth), each next to the server part of the same feature. `machine.md` holds
     the list. All 120 builders work at once.
  7. The lint hands its lists of files to its recipes through files in `.lint/`: on the joined tree they were longer than one argument of a program may be (128 KiB), so `make lint` could not start at all. Rules and scope of the lint stay as they were.
  8. GitHub's own machines, which cost nothing for a public repository, run every whole suite of the base in parts side by side after each push (`.github/workflows/check.yml`), the phone's tests too. The program counts the pockets from that output. So the factory's machines
     run only what they touch, and the one whole run no longer waits for a quiet machine.
- **Reason:** the owner wants speed, and the work splits well: the first ten lanes met in few files. What could collide has one owner: migration numbers by row of the table, generated files by delivery, lists with one line for each entry.
- **Cost:** about 60 dollars a seat by the first lanes, so about 7,500 for all; ordinary work still stops at 15,300 of the owner's 17,000.
- **Undo:** the owner's word; or machines whose deliveries are red more than twice in a row, then fewer builders on more time.

