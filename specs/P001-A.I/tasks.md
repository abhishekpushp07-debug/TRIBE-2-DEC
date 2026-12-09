# P001-A.I · Tasks

Version 1, built in commit 12ae820 (this file was written in its review round):
- [x] T001 [US1] Write `scripts/test/p001-android-sdk.test.mjs` (R1–R4) and run it red: 5 of 5 fail before the SDK is installed (`evidence/P001-A.I/version-1/red.log`). Disclosed in version 2: that log came from an earlier draft of the test file; the R1 exit-code assertion was added after the red run.
- [x] T002 [US1] Write `scripts/p001/android-sdk.sh`; install from zero, run again as a no-op; tests green (`evidence/P001-A.I/version-1/green.log`, `install-1.log`, `install-2.log`; `install-1.log` came from an earlier pin, `platforms;android-37.0`).
- [x] T003 [US1] Spike project (R5): debug and R8 release APKs, `baselineprofile` and `macrobenchmark` modules, in `<scratch>/android-spike`; build files in `evidence/P001-A.I/spike-project/`; build logs, APK size and analysis (R6) in `evidence/P001-A.I/version-1/`.
- [x] T004 [US1] D-161 and D-162 in `plan/02-decision-register.md`.

Review round of version 1 (8 Dec 2026):
- [x] T010 [US1] Anti-hallucination check 6: every version against its source (`evidence/P001-A.I/version-sources.sh`, `evidence/P001-A.I/sdk-manifest.py`, `evidence/P001-A.I/version-1/version-sources.txt`); links added to D-161 and D-162 in `plan/02-decision-register.md`.
- [x] T011 [US1] Simplify pass (D15, D16): `evidence/P001-A.I/version-1/simplify.txt`; shellcheck clean.
- [x] T012 [US1] Independent review of version 1 (`scripts/p001/android-sdk.sh`, `scripts/test/p001-android-sdk.test.mjs` and `evidence/P001-A.I/` at commit 75c1b25): failed (49 findings); answered by version 2 below, every requirement in `specs/P001-A.I/spec.md`.

