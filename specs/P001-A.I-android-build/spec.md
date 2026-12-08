# P001-A.I · Android build path: native Kotlin builds in this container

Phase P001-A (Build), pocket I. The guide's pocket I is an Expo export spike; under CLAUDE.md D14 (native Kotlin, Jetpack Compose, Media3) it becomes a native Android build spike (conflict C-002).
Changes a screen: no

**Version 2 (8 Dec 2026).** The independent review of version 1 failed (49 findings in three lenses). Version 2 pins and checks every download (the Android CLI included), installs the build-tools the build really uses (36.0.0), keeps everything it writes inside the SDK folder, tests the install path with fixture SDKs and a stub CLI (no network), measures cold and warm build times, and turns on Gradle dependency verification (D-158).

## Restatement
Before any app phase, prove that this cloud container can build a native Android app of the shape CLAUDE.md section 3 fixes: a Kotlin Multiplatform project with a `shared` module (common Kotlin) and an `androidApp` module (Jetpack Compose UI, Media3 video), plus the `baselineprofile` and `macrobenchmark` modules. Record the exact versions, the build times and the APK sizes. The spike project is built in a scratch folder and deleted at the end of P001 (pocket W); its sources are kept in `evidence/P001-A.I/spike-project/` so it can be rebuilt until then. The proven SDK installer and the findings stay.

**A person (the next session, CI) can:** run one command to install the Android SDK on a fresh Linux machine, check with another that it is complete, and then build the app without the build downloading any SDK package.

## Requirements
Exit codes of `scripts/p001/android-sdk.sh`: 0 done; 1 something is missing (`--check`) or HOME is unset; 2 usage; 3 checksum mismatch; 4 download failed; 5 the CLI did not install a package; 6 a folder this script did not install is in the way.

