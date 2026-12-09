# P001-A.I · Plan (version 3)

No tables, no endpoints, no screens. One installer script, its tests, a throwaway spike project and the findings. Version 1 was built in commit 12ae820, version 2 merged in 00d38d1; version 3 answers the second independent review (of 387e979) and applies decision D-170 to the evidence.

## Files

| File | Change |
|---|---|
| `scripts/p001/android-sdk.sh` | Version 3: no `--check` and no options (usage first, then the HOME check); curl with `-q` and `-s` without `-S`, and its own exit-4 line with the URL and curl's exit code; the CLI with XDG_CACHE_HOME, XDG_CONFIG_HOME and XDG_DATA_HOME inside the SDK, its stdout to stderr and its stderr dropped (the `Picked up` filter goes); exit 5 as soon as the CLI exits non-zero. |
| `scripts/test/p001-android-sdk.test.mjs` | Version 3: 15 tests (spec section "Tests"); the `--check` tests and the test that compared the pins with a copy of them go. On 9 Dec the exit-1 test compares the whole of stderr (a planted defect survived). |
| `scripts/test/p001-android-sdk.canaries.mjs` | New: the one list of secret-bearing variables with their canary values, imported by both test files. |
| `scripts/test/p001-android-sdk.integration.mjs` | Version 3: the caller's HOME holds the XDG folders, a two-line canary in JAVA_TOOL_OPTIONS, every line of every value checked, no `--check`. |
| `evidence/redlogs/P001-A.I.r5.{json,log}` | The red run of the version 3 unit tests against version 2, recorded before the script changed. |
| `evidence/redlogs/P001-A.I.r6.{json,log}` | The red run of the tighter exit-1 test against the planted defect it was written for (no script change). |
| `evidence/P001-A.I/` | Outputs only (D-170). Deleted: `version-1/`, `android-sdk.pre-simplify.sh`, `simplify.txt` (D-177: its numbers go into the report line; the measurements are in `lint.txt`) and the one-off tools `counts.sh`, `shmetrics.sh`, `version-sources.sh`, `catalog-versions.py`, `sdk-manifest.py` (each output names the commit and path of its tool; `git show` brings it back). Changed: `build-times.txt` (what was checked outside scratch, the Kotlin daemon logs in /tmp as a problem met, the SDK listings' SHA-256 and their comparison, the tree's commit 4be918d), `apk-sizes.txt` (the download size changes with the debug signing key), `release-apk-analyze.txt` and `cli-versions.txt` (they say only whether a run had network), `review-v2.json` (it no longer names the options of this machine's JVM option variable), `agp-build-tools.txt` (it cites the deleted log by commit), `version-sources.txt` and `counts.txt` (the commit and paths of their tools). New runs: `lint.txt`, `mutations.py` and `mutations.txt`, `unit-green-isolated.log`, `integration-green.log`, the harness before and after. New: `review.md` (the 37 findings, typed). `tests.txt` stays until the unit tests are recorded again after P001-A.PROG version 4 (D-191, T048). |
| `evidence/P001-A.I/spike-project/` | Unchanged; pocket W deletes it (D-170, D-180). |

## Design choices (simplest that meets the spec)

- A shell script, because it runs before any Node or Gradle project exists on a fresh machine. It needs `curl`, `unzip`, `flock` and coreutils; no Java (the CLI brings its own runtime).
- The SDK lives outside the repository (`$ANDROID_HOME`, default `~/android-sdk`), so no binary is committed. Everything the install writes, the CLI's own files included, stays inside that one folder, so deleting it undoes the install.
- Every download the script makes itself is pinned and checked before use: the archive against Google's manifest, the CLI against Google's published SHA-256. The CLI is placed where the launcher looks for it, so the launcher never fetches its unpinned `latest`, which it does not check (`cli-behaviour.txt`, part 4). The packages are fetched by the CLI: the platform and build-tools by version; platform-tools is not pinned, because the CLI installs only the one version Google's stable channel lists (`evidence/P001-A.I/platform-tools-channel.txt`).
- One `missing` function is the single definition of "installed" (R3): the no-op check under the lock and the check after the CLI use it. `--check` is gone (D-170).
- Nothing that can carry a secret reaches the output: curl prints nothing (`-s` without `-S`, no config file with `-q`) and the script names the URL and curl's exit code itself; the CLI's stderr, where its JVM echoes the option variables, is dropped as a whole, so no filter has to know their shape.
- The lock is `flock` on the SDK folder itself, not a lock file: a run that waits for it, or finds nothing to do, writes nothing.
- The tests need no network and no SDK: a stub CLI, fixture SDK folders, a local HTTP server and canary values for every secret-bearing variable. The real download is an opt-in integration test.
- The spike was built only in copies under a scratch folder.