Version 2 (8 Dec 2026), after the review:
- [x] T013 [US1] Harness layer at the starting commit 75c1b25: `evidence/P001-A.I/suite-before-harness.log`.
- [x] T014 [US1] Spec, plan and tasks version 2: `specs/P001-A.I/spec.md`, `specs/P001-A.I/plan.md`, `specs/P001-A.I/tasks.md`.
- [x] T015 [US1] Unit tests on fixture SDK folders with a stub CLI, no network: `scripts/test/p001-android-sdk.test.mjs`.
- [x] T016 [US1] Opt-in integration test (real download from zero): `scripts/test/p001-android-sdk.integration.mjs`.
- [x] T017 [US1] Red runs against version 1, before the script changes: `evidence/redlogs/P001-A.I.r2.json`, `evidence/redlogs/P001-A.I.r2.log`, `evidence/redlogs/P001-A.I.r2-int.json`, `evidence/redlogs/P001-A.I.r2-int.log`.
- [x] T018 [US1] Script version 2: `scripts/p001/android-sdk.sh`; unit tests green; integration test green (`evidence/P001-A.I/integration-green.log`).
- [x] T019 [US1] Simplify pass with lint and strict type checks: `evidence/P001-A.I/simplify.txt`, `evidence/P001-A.I/android-sdk.pre-simplify.sh`, `evidence/P001-A.I/lint.txt`. Its one behaviour change (the lock on the SDK folder replaces `<sdk>/.install.lock`) goes test-first: the R1 refusal tests in `scripts/test/p001-android-sdk.test.mjs` now require an empty SDK folder, red against commit 0a19040 (`evidence/redlogs/P001-A.I.r3.json`, `evidence/redlogs/P001-A.I.r3.log`).
- [x] T020 [US1] Planted defects, every one caught: `evidence/P001-A.I/mutations.py`, `evidence/P001-A.I/mutations.txt`.
- [x] T021 [US1] AGP 9.5.3's default build-tools, read from its jar: `evidence/P001-A.I/agp-build-tools.txt`.
- [x] T022 [US1] From-zero install of version 2 (timed), the no-op run, `--check`, the installed revisions and the CLI versions: `evidence/P001-A.I/install-1.log`, `evidence/P001-A.I/install-2.log`, `evidence/P001-A.I/sdk-installed.txt`, `evidence/P001-A.I/cli-versions.txt` (the `android` and `sdkmanager` runs offline, in a clean environment and a temporary HOME).
- [x] T023 [US1] The spike as a buildable tree with its sources, wrapper and dependency verification: `evidence/P001-A.I/spike-project/` (with `evidence/P001-A.I/spike-project/gradle/verification-metadata.xml`).
- [x] T024 [US1] Builds against the fresh SDK: cold and warm debug and release, offline, test modules; times, sizes and analysis with their commands: `evidence/P001-A.I/build-times.txt`, `evidence/P001-A.I/build-*.log`, `evidence/P001-A.I/apk-sizes.txt`, `evidence/P001-A.I/release-apk-analyze.txt`.
- [x] T025 [US1] Versions at source, read from the script, the catalogue and the wrapper properties (no copies): `evidence/P001-A.I/version-sources.sh`, `evidence/P001-A.I/catalog-versions.py`, `evidence/P001-A.I/sdk-manifest.py`, `evidence/P001-A.I/version-sources.txt`.
- [x] T026 [US1] Version 1's replaced logs moved, scratch paths written as `<scratch>`: `evidence/P001-A.I/version-1/`.
- [x] T027 [US1] Harness layer at the final commit: `evidence/P001-A.I/suite-after-harness.log` (97 tests, 90 pass, the same 7 failures as at the start; the 5 tests of version 1 became 19).
- [x] T028 [US1] Decision-register text (D-158, D-161, D-162), the report section and the lines for `HANDOFF.md` and `NOTES.md`, handed to the orchestrator with this version's result; the orchestrator merges them into `plan/02-decision-register.md`, `reports/P001-A.md`, `HANDOFF.md` and `NOTES.md`.
- [x] T030 [US1] Converge: the CLI's own output (its progress and errors such as `Package … not found.`, which it prints on stdout) goes to stderr instead of being dropped, test-first: R8 in `scripts/test/p001-android-sdk.test.mjs`, red against commit 7ba2cfe (`evidence/redlogs/P001-A.I.r4.json`, `evidence/redlogs/P001-A.I.r4.log`), then `scripts/p001/android-sdk.sh`.
- [x] T031 [US1] Which platform-tools the CLI installs: the newest on Google's stable channel (37.0.3; the dev channel's 37.0.4 is left out), and `platform-tools@<version>` installs nothing for a version the manifest does not list (37.0.2, exit 0), so a pin would break once Google replaces 37.0.3: it stays unpinned. Evidence `evidence/P001-A.I/platform-tools-channel.txt`; wording in `specs/P001-A.I/spec.md` (R1, out of scope), `specs/P001-A.I/plan.md` and the comment in `scripts/p001/android-sdk.sh`; `evidence/P001-A.I/sdk-manifest.py` counts a package as stable only on the stable channel.
- [x] T032 [US1] The undo of D-161, measured: command-line tools 20.0, 21.0 and 22.0 ship the Java sdkmanager, 23.0 and 24.0 a wrapper that runs the Android CLI without `--no-metrics`: `evidence/P001-A.I/sdkmanager-versions.txt`.
- [x] T033 [US1] "Pinned" no longer covers platform-tools in the tests: the list `ITEMS` and the test `R3 --check on an empty SDK names exactly the five items and creates nothing` in `scripts/test/p001-android-sdk.test.mjs`, and its name in `specs/P001-A.I/spec.md` (a rename; the assertions are unchanged).
- [x] T034 [US1] Every count of the report section computed by a saved command: `evidence/P001-A.I/counts.sh`, `evidence/P001-A.I/counts.txt`.
- [x] T035 [US1] The CLI's behaviour that the spec and the decisions rely on, measured: it does not update itself, it exits 0 for a package that does not exist, what it unpacks into its home, and that the launcher of the command-line tools downloads the unpinned `latest` with no checksum: `evidence/P001-A.I/cli-behaviour.txt` (cited by R8 and the assumptions in `specs/P001-A.I/spec.md`).
- [x] T036 [US1] The unit tests green with no network, HOME and ANDROID_HOME unset and `/root` hidden (so no SDK is visible): `evidence/P001-A.I/unit-green-isolated.log` (19 of 19), cited by the success criteria in `specs/P001-A.I/spec.md`.
- [x] T029 [US1] Independent review of version 2 (`scripts/p001/android-sdk.sh`, `scripts/test/p001-android-sdk.test.mjs`, `scripts/test/p001-android-sdk.integration.mjs`, `specs/P001-A.I/` and `evidence/P001-A.I/` at 387e979): 37 findings in four lenses; answered by version 3 below, each finding typed in `evidence/P001-A.I/review.md`.

