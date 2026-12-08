# P001-A.I · Tasks

Built in commit 12ae820 (this file was written in the review round):
- [x] T001 [US1] Write `scripts/test/p001-android-sdk.test.mjs` (R1–R4) and run it red: 5 of 5 fail before the SDK is installed (`red.log`).
- [x] T002 [US1] Write `scripts/p001/android-sdk.sh`; install from zero, run again as a no-op; tests green (`green.log`, `install-1.log`, `install-2.log`).
- [x] T003 [US1] Spike project (R5): debug and R8 release APKs, `baselineprofile` and `macrobenchmark` modules; build logs, APK size and analysis (R6).
- [x] T004 [US1] D-161 and D-162 in the decision register.

Review round (8 Dec 2026):
- [x] T010 [US1] Anti-hallucination check 6: every version against its source (`version-sources.sh`, `sdk-manifest.py`, `version-sources.txt`: 18 of 18 equal the newest stable version listed); links added to D-161 and D-162.
- [x] T011 [US1] Simplify pass (D15, D16): `simplify.txt`; shellcheck clean.
- [ ] T012 [US1] Independent review, then `mark P001-A.I done`.
