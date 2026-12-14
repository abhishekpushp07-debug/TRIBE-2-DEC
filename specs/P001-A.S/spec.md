# P001-A.S · Android release path: R8 and an App Bundle

Phase P001-A (Build), pocket S. A doc pocket (D-167) and a throwaway prototype (D-195, register :722; set C,
TRY_02_Engineering_V3, p. 23): its one tool is committed alone under `evidence/P001-A.S/`, then its output; the closing commit
deletes the tool (D-170, register :250). No production code, no tests. L3 under D-226 (register :1302-1304): one agent, one
Opus review. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:73`, re-aimed. Changes a screen: no. Version 2, 13
Dec 2026 (T007's fix pass).

## Restatement

The guide's S reads how Emergent's Play Store flow reads `/app/mobile` (P001.md:73). D-195 re-aims it: "S: one app module and
one baseline-profile module (D-180)" (register :713). Its proof: "the spike builds a release AAB with R8 really running,
debug-signed" (`reports/P001-A.md:28`; depends on I and C). D-221 moves peak build memory here: "P001-A.S (the first Gradle
release build; S's spec must carry it)" (register :1176).

I built an R8 release APK from its four-module spike, but no App Bundle, no proof that R8 removed code and no memory figure.
S builds one throwaway `:app` module, D-180's app module (register :424, :433-434). D-180's `:baselineprofile` module is not
needed to prove R8 or the bundle, so S leaves it out. S changes no code (D15, D16); the real app is P006-A.1B's (D-180 :425).

**A person can:** see a release App Bundle built here with R8 shrinking code, debug-signed (P006-A.1B's builder); quote that
build's peak memory and cold and warm times against C's budget (the head; the first pocket that writes a CI workflow, D-221
:1176); re-run every number from the tool's commit (a reviewer).

## What exists (read at the tribe base 4ed1a81, 13 Dec 2026; `~` is the home folder of root, the session's user)

- [measured] I's spike tree, `evidence/P001-A.I/spike-project/`: 18 files as committed in 4be918d
  (`evidence/P001-A.I/build-times.txt:2-3`); W deletes it (D-195 :722). Kotlin Multiplatform, four modules. Its `androidApp`
  sets `isMinifyEnabled = true`, `isShrinkResources = true`, `proguard-android-optimize.txt` and the debug signing config
  (`androidApp/build.gradle.kts:18-23`); application id `dev.tribe.spike` (:11). Pins (`gradle/libs.versions.toml:2-6`): AGP
  9.5.3, Kotlin 2.5.0, Compose BOM 2026.12.00, Media3 1.11.1. Gradle 9.9.3 by the wrapper
  (`gradle/wrapper/gradle-wrapper.properties:4`); daemon `-Xmx4g` (`gradle.properties:1`); dependency verification (D-158).
- [measured] I built `:androidApp:assembleRelease`, an APK, with JDK 21: cold 152.3 s, warm 54.8 s (`build-times.txt:24-25`).
  It never ran `bundleRelease`. Its version 1 wrote `~/.android/debug.keystore` until `ANDROID_USER_HOME` and `user.home` were
  set, since Java takes `user.home` from the password database (:62-68). Its builds wrote Kotlin daemon logs into `/tmp` until
  `java.io.tmpdir` was set (:83-88).
- [measured] The SDK: I's script installs into `$ANDROID_HOME`, or `$HOME/android-sdk` (`specs/P001-A.I/spec.md:20`).
  `~/android-sdk` holds cmdline-tools 24.0, platform-tools, platforms `android-37.2` and `android-37.0`, and build-tools
  `36.0.0` (with `dexdump`) and `37.0.0` (listing). C read it as 759592614 bytes (`evidence/P001-A.C/resources.txt:27`). The
  build needs `platforms;android-37.2` and `build-tools;36.0.0`, AGP 9.5.3's default (`build-times.txt:79-80`). Both are there
  and I's builds installed nothing (:43-46), so nothing is missing [inferred].
- [measured] `~/.gradle` holds Gradle 9.9.3 and, in its module cache, AGP 9.5.3 and bundletool 1.18.3, a dependency of AGP
  (listing only). S never uses that home (R4); a cold build into a new home downloads them again [inferred]. `/usr/bin/java`
  is OpenJDK 21 with `jarsigner` and `keytool`; `unzip` and `python3` are on the PATH.
- [measured] `/sys/fs/cgroup/memory/memory.limit_in_bytes`, the memory cgroup's mount root, reads
  9223372036854771712, no limit. But the builds run in a child cgroup found through `/proc/self/cgroup`, whose limit reads
  14002240 KiB (T007's run, spike.txt:16), 14338293760 bytes [inferred: computed]; T001 read only the root (review.md, S-C1). MemTotal 16473224 kB. `df` Avail of
  the scratch folder's file system: 40132521984 bytes. C read a limit of 14338387968 bytes and a headroom of 9303008 KiB in its
  container (D-221, register :1171); the limit is read where it matters (:1175).

## Requirements

- **R1. The build** (`evidence/P001-A.S/spike.txt`, section R1): the tool writes one throwaway Gradle project in its run
  folder, with one module, `:app`. `app/build.gradle.kts` takes I's release block as it is (`isMinifyEnabled = true`,
  `isShrinkResources = true`, `proguard-android-optimize.txt`, `signingConfig = signingConfigs.getByName("debug")`).
  Application id and namespace: `dev.tribe.spike`, a placeholder, not the final id (OA-04, OWNER-ACTIONS.md:49;
  CLAUDE.md:104). Sources: one `MainActivity` that shows a Compose text and builds and releases a Media3 `ExoPlayer`; one class
  `dev.tribe.spike.UnusedProbe` that nothing references. Dependencies: I's `androidApp` list without `:shared`,
  `profileinstaller` and the baseline-profile plugin, plus `kotlinx-coroutines-core` (D-180: `shared/` held only coroutines;
  open question 3). The wrapper, `libs.versions.toml` and `verification-metadata.xml` are I's, copied unchanged from the run's
  worktree (open question 2). So that I's metadata covers every artifact, the root build file declares I's Kotlin
  Multiplatform plugin `apply false`, which puts I's Kotlin Gradle plugin 2.5.0 on the classpath (AGP alone asks 2.2.10), and
  `app` constrains Compose's transitive `profileinstaller` to I's 1.4.1 (1.4.0 otherwise), a constraint, not a dependency.
  T002's dry run measured the need: without them the cold build fails verification. Command: `./gradlew --console=plain
  --no-build-cache :app:bundleRelease`. Success: exit 0; `app/build/outputs/bundle/release/app-release.aab` exists;
  `keytool -printcert -jarfile` on it gives the owner `CN=Android Debug` (only that line is printed).
- **R2. R8 ran** (section R2), in every build. (a) Gradle's plain output has `> Task :app:minifyReleaseWithR8` with no outcome
  after it (not `UP-TO-DATE`, `FROM-CACHE`, `SKIPPED` or `NO-SOURCE`), so the task executed. (b)
  `app/build/outputs/mapping/release/mapping.txt` exists and is not empty (bytes and lines printed). (c) `UnusedProbe` was
  compiled (a `UnusedProbe.class` under `app/build/`, outside `outputs/`) and R8 removed it as unused code: no line of
  `mapping.txt` names `dev.tribe.spike.UnusedProbe`, R8's `usage.txt` (its list of removed code) lists that class alone on a
  line (the whole class removed), and no dex of the bundle names it. The dex check needs no download: `unzip`
  takes each `base/dex/classes*.dex` out of the bundle (none fails the check), and the SDK's `dexdump` lists their class
  descriptors. `Ldev/tribe/spike/UnusedProbe;` must be absent and `Ldev/tribe/spike/MainActivity;` (kept by the manifest)
  present, which shows the check sees a class that is there. Any of (a) to (c) failing stops the tool.
- **R3. Peak memory and times** (section R3; D-221): one cold build, then three warm builds ("few runs", the head's ruling:
  build facts, not a metric of `docs/CLAUDE-DETAIL.md:160`). Cold as I defined it (`build-times.txt:13-18`): a new Gradle home
  (distribution and dependencies downloaded and verified), a new copy of the project, new Gradle and Kotlin daemons. Warm:
  `./gradlew --console=plain clean`, then the same command. Each build gives its wall clock (the tool's monotonic clock),
  Gradle's "BUILD SUCCESSFUL in" line, and its executed and up-to-date task counts. Memory: every 200 ms the tool sums `VmRSS`
  (KiB, read by name from `/proc/<pid>/status`) over every process whose command line holds the run folder: client, Gradle
  daemon, Kotlin daemon, workers. The peak of that sum is the build's peak; the sum of each process's last `VmHWM` is its
  upper bound. Before and after each build the tool reads, in the builds' own memory cgroup (found through
  `/proc/self/cgroup` as C's plan.md:29 does, its path never printed), `memory.usage_in_bytes`, `memory.max_usage_in_bytes`,
  `memory.limit_in_bytes` and `memory.stat`'s `hierarchical_memory_limit`, printed in KiB, the mount root's limit for
  comparison, and `MemAvailable`, never reset. They include the page cache and other jobs, so they are
  context only. Success: the four times and peaks, labelled measured, the cold one apart; each peak as a share of C's headroom
  (What exists) and of the builds' own cgroup limit (MemTotal if it sets none); `du -sb` of the new Gradle home against Avail at
  the start.
- **R4. Where everything is written:** never `~/android-sdk`, `~/.android` or `~/.gradle` (a standing rule here). One new run
  folder in the scratch folder holds the project, `GRADLE_USER_HOME`, `ANDROID_USER_HOME` (where AGP makes the debug keystore),
  and the `-Duser.home` and `-Djava.io.tmpdir` of the Gradle daemon (`org.gradle.jvmargs`), the Kotlin daemon
  (`kotlin.daemon.jvmargs`) and the client (`GRADLE_OPTS`). The SDK is a `cp -a` copy of `~/android-sdk` in the run folder
  (about 760 MB of Avail), with `ANDROID_HOME` set to it and `android.builder.sdkDownload=false`, so a missing package fails
  the build instead of downloading (open question 1). T002's dry run measured it: with the copy's `build-tools` hidden, the
  build stops at "Failed to find Build Tools revision 36.0.0" and installs nothing. Were a package missing (none is),
  `scripts/p001/android-sdk.sh` with `ANDROID_HOME` set to the copy, or the copy's `sdkmanager --sdk_root=<copy>`, installs
  it there with `HOME` and `ANDROID_USER_HOME` in the run folder, on the head's word (a download). Success: a `find -newer`
  listing of the three folders against a marker made before the first build is empty after the last build, or the tool fails.
  The same listing of `~/.kotlin`, `~/.m2`, `~/.java` and `~/.local/share/kotlin`, and the names in `/tmp` outside the scratch
  folder holding `kotlin`, `gradle`, `hsperf` or `android`, are printed, masked. The copy's `find -printf` listing is the same
  before and after the builds (I's R5 check).
- **R5. The prototype's life and hygiene** (D-195 :722, D-170; as P001-A.F's R6 and R7). The tool
  `evidence/P001-A.S/spike.mjs` lands alone in the tool commit. It refuses to run unless its argument is a worktree of a commit
  whose whole tree is clean (`git status --porcelain` empty) and holds the tool. The output's first line names that commit and
  `git show <commit>:evidence/P001-A.S/spike.mjs`. A fix is a new tool commit and a full re-run, never an edit of the output.
  The closing commit deletes only the tool; then `git ls-files evidence/P001-A.S` lists only `spike.txt` and `review.md`.
  Every command is a `$ ` line followed by its output; a count or a unit the tool makes itself says so on that line.
  Masks: the scratch folder `<scratch>`, the SDK copy `<sdk>`, root's home `~`, the builds' cgroup path `$MEM`, the loopback
  address `<loopback>`, each UUID `<uuid>`. Gradle's logs stay in the run folder: every JVM echoes the session's JVM option
  variables on stderr, which can hold a proxy's address (I's R4). So the tool prints only the lines R1 to R3 name: the task
  lines of `minifyReleaseWithR8` and `bundleRelease`, `BUILD`, `actionable tasks`, and any line with `Installing` or `License`.
  On a failure it prints the exit code and the log's masked path, stops every process it started by pid, and exits non-zero. The
  plan's hygiene block prints clean on the staged files.
- **R6. Records at the fold:** S's section in `reports/P001-A.md`, at most 5 lines, and its report line, at most 160
  characters (D-177), naming the evidence files, the peak against C's budget and the simplify pass's numbers, ending "Next: "
  and the next pocket; one line for `HANDOFF.md`. A register entry only if the peak exceeds C's headroom or the release path
  needs a setting P006-A.1B must carry (a keep rule, a memory setting). Otherwise none, and a reason line for P001-A.X (row X).

## Out of scope (what S must not do)

- Code outside the run folder; any change to I's spike tree, `scripts/p001/android-sdk.sh` or its tests; new production code in
  `scripts/`; CI. The baseline-profile module and benchmarks (P006-A.1B); running the app (no emulator, D-157).
- Signing for the Play Store: no upload key, no keystore of our own, no Play App Signing, no account; the final package name
  (owner-only: CLAUDE.md:104; OA-04).
- bundletool's commands (`build-apks`, sizes from the bundle): I's tree has none, and the jar in AGP's classpath needs its own
  classpath built [inferred]; any other copy is a download. Newer pins, the configuration cache, NDK stripping
  (`build-times.txt:75-78`; P006).

## Tests

None: a doc pocket (CLAUDE.md section 4; D-167). The review checks the tool (re-run, guard by guard), not tests.

## How success is measured

A reviewer brings the tool back with the `git show` on the output's first line and re-runs it in a new worktree of that
commit. Every guard passes or fails as before, with times and peaks inside the stated spread or explained by load. Before the
fold, `git diff --name-only tribe...` lists only `specs/P001-A.S/` and `evidence/P001-A.S/`.

## Measured

From `evidence/P001-A.S/spike.txt`, T007's run at d8fad35; `:N` is a line of it. The quiet run's times and peaks are T003's,
from the same file at e749796 (`e749796:N`). A bullet's first label covers its figures unless one is marked otherwise.
[measured, here, not the instance]: read in this session's container, not on the instance the app or its CI builds on.

- **The run** [measured, here, not the instance]: one run of the tool at d8fad35 (:1), in a clean worktree of that commit
  holding the tool (:2-5), from 13 Dec 2026, 14:55:49 UTC (:6); 4 CPUs (:11), MemTotal 16473224 kB (:18), Avail 39353810944
  bytes (:14), JDK 21 (:20-22). Two mutation runs shared the machine: the one-minute load was 6.01 at the start (:7) and 11.08
  to 11.81 at the end of each build part (:97, :140, :183, :226), where the quiet run's were 4.98 to 6.17 (e749796:99, :144, :189, :234). [documented] The end, 15:02:56 UTC, is from the run commit's
  message; T003's quiet run started at 13:12:08 UTC with a load of 0.34 (e749796:6-7), on the head's word that no other heavy
  job ran (T003's done line). An earlier run of the fixed tool, before its amend, stopped in R4's `/tmp` listing when another
  job's temp folder vanished mid-scan; it is not committed (review.md).
- **The limit** [measured, here, not the instance]: the builds' own memory cgroup, found through `/proc/self/cgroup` as C's
  plan.md:29 does, reads a limit of 14002240 KiB, and `hierarchical_memory_limit` the same, before and after every build
  (:16, :60, :70, :101, :113, :144, :156, :187, :199). That is 14338293760 bytes, 94208 under C's 14338387968 [inferred:
  computed]: the builds ran under a limit within 92 KiB of C's. The mount root reads 9007199254740988 KiB, no limit (:17);
  T001 and T003 read only the root, so their "no cgroup memory limit" was wrong (review.md, S-C1).
- **R1, passed** [measured, here, not the instance]: all four builds exited 0 with `BUILD SUCCESSFUL` (:66-68, :109-111,
  :152-154, :195-197). Each bundle held one dex, `base/dex/classes.dex`, 1302916 bytes (:77, :120, :163, :206), signed by
  `Owner: C=US, O=Android, CN=Android Debug` (:94, :137, :180, :223). The cold build started from an empty Gradle home (:9)
  and passed with I's metadata unchanged (:51). The proxy's `-D` options went into a file of mode 600 (:53-55), removed after
  the stop (:234).
- **R2, passed in all four builds** [measured, here, not the instance]. (a) `> Task :app:minifyReleaseWithR8` has no outcome
  after it (:64, :107, :150, :193). (b) `mapping.txt` holds 16075351 bytes in 128881 lines (:86, :129, :172, :215). (c) The
  probe was compiled: one `UnusedProbe.class`, under `intermediates/` (:92, :135, :178, :221). Then R8 removed it: no line of
  the mapping names it (:88, :131, :174, :217), R8's `usage.txt` lists it as a whole class removed (:90, :133, :176, :219),
  and `dexdump` counts `UnusedProbe` 0 and `MainActivity` 1 (:84, :127, :170, :213).
- **R2(c) stops a referenced probe** [measured, here, not the instance; output in scratch, not committed]: in a throwaway
  copy whose `MainActivity` shows `listOf<Any>(UnusedProbe(), "Tribe spike").random().toString()` (the review's change), the
  dex still counted `UnusedProbe` 0, but one mapping line named the class (its constructor, inlined) and `usage.txt` listed
  it only with removed members, so the tool stopped: "R2(b), R2(c): a mapping.txt line names UnusedProbe; usage.txt does not
  list UnusedProbe as removed" (review.md, S-E1). R8 removed that class by optimisation, not as unused code [inferred].
- **R3, the times** [measured, here, not the instance] (summary :253-258; the quiet run's e749796:260-264):

  | build | quiet run: wall clock, peak (e749796) | T007, loaded: wall clock, Gradle's line | T007: peak of summed VmRSS, summed last VmHWM | T007 peak: of C's headroom, of the limit |
  |---|---|---|---|---|
  | cold | 159.7 s, 4299804 KiB | 226.4 s, 3m 45s (:66-68) | 3819352, 3845824 KiB | 41.1%, 27.3% |
  | warm1 | 44.6 s, 4172364 KiB | 74.9 s, 1m 14s (:109-111) | 4991676, 5019132 KiB | 53.7%, 35.6% |
  | warm2 | 40.9 s, 4406192 KiB | 60.1 s, 59s (:152-154) | 5764364, 5792740 KiB | 62.0%, 41.2% |
  | warm3 | 33.3 s, 5015936 KiB | 51.4 s, 51s (:195-197) | 5823744, 5851472 KiB | 62.6%, 41.6% |

  Tasks: 50 executed cold, 47 executed and 3 up to date warm, in both runs (:67, :110, :153, :196). Under end-of-part loads of 11.08 to 11.81 (quiet: 4.98 to 6.17)
  the cold build took 66.7 s more (+41.8%), and the warm builds averaged 62.1 s against the quiet 39.6 s (+57%) [inferred:
  computed]. In these two runs each warm build was faster than the last and its peak higher, but not in the review's re-run
  (load 9.3 to 10.5): warm 59.4, 48.9 and 48.9 s, peaks 4452200, 5031396 and 4876552 KiB [measured by the review, review.md].
  I's APK took 152.3 s cold and 54.8 s warm (What exists [documented]), another project and task.
- **R3, the peaks** [measured, here, not the instance]. The largest peak, 5823744 KiB (warm3, under load), is 62.6% of C's
  headroom of 9303008 KiB and 41.6% of the builds' limit (:258, the tool's arithmetic), leaving 3479264 KiB of the headroom;
  the summed last `VmHWM`, at most 5851472 KiB, is 62.9% of it [inferred: computed]. The quiet run's largest, 5015936 KiB, is
  53.9% of the headroom (e749796:265) and 35.8% of the limit; its other peaks are 46.2%, 44.8% and 47.4% of the headroom and
  30.7%, 29.8% and 31.5% of the limit [inferred: computed against :16's limit]. Under load the warm peaks were 16.1% to 30.8%
  higher and the cold one 11.2% lower; the tool does not show why. Context only, since they include the page cache and other
  jobs: the cgroup's usage rose from 8248728 KiB before the cold build (:60) to at most 13949908 KiB (:144); its
  `max_usage_in_bytes` read 14002240 KiB, the limit, before the run (:16), so the cgroup had reached its limit earlier.
  MemAvailable fell from 15288468 kB (:62) to 9122460 kB (:189).
- **Disk** [measured, here, not the instance]: the new Gradle home is 1058113754 bytes after the cold build (:96) and
  1058183176 after warm3 (:225), 2.7% of Avail at the start; Avail fell by 2125225984 bytes over the run (:14, :262)
   [inferred: computed], well inside the plan's 8 GiB floor.
- **The SDK** [measured, here, not the instance]: `platforms;android-37.2` at revision 2 and `build-tools;36.0.0` (:28-29).
  No build printed an `Installing` or `License` line (:64-67, :107-110, :150-153, :193-196): nothing was missing. The copy's
  listing (:31, :247) and the original's (:33, :249) each stayed the same, R4's check. Their hashes differ (`4c18994`... and
  `4dc28ca`...) in 18 entries, all folders, only in `%s`: folder sizes set by the file system (e.g.
  `platforms/android-37.0/data/res/anim`, 16384 against 20480 bytes), and a fresh copy gives the same hash each time
  [measured by the review, review.md; e749796:33 and :31 agree].
- **R4, the guard passed** [measured, here, not the instance]: nothing under `~/android-sdk`, `~/.android` or `~/.gradle` is
  newer than the marker (:238-239); `~/.kotlin` and `~/.m2` are absent (:240). Two places outside the run folder were written,
  as in T003: `~/.local/share/kotlin/daemon` (:242) and `hsperfdata_root` in `/tmp` (:243-245). The review named both writers
  [measured by the review, review.md, S-C6]: the Kotlin daemon makes a `kotlin-daemon.<time>.<digest>.<n>.run` file there
  (`-Duser.home` does not move it), and every JVM writes `hsperfdata_<user>` in the system temp folder unless run with
  `-XX:-UsePerfData`. This contradicts R4's aim, that everything is written in the run folder; R4 prints both places but does
  not guard them. On a failure the tool now removes the run files it left there (S-E3; the break run left none).
- **R5, so far** [measured, here, not the instance]: the tool commit d8fad35 changes only `spike.mjs`; the run commit
  0452eb7 changes only `spike.txt`, 264 lines (`git show --stat`). The first line names the commit and its `git show` (:1).
  Every command is a `$ ` line; the three counts the tool makes itself say so on their `$` line (:83, :87, :89), and the
  cgroup line says its bytes are divided by 1024 in the tool (:15). The masks `<scratch>`, `<sdk>`, `~` and `$MEM` appear;
  `<loopback>` and `<uuid>` do not. Only Gradle's selected lines are printed (e.g. :64-67). The hygiene block's two hits on
  the run commit were diff hunk headers holding `java -version`'s banner, judged false positives (the block left out only `+` lines starting with the banner; it now also leaves out `@@` headers, plan.md:68) [documented: the
  commit's message]. The closing commit is T009's.
- **R6:** not yet; the fold's (T005, T010).
- **Not run or not measured here:** a build on a GitHub runner; bundletool, and the app on a device (out of scope); each
  process's own memory (the sampler prints sums only); which three tasks stayed up to date after `clean`; any spike shorter
  than 200 ms (bounded by the summed `VmHWM`); the tool's refusal of another worktree.
- **Against the spec:** besides R4 above, How success is measured asks a re-run to fall "inside the stated spread". Three
  runs now give one: warm times 33.3 to 44.6 s quiet and 48.9 to 74.9 s at a load of 9 to 12, warm peaks 4172364 to 5823744
  KiB, at most 62.6% of C's headroom [measured: T003, the review, T007].

## Open questions (each default applies unless the head rules otherwise)

1. The SDK. (A) a `cp -a` copy of `~/android-sdk` in the run folder; (B) `~/android-sdk` itself, read only, with R4's listing as
   the guard; (C) a new install by `scripts/p001/android-sdk.sh` into the run folder (about 800 MB downloaded). Default: A. It
   cannot write the shared SDK whatever AGP does, and it downloads nothing.
2. Versions. (A) I's pins and verification metadata as they are; (B) today's AGP, Kotlin, Gradle, Compose and Media3, read
   once, with new metadata; (C) I's pins with new metadata written by the cold build. Default: A. S proves the release path,
   not the versions (P006-A.1B reads today's). If the cold build fails verification, the head rules on C.
3. Dependencies. (A) I's Compose and Media3 libraries, so R8 and the peak meet the real stack; (B) an app with no libraries;
   (C) both, as two projects. Default: A.

The head's rulings (13 Dec 2026): each question takes its default (1 A, 2 A, 3 A). T002's tool is written now. Its dry run
and T003's run wait for the head's word, after the mutation run now using this machine ends: a loaded machine can turn a
mutant's timeout into a false catch there, and would spoil S's times here.

## Assumptions

`~/android-sdk` and JDK 21 stay as on 13 Dec. services.gradle.org and Google's Maven with its Maven Central mirror (D-158)
answer through the proxy, as in I's builds. No other Gradle job writes the three folders. The machine is quiet on the word.