Version 3 (8 Dec 2026), after the second review. Files named above that version 3 deletes (decision D-170) are kept by git: `git show 68c4767:<path>`.
- [x] T037 [US1] Harness layer at the starting commit 68c4767: `evidence/P001-A.I/suite-before-harness.log`.
- [x] T038 [US1] Spec, plan and tasks version 3: `specs/P001-A.I/spec.md`, `specs/P001-A.I/plan.md`, `specs/P001-A.I/tasks.md`.
- [x] T039 [US1] One list of secret-bearing variables with canary values for both test files: `scripts/test/p001-android-sdk.canaries.mjs`.
- [x] T040 [US1] Unit tests version 3 (15 tests, spec section "Tests"): `scripts/test/p001-android-sdk.test.mjs`; integration test version 3: `scripts/test/p001-android-sdk.integration.mjs`.
- [x] T041 [US1] Red run of the version 3 unit tests against version 2, before the script changes: `evidence/redlogs/P001-A.I.r5.json`, `evidence/redlogs/P001-A.I.r5.log`.
- [x] T042 [US1] Script version 3: `scripts/p001/android-sdk.sh`; unit tests green.
- [ ] T043 [US1] Simplify pass with before-and-after numbers for `scripts/p001/android-sdk.sh`, `scripts/test/p001-android-sdk.test.mjs` and `scripts/test/p001-android-sdk.integration.mjs`, lint and strict types: `evidence/P001-A.I/lint.txt`.
- [ ] T044 [US1] Planted defects, one or more per requirement and every survivor the second review showed: `evidence/P001-A.I/mutations.py`, `evidence/P001-A.I/mutations.txt`.
- [x] T045 [US1] Decision D-170 on `evidence/P001-A.I/`: delete `version-1/`, `android-sdk.pre-simplify.sh`, `simplify.txt`, `counts.sh`, `shmetrics.sh`, `version-sources.sh`, `catalog-versions.py` and `sdk-manifest.py`; `version-sources.txt` and `counts.txt` name the commit and paths of their tools; correct `build-times.txt`, `apk-sizes.txt`, `release-apk-analyze.txt` and `agp-build-tools.txt`.
- [ ] T046 [US1] The unit tests with no network and no SDK visible, and the integration test once at the final commit: `evidence/P001-A.I/unit-green-isolated.log`, `evidence/P001-A.I/integration-green.log`.
- [ ] T047 [US1] Harness layer at the final commit: `evidence/P001-A.I/suite-after-harness.log`; the 37 findings typed with their resolutions: `evidence/P001-A.I/review.md`; the decision-register text, the report line and the HANDOFF lines handed to the orchestrator, who merges `plan/02-decision-register.md`, `reports/P001-A.md` and `HANDOFF.md`.
- [ ] T048 [US1] After P001-A.PROG version 4 merges (decision D-191), by the orchestrator: `python3 scripts/progress.py record` of the unit tests (writes `evidence/P001-A.I/tests/` and `evidence/P001-A.I/run.txt`; the old `evidence/P001-A.I/tests.txt` is deleted then) and `mark P001-A.I done` (`plan/progress.csv`).

Version 3, resumed on 9 Dec 2026 after the owner's pause (code and tests merged at 2de0b5a; this round starts at 78acc99):
- [x] T049 [US1] Harness layer at the starting commit 78acc99: `evidence/P001-A.I/suite-before-harness.log` (85 tests, 78 pass, the 7 inherited failures). It replaces T037's run at 68c4767 (`git show f0841f5:evidence/P001-A.I/suite-before-harness.log`).
- [x] T050 [US1] Hygiene (the repository is public): `evidence/P001-A.I/release-apk-analyze.txt` line 58 and `evidence/P001-A.I/cli-versions.txt` line 3 say only whether the run had network; `evidence/P001-A.I/review-v2.json` (break-it 4 and the break-it lens's checked list) no longer names the options this machine's JVM option variable sets. No test name in `scripts/test/p001-android-sdk.test.mjs` mentions a proxy, so no test is renamed.
