# P001-A.I · Plan (version 2)

No tables, no endpoints, no screens. One installer script, its tests, a throwaway spike project and the findings. Version 1 was built in commit 12ae820 (this plan was added in its review round); version 2 answers the independent review of 8 Dec 2026.

## Files

| File | Change |
|---|---|
| `scripts/p001/android-sdk.sh` | Version 2: pins and checks the command-line tools (SHA-1) and the Android CLI (SHA-256), installs `platform-tools`, `platforms;android-37.2` and `build-tools;36.0.0` with the CLI (`--no-metrics`, HOME and ANDROID_USER_HOME inside the SDK), filters the JVM's banners, locks the SDK folder, refuses foreign folders, checks the result; `--check` names exactly what is missing; anything else prints usage. |
| `scripts/test/p001-android-sdk.test.mjs` | Version 2: 19 tests against fixture SDK folders with a stub CLI, no network (spec section "Tests"). |
| `scripts/test/p001-android-sdk.integration.mjs` | New: the opt-in real install from zero (`ANDROID_SDK_INTEGRATION=1`). |
| `evidence/redlogs/P001-A.I.r2.{json,log}`, `evidence/redlogs/P001-A.I.r2-int.{json,log}` | Red runs of the two test files against version 1, recorded before the script changed. |
| `evidence/redlogs/P001-A.I.r3.{json,log}`, `evidence/redlogs/P001-A.I.r4.{json,log}` | Red runs of the unit tests for the two later behaviour changes (the lock on the SDK folder; the CLI's output to stderr), each recorded before the script changed. |
| `evidence/P001-A.I/` | Install logs (from zero, timed; the no-op run), CLI versions, AGP's build-tools default from its jar, build logs and times (cold and warm, debug and release, offline, test modules), APK sizes and analysis with their commands, `version-sources.sh` with `catalog-versions.py` and `sdk-manifest.py` (they read the script, the catalogue and the wrapper properties; no copies) and their output, `platform-tools-channel.txt` (which platform-tools the CLI installs, and why it is not pinned), `sdkmanager-versions.txt` (the undo of D-161, measured), `cli-behaviour.txt` (what the CLI does in the cases the installer relies on), `counts.sh` and `counts.txt` (every count the report quotes), `unit-green-isolated.log` (the unit tests with no network, no HOME and no SDK visible), the integration test's green run, `simplify.txt` with the pre-simplify script and the lint output, `mutations.py` and `mutations.txt`, the harness before and after. Version 1's replaced logs move to `version-1/`. |
| `evidence/P001-A.I/spike-project/` | The whole spike as a buildable tree: build files, the six source files, the Gradle wrapper and `gradle/verification-metadata.xml`. |
| `plan/02-decision-register.md` | D-158 status for the spike, D-161 and D-162 with options, reasons and undo (text proposed to the orchestrator, who merges the shared files). |

## Design choices (simplest that meets the spec)

- A shell script, because it runs before any Node or Gradle project exists on a fresh machine. It needs `curl`, `unzip`, `flock` and coreutils; no Java (the CLI brings its own runtime).
- The SDK lives outside the repository (`$ANDROID_HOME`, default `~/android-sdk`), so no binary is committed. Everything the install writes, the CLI's own files included, stays inside that one folder, so deleting it undoes the install.
- Every download the script makes itself is pinned and checked before use: the archive against Google's manifest, the CLI against Google's published SHA-256. The CLI is placed where the launcher looks for it, so the launcher never fetches its unpinned `latest`, which it does not check (`cli-behaviour.txt`, part 4). The packages are fetched by the CLI: the platform and build-tools by version; platform-tools is not pinned, because the CLI installs only the one version Google's stable channel lists (`evidence/P001-A.I/platform-tools-channel.txt`).
- One `missing` function is the single definition of "installed": `--check`, the no-op check under the lock and the check after the install all use it.
- The lock is `flock` on the SDK folder itself, not a lock file: a run that waits for it, or finds nothing to do, writes nothing (simplify pass, test-first: `evidence/redlogs/P001-A.I.r3.json`).
- The tests need no network and no SDK: a stub CLI and fixture SDK folders. The real download is an opt-in integration test.
- The spike is built only in copies under a scratch folder; the copies are deleted at the end of P001 (pocket W).
