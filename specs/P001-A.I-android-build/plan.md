# P001-A.I · Plan

No tables, no endpoints, no screens. One installer script, its tests, a throwaway spike project and the findings. Written in the review round (8 Dec 2026); the pocket was built in commit 12ae820 without a plan file.

## Files

| File | Change |
|---|---|
| `scripts/p001/android-sdk.sh` | Installs the Android command-line tools (SHA-1 checked against Google's manifest) and the pinned packages with the Android CLI, metrics off; `--check` reports what is missing and installs nothing. |
| `scripts/test/p001-android-sdk.test.mjs` | 5 tests (spec section "Tests"). |
| `evidence/P001-A.I/` | Red and green runs, install and build logs, APK size and analysis, the spike's build files (`spike-project/`), `version-sources.sh` with `sdk-manifest.py` and their output `version-sources.txt` (every version against its source), `simplify.txt`. |
| `plan/02-decision-register.md` | D-161 (SDK through the Android CLI), D-162 (toolchain versions), each with its source links. |

## Design choices (simplest that meets the spec)

- A shell script, because it runs before any Node or Gradle project exists on a fresh machine; nothing to install first except `curl`, `unzip` and Java.
- The SDK lives outside the repository (`$ANDROID_HOME`, default `~/android-sdk`), so no binary is committed.
- The spike project lives in a scratch folder and is deleted at the end of P001 (pocket W); its build files are kept as evidence.