- **R1. Install.** `bash scripts/p001/android-sdk.sh` installs into `$ANDROID_HOME`, or `$HOME/android-sdk` when ANDROID_HOME is unset; with neither set it stops and says so. It installs: (a) the command-line tools 24.0 (`commandlinetools-linux-17093898_latest.zip`, SHA-1 `004febf4fc1c08a429c3a8bb9811ce5b48c69652` from Google's manifest); (b) the Android CLI 1.1.17123800 from its versioned URL (SHA-256 `1350e4f182015b833f5e9e80ca7cde8d14f9f6078d110d44fbef87b21556c93f`, Google's published `.sha256`), which the command-line tools' `bin/android` would otherwise download unpinned from a `latest` URL, with no checksum (`evidence/P001-A.I/cli-behaviour.txt`, part 4); (c) through the CLI: `platform-tools` (not pinned: the CLI accepts `platform-tools@<version>` but installs only what Google's stable channel lists, one version, 37.0.3 on 8 Dec 2026, so a pin would stop installing once Google replaces it; `evidence/P001-A.I/platform-tools-channel.txt`), `platforms;android-37.2` and `build-tools;36.0.0` (the build-tools the Android Gradle Plugin 9.5.3 uses by default). A download whose checksum differs is refused before it is unpacked or run (exit 3); a failed download exits 4. Either way nothing is left behind in the SDK folder: no partial download, no lock file.
- **R2. Idempotent.** On a complete SDK the install prints exactly one line, `android-sdk: already installed (<sdk>)`, runs the CLI zero times, writes nothing and exits 0.
- **R3. Check.** `--check` exits 0 with `android-sdk: complete (<sdk>)` only when all five items are installed: the command-line tools 24.0 (their `source.properties`), the CLI (its SHA-256) and each package (a `package.xml` that names it). Otherwise it exits 1 with one line naming exactly the missing or wrong items, in the order `cmdline-tools;latest android-cli;1.1.17123800 platform-tools platforms;android-37.2 build-tools;36.0.0`. It writes nothing and runs nothing.
- **R4. No secret.** The script's output never holds the value of a secret-bearing environment variable (JAVA_TOOL_OPTIONS, _JAVA_OPTIONS, JDK_JAVA_OPTIONS, the proxy variables, tokens). The JVM's banners (`Picked up …` and `NOTE: Picked up …`) are dropped; the CLI's other output (its progress, its errors such as `Package … not found.`, the SDK terms link) goes to stderr, so stdout holds only the script's own lines. It needs no account.
- **R5. Spike build.** The spike project builds a debug APK and an R8 release APK, and its `baselineprofile` and `macrobenchmark` modules, with Gradle 9.9.3, the Android Gradle Plugin 9.5.3, Kotlin 2.5.0, Compose BOM 2026.12.00 and Media3 1.11.1, against an SDK that R1 installed from zero, with Gradle dependency verification on (`gradle/verification-metadata.xml`, SHA-256; D-158). The build installs no SDK package: its logs show none, the SDK's listing is the same before and after, and an `--offline` build passes.
- **R6. Findings.** Recorded, each labelled measured, documented or inferred: the versions, checked at their source by `evidence/P001-A.I/version-sources.sh`, which reads the pins from the script and the versions from the spike's `gradle/libs.versions.toml` and `gradle/wrapper/gradle-wrapper.properties` (no copies), and counts SDK packages as stable only on the manifest's stable channel; the install time from zero; wall-clock times of `:androidApp:assembleDebug` and `:androidApp:assembleRelease`, cold (a fresh GRADLE_USER_HOME, so every dependency is downloaded; a clean project; `--no-build-cache`; a new daemon) and warm (the same command again right after `clean`, with the daemon and the caches warm); the debug and release APK sizes, with the commands that measured them; every problem met.
- **R7. Metrics off, files contained.** Every CLI call carries `--no-metrics`. The CLI runs with HOME and ANDROID_USER_HOME set to `<sdk>/.android`, so its binary, its runtime and the JVM's files stay inside the SDK; the caller's HOME is not written.
- **R8. Install checked.** After the CLI runs, the install checks again: if the CLI failed or installed nothing, it exits 5 and names what is still missing (the CLI exits 0 on an unknown package, so its exit code alone proves nothing: `evidence/P001-A.I/cli-behaviour.txt`, part 2).
- **R9. Usage.** Any argument other than none or `--check` prints a usage line on stderr and exits 2, downloading and writing nothing.
- **R10. Races.** Two installs into the same SDK are serialised by a lock on the SDK folder itself (`flock`, which writes nothing): both exit 0, the CLI runs once and the layout is right.
- **R11. Foreign folders.** A `cmdline-tools/latest` that is not version 24.0 (for example an older SDK's) is never deleted or changed: the install refuses with exit 6 and names it.

## Out of scope
- Running the app (no emulator here: no `/dev/kvm`) and benchmarks (P006-B onward, on real phones).
- The real app shell, its design system and tests (P006), including the two problems the spike met that only matter there (host tests for `shared/`, the NDK for stripping native libraries).
- The final package name (owner action OA-04): the spike uses `dev.tribe.spike`.
- Pinning platform-tools: the CLI installs only the version Google's stable channel lists (`evidence/P001-A.I/platform-tools-channel.txt`).

## Tests

Test file: `scripts/test/p001-android-sdk.test.mjs`. It builds its own fixture SDK folders with a stub `cmdline-tools/latest/bin/android` (it records its calls, prints the JVM's banners with the real values of their variables and a fake token, and installs a package by writing its `package.xml`, or in its `none` mode prints `Package … not found.` on stdout and exits 0, as the real CLI does), sets a canary value for every secret-bearing variable (the proxies point at `.invalid` hosts, so no test can reach the network), and runs a copy of the script whose download URLs and checksums point at fixture files. Requirements R5 and R6 are proven by the build logs and files in `evidence/P001-A.I/`, not by unit tests.

- `R1 a download whose SHA-1 does not match is refused before anything is unpacked`
- `R1 a CLI whose SHA-256 does not match is refused and never run`
- `R1 a failed download exits 4 and says so`
- `R1 from zero, the tools and the pinned CLI are checked, unpacked and installed into the SDK`
- `R1 with ANDROID_HOME unset the SDK is $HOME/android-sdk`
- `R1 with neither HOME nor ANDROID_HOME set it stops and says so`
- `R2 on a complete SDK a second run prints one line, runs the CLI zero times and writes nothing`
- `R3 --check passes on a complete SDK and writes nothing`
- `R3 --check on an empty SDK names exactly the five items and creates nothing`
- `R3 --check names each missing or wrong item on its own`
- `R3 the checksums and URLs pinned in the script are Google's published values`
- `R4 the install path's output holds no secret value and no Picked up line`
- `R7 every CLI call carries --no-metrics`
- `R7 the CLI runs with HOME and ANDROID_USER_HOME inside the SDK and the caller's HOME is not written`
- `R8 a CLI that installs nothing makes the install exit 5, name what is missing and pass on the CLI's message`
- `R8 a CLI that fails makes the install exit 5 and say so`
- `R9 any argument other than none or --check prints usage and exits 2, writing nothing`
- `R10 two installs racing into one SDK both exit 0, the CLI runs once and the layout is right`
- `R11 a cmdline-tools/latest that is not 24.0 is refused with exit 6 and left as it was`

## Integration test (opt-in)
File `scripts/test/p001-android-sdk.integration.mjs` holds one test, "I1 from zero on Google's servers: installed and checked, a no-op second run, nothing outside the SDK, no metrics". It downloads the real archive, CLI and packages into a temporary HOME and ANDROID_HOME, and registers no test unless `ANDROID_SDK_INTEGRATION=1`:
`ANDROID_SDK_INTEGRATION=1 node --test --test-reporter=spec scripts/test/p001-android-sdk.integration.mjs`. It is not part of `tests.txt` or the harness layer, because it needs the network and about 800 MB.

## Success
- The unit tests are red against version 1 (`evidence/redlogs/P001-A.I.r2.log`) and green against version 2, with no network and no SDK on the machine (`evidence/P001-A.I/unit-green-isolated.log`: a new network namespace, HOME and ANDROID_HOME unset, `/root` hidden behind an empty tmpfs; 19 of 19).
- The integration test is red against version 1 (`evidence/redlogs/P001-A.I.r2-int.log`) and green against version 2 (`evidence/P001-A.I/integration-green.log`).
- Both APKs exist; the install and build logs, the build times, the APK sizes and the commands that produced them are in `evidence/P001-A.I/`.

## Assumptions
- Google Maven, the Android SDK repository and `dl.google.com/android/cli` are reachable (measured in P001-A.A and here); Maven Central is reached through Google's mirror (D-158).
- Accepting the Android SDK terms on a build machine is a normal build step, the same as on every CI runner; the CLI shows the link on first use, and it is recorded in the decision register (D-161).
- The Android CLI does not update itself: given an older version, it only prints that a new version is available (measured on 8 Dec with 1.0.15498356: `evidence/P001-A.I/cli-behaviour.txt`, part 1). So a CLI placed where the launcher looks for it stays pinned.
- `flock` (util-linux), `curl`, `unzip`, `sha1sum` and `sha256sum` are on the machine. The installer needs no Java (the CLI brings its own runtime); the Gradle build needs a JDK 17 or later.
