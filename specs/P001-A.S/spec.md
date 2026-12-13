# P001-A.S · Android release path: R8 and an App Bundle

Phase P001-A (Build), pocket S, a doc pocket (D-167) and a throwaway prototype (D-195, register :722; set C,
TRY_02_Engineering_V3, p. 23): its one tool is committed alone under `evidence/P001-A.S/`, then its output, then the tool is
deleted in the closing commit (D-170, register :250). No production code, no tests. L3 under D-226 (register :1302-1304): one
agent, one Opus review. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:73`, re-aimed. Changes a screen: no.
Version 1, 13 Dec 2026.

## Restatement

The guide's S reads how Emergent's Play Store flow reads `/app/mobile` (P001.md:73). D-195 re-aims it (register :713: "S: one
app module and one baseline-profile module (D-180)"); its proof is "the spike builds a release AAB with R8 really running,
debug-signed" (`reports/P001-A.md:28`, depends on I and C). D-221 moves peak build memory here: "P001-A.S (the first Gradle
release build; S's spec must carry it)" (register :1176).

I built an R8 release APK from its four-module spike, but no App Bundle, no proof that R8 removed code, and no memory figure. S
builds one throwaway `:app` module, D-180's app module (register :424, :433-434); D-180's `:baselineprofile` module is not
needed to prove R8 or the bundle, so S leaves it out. S changes no code (D15, D16); the real app is P006-A.1B's (D-180 :425).

**A person can:** see a release App Bundle built here with R8 shrinking code, debug-signed (P006-A.1B's builder); quote that
build's peak memory and cold and warm times against C's budget (the head; the first pocket that writes a CI workflow, D-221
:1176); re-run every number from the tool's commit (a reviewer).

## What exists (read at the tribe base 4ed1a81, 13 Dec 2026; `~` is the home folder of root, the session's user)

- [measured] I's spike tree, `evidence/P001-A.I/spike-project/` (18 files as committed in 4be918d,
  `evidence/P001-A.I/build-times.txt:2-3`; W deletes it, D-195 :722), is Kotlin Multiplatform with four modules. Its
  `androidApp` sets `isMinifyEnabled = true`, `isShrinkResources = true`, `proguard-android-optimize.txt` and the debug signing
  config (`androidApp/build.gradle.kts:18-23`), application id `dev.tribe.spike` (:11). Pins (`gradle/libs.versions.toml:2-6`):
  AGP 9.5.3, Kotlin 2.5.0, Compose BOM 2026.12.00, Media3 1.11.1; Gradle 9.9.3 by the wrapper
  (`gradle/wrapper/gradle-wrapper.properties:4`); daemon `-Xmx4g` (`gradle.properties:1`); dependency verification (D-158).
- [measured] I built `:androidApp:assembleRelease`, an APK, cold in 152.3 s and warm in 54.8 s with JDK 21
  (`build-times.txt:24-25`); never `bundleRelease`. Its version 1 wrote `~/.android/debug.keystore` until `ANDROID_USER_HOME`
  and `user.home` were set, since Java takes `user.home` from the password database (:62-68); its builds wrote Kotlin daemon
  logs into `/tmp` until `java.io.tmpdir` was set (:83-88).
- [measured] The SDK: I's script installs into `$ANDROID_HOME`, or `$HOME/android-sdk` (`specs/P001-A.I/spec.md:20`).
  `~/android-sdk` holds cmdline-tools 24.0, platform-tools, platforms `android-37.2` and `android-37.0`, and build-tools
  `36.0.0` and `37.0.0` (listing); C read it as 759592614 bytes (`evidence/P001-A.C/resources.txt:27`). The build needs
  `platforms;android-37.2` and `build-tools;36.0.0`, AGP 9.5.3's default (`build-times.txt:79-80`); both are there, and I's
  builds installed nothing (:43-46), so nothing is missing [inferred]. `build-tools/36.0.0/dexdump` is there.
- [measured] `~/.gradle` holds Gradle 9.9.3 and, in its module cache, AGP 9.5.3 and bundletool 1.18.3, a dependency of AGP
  (listing only). S never uses that home (R4); a cold build into a new home downloads them again [inferred]. `/usr/bin/java`
  is OpenJDK 21 with `jarsigner` and `keytool`; `unzip` and `python3` are on the PATH.
- [measured] `/sys/fs/cgroup/memory/memory.limit_in_bytes` reads 9223372036854771712 (no limit in this cgroup); MemTotal
  16473224 kB; `df` Avail of the scratch folder's file system 40132521984 bytes. C read a limit of 14338387968 bytes and a
  headroom of 9303008 KiB in its container (D-221, register :1171); the limit is read where it matters (:1175).

## Requirements

- **R1. The build** (`evidence/P001-A.S/spike.txt`, section R1): the tool writes one throwaway Gradle project with one module,
  `:app`, in its run folder. `app/build.gradle.kts` takes I's release block as it is (`isMinifyEnabled = true`,
  `isShrinkResources = true`, `proguard-android-optimize.txt`, `signingConfig = signingConfigs.getByName("debug")`); application
  id and namespace `dev.tribe.spike`, a placeholder, not the final id (OA-04, OWNER-ACTIONS.md:49; CLAUDE.md:104). Sources: one
  `MainActivity` that shows a Compose text and builds and releases a Media3 `ExoPlayer`, and one class
  `dev.tribe.spike.UnusedProbe` that nothing references. Dependencies: I's `androidApp` list without `:shared`,
  `profileinstaller` and the baseline-profile plugin, plus `kotlinx-coroutines-core` (D-180: `shared/` held only coroutines;
  open question 3). The wrapper, `libs.versions.toml` and `verification-metadata.xml` are I's, copied unchanged from the run's
  worktree (open question 2); so that I's metadata covers every artifact, the root build file declares I's Kotlin
  Multiplatform plugin `apply false` (the classpath's Kotlin Gradle plugin is then I's 2.5.0; AGP alone asks 2.2.10) and `app`
  constrains Compose's transitive `profileinstaller` to I's 1.4.1 (1.4.0 otherwise), not a dependency (measured by T002's dry
  run: without them the cold build fails verification). Command: `./gradlew --console=plain --no-build-cache :app:bundleRelease`. Success: exit 0,
  `app/build/outputs/bundle/release/app-release.aab` exists, and `keytool -printcert -jarfile` on it gives the owner
  `CN=Android Debug` (only that line is printed).
- **R2. R8 ran** (section R2), in every build: (a) Gradle's plain output has `> Task :app:minifyReleaseWithR8` with no outcome
  after it (not `UP-TO-DATE`, `FROM-CACHE`, `SKIPPED` or `NO-SOURCE`), so the task executed; (b)
  `app/build/outputs/mapping/release/mapping.txt` exists and is not empty (bytes and lines printed); (c) `UnusedProbe` was
  compiled (a `UnusedProbe.class` under `app/build/`, outside `outputs/`) and R8 removed it: no class line of `mapping.txt`
  starts with `dev.tribe.spike.UnusedProbe ->`, and no dex of the bundle names it. The dex check needs no download: `unzip`
  takes each `base/dex/classes*.dex` out of the bundle (none fails the check) and the SDK's `dexdump` lists their class
  descriptors: `Ldev/tribe/spike/UnusedProbe;` absent, `Ldev/tribe/spike/MainActivity;` (kept by the manifest) present, which
  shows the check sees a class that is there. Any of (a) to (c) failing stops the tool.
- **R3. Peak memory and times** (section R3; D-221): one cold build, then three warm builds ("few runs", the head's ruling:
  build facts, not a metric of `docs/CLAUDE-DETAIL.md:160`). Cold as I defined it (`build-times.txt:13-18`): a new Gradle home
  (distribution and dependencies downloaded and verified), a new copy of the project, new Gradle and Kotlin daemons. Warm:
  `./gradlew --console=plain clean`, then the same command. Each build: wall clock (the tool's monotonic clock), Gradle's
  "BUILD SUCCESSFUL in" line, executed and up-to-date task counts. Memory: every 200 ms the tool sums `VmRSS`, read by name
  from `/proc/<pid>/status` (KiB), over every process whose command line holds the run folder (client, Gradle daemon, Kotlin
  daemon, workers); the peak of that sum is the build's peak, and the sum of each process's last `VmHWM` is its upper bound.
  Before and after each build, the cgroup's `memory.usage_in_bytes`, `memory.max_usage_in_bytes` and `memory.limit_in_bytes`
  and `MemAvailable` are read, never reset; they include the page cache and other jobs, so they are context only. Success:
  the four times and peaks, labelled measured, the cold one apart; the largest peak as a share of C's headroom, 9303008 KiB
  (D-221 :1171), and of the limit the run reads (MemTotal if none); `du -sb` of the new Gradle home against Avail at the start.
- **R4. Where everything is written:** never `~/android-sdk`, `~/.android` or `~/.gradle` (a standing rule here). One new run
  folder in the scratch folder holds the project, `GRADLE_USER_HOME`, `ANDROID_USER_HOME` (where AGP makes the debug keystore),
  and the `-Duser.home` and `-Djava.io.tmpdir` of the Gradle daemon (`org.gradle.jvmargs`), the Kotlin daemon
  (`kotlin.daemon.jvmargs`) and the client (`GRADLE_OPTS`). The SDK is a `cp -a` copy of `~/android-sdk` in the run folder
  (about 760 MB of Avail), `ANDROID_HOME` set to it, with `android.builder.sdkDownload=false` so a missing package fails the
  build instead of downloading (open question 1; measured by T002's dry run: with the copy's `build-tools` hidden the build stops at "Failed to find Build
  Tools revision 36.0.0" and installs nothing). Were a package
  missing (none is), `scripts/p001/android-sdk.sh` with `ANDROID_HOME` set to the copy, or the copy's `sdkmanager
  --sdk_root=<copy>`, installs it there with `HOME` and `ANDROID_USER_HOME` in the run folder, on the head's word (a download).
  Success: a `find -newer` listing of the three folders against a marker made before the first build is empty after the last
  build, or the tool fails; the same listing of `~/.kotlin`, `~/.m2`, `~/.java` and `~/.local/share/kotlin`, and the names in
  `/tmp` outside the scratch folder holding `kotlin`, `gradle`, `hsperf` or `android`, are printed, masked; the copy's `find
  -printf` listing is the same before and after the builds (I's R5 check).
- **R5. The prototype's life and hygiene** (D-195 :722, D-170; as P001-A.F's R6 and R7): the tool `evidence/P001-A.S/spike.mjs`
  lands alone in the tool commit and refuses to run unless its argument is a worktree of a commit whose whole tree is clean
  (`git status --porcelain` empty) and holds the tool. The output's first line names that commit and `git show
  <commit>:evidence/P001-A.S/spike.mjs`; a fix is a new tool commit and a full re-run, never an edit of the output. The closing
  commit deletes only the tool; then `git ls-files evidence/P001-A.S` lists only `spike.txt` and `review.md`. Every command is
  a `$ ` line followed by its output. Masks: the scratch folder `<scratch>`, the SDK copy `<sdk>`, root's home `~`, the
  loopback address `<loopback>`, each UUID `<uuid>`. Gradle's logs stay in the run folder: every JVM echoes the session's JVM
  option variables on stderr, which can hold a proxy's address (I's R4), so the tool prints only the lines R1 to R3 name (the
  task lines of `minifyReleaseWithR8` and `bundleRelease`, `BUILD`, `actionable tasks`, any line with `Installing` or
  `License`). On a failure it prints the exit code and the log's masked path, stops every process it started by pid, and exits
  non-zero. The plan's hygiene block prints clean on the staged files.
- **R6. Records at the fold:** S's section in `reports/P001-A.md` of at most 5 lines and its report line of at most 160
  characters (D-177), naming the evidence files, the peak against C's budget and the simplify pass's numbers, ending "Next: "
  and the next pocket; one line for `HANDOFF.md`. A register entry only if the peak exceeds C's headroom or the release path
  needs a setting P006-A.1B must carry (a keep rule, a memory setting); otherwise none, and a reason line for P001-A.X (row X).

## Out of scope (what S must not do)

- Code outside the run folder; any change to I's spike tree, `scripts/p001/android-sdk.sh` or its tests; new production code in
  `scripts/`; CI. The baseline-profile module and benchmarks (P006-A.1B); running the app (no emulator, D-157).
- Signing for the Play Store: no upload key, no keystore of our own, no Play App Signing, no account; the final package name
  (owner-only: CLAUDE.md:104; OA-04).
- bundletool's commands (`build-apks`, sizes from the bundle): I's tree has none, and the jar in AGP's classpath needs its own
  classpath built [inferred]; any other copy is a download. Newer pins, the configuration cache, NDK stripping
  (`build-times.txt:75-78`; P006).

## Tests

None: a doc pocket (CLAUDE.md section 4; D-167). The tool is checked by the review (re-run, guard by guard), not by tests.

## How success is measured

A reviewer brings the tool back with the `git show` on the output's first line, re-runs it in a new worktree of that commit and
gets the same pass or fail of every guard, with times and peaks inside the stated spread or explained by load; `git diff
--name-only tribe...` lists only `specs/P001-A.S/` and `evidence/P001-A.S/` before the fold.

## Measured

Filled by T004 from `evidence/P001-A.S/spike.txt`.

## Open questions (each default applies unless the head rules otherwise)

1. The SDK. (A) a `cp -a` copy of `~/android-sdk` in the run folder; (B) `~/android-sdk` itself, read only, with R4's listing as
   the guard; (C) a new install by `scripts/p001/android-sdk.sh` into the run folder (about 800 MB downloaded). Default: A: it
   cannot write the shared SDK whatever AGP does, and downloads nothing.
2. Versions. (A) I's pins and verification metadata as they are; (B) today's AGP, Kotlin, Gradle, Compose and Media3, read
   once, with new metadata; (C) I's pins with new metadata written by the cold build. Default: A: S proves the release path,
   not the versions (P006-A.1B reads today's); if the cold build fails verification, the head rules on C.
3. Dependencies. (A) I's Compose and Media3 libraries, so R8 and the peak meet the real stack; (B) an app with no libraries;
   (C) both, as two projects. Default: A.

The head's rulings (13 Dec 2026): each question takes its default (1 A, 2 A, 3 A). T002's tool is written now; its dry run and
T003's run wait for the head's word, after the mutation run that is using this machine ends (a loaded machine can turn a
mutant's timeout into a false catch there, and would spoil S's times here).

## Assumptions

`~/android-sdk` and JDK 21 stay as on 13 Dec; services.gradle.org and Google's Maven with its Maven Central mirror (D-158)
answer through the proxy, as in I's builds; no other Gradle job writes the three folders; the machine is quiet on the word.
