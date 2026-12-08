# P001-A.I · Android build path: native Kotlin builds in this container

Phase P001-A (Build), pocket I. The guide's pocket I is an Expo export spike; under CLAUDE.md D14 (native Kotlin, Jetpack Compose, Media3) it becomes a native Android build spike (conflict C-002).
Changes a screen: no

## Restatement
Before any app phase, prove that this cloud container can build a native Android app of the shape CLAUDE.md section 3 fixes: a Kotlin Multiplatform project with a `shared` module (common Kotlin) and an `androidApp` module (Jetpack Compose UI, Media3 video), plus the `baselineprofile` and `macrobenchmark` modules. Record the exact versions, the build time and the APK size. The spike project lives in a scratch folder and is deleted at the end of P001 (pocket W); only the proven SDK installer and the findings stay.

**A person (the next session, CI) can:** run one command to install the Android SDK on a fresh Linux machine, and check with another that it is complete.

## Requirements
- **R1.** `bash scripts/p001/android-sdk.sh` installs the Android command-line tools and the pinned packages into `$ANDROID_HOME` (default `$HOME/android-sdk`), outside the repository. It verifies the download's SHA-1 against Google's repository manifest and refuses a mismatch.
- **R2.** It is idempotent: a second run installs nothing and exits 0.
- **R3.** `bash scripts/p001/android-sdk.sh --check` exits 0 only when every pinned package is installed, and non-zero (naming what is missing) otherwise. It installs nothing.
- **R4.** It prints no secret and needs no account.
- **R5.** The spike project (scratch folder) builds a debug APK and a release APK (R8 on) with the latest stable toolchain found on 2026-12-08: Gradle 9.9.3, Android Gradle Plugin 9.5.3, Kotlin 2.5.0, Compose BOM 2026.12.00, Media3 1.11.1, and declares the `baselineprofile` and `macrobenchmark` modules.
- **R6.** Findings record: versions, wall-clock build times (cold and warm), the release APK size, and every problem met, each labelled measured, documented or inferred.

## Out of scope
- Running the app (no emulator here: no `/dev/kvm`) and benchmarks (P006-B onward, on real phones).
- The real app shell, its design system and tests (P006).
- The final package name (owner action OA-04): the spike uses `dev.tribe.spike`.

## Tests

Test file: `scripts/test/p001-android-sdk.test.mjs`. Requirements R5 and R6 (the spike build and its findings) are proven by the build logs in `evidence/P001-A.I/`, not by unit tests.

- `R1 a download whose SHA-1 does not match is refused before anything is unpacked`
- `R2 a second install run is a no-op that exits 0`
- `R3 --check passes on the installed SDK and names nothing missing`
- `R3 --check fails on an empty SDK folder, names what is missing, and installs nothing`
- `R4 output carries no secret-looking value`

## Success
- `node --test scripts/test/p001-android-sdk.test.mjs` is red before the SDK is installed and green after.
- Both APKs exist, with their sizes and build logs in `evidence/P001-A.I/`.

## Assumptions
- Google Maven and the Android SDK repository are reachable (measured in P001-A.A); Maven Central is reached through Google's mirror (D-158).
- Accepting the Android SDK licence in a build machine is a normal build step, the same as in every CI; it is recorded in the decision register.
