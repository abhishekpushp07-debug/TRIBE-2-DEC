# P001-A.SUITE · A harness suite a machine can judge (Rule 62: add no new failure)

Phase P001-A, pocket added by the head. Changes a screen: no. Base: tribe at 2e7ab3a, 7 failing items after `npm ci`, no build (`evidence/P001-A.SUITE/suite-before.txt`).

## Requirements
- **R1 Reporter.** `node scripts/suite.mjs` builds what the harness reads (`tsc -b packages/fixtures apps/api apps/issuer`; with no `node_modules` it exits 2 and says to run `npm ci`), runs `node --test --test-reporter=spec scripts/test/*.test.mjs`, prints the run and one JSON line, and reads each failing test by file and name.
- **R2 Known red.** `scripts/test/known-red.json` lists each failure that belongs to unfinished product work: file, test, owning unit, reason. Exit 1 on a failure not listed, a listed test that did not fail (trim the list), a failure it cannot read by name, a skipped or todo test, or no tests. An entry with no owner or reason, or naming a whole file, is refused (exit 2): a file that fails to load hides every test in it.
- **R3 Session lint, item 1.** `scripts/mobile-lint.mjs` follows session keys (`"tribe.session…"` literals and constants bound to them); every use must be the key of `secure.get/set/remove`.
- **R4 Legacy commit, item 2.** The test reads `legacy/tribe-21-final.json`; where the tag exists, it must name the same commit.
- **R5 Browser, item 7.** If Playwright's own browser build is missing, `scripts/ui-runner.mjs` launches `$PLAYWRIGHT_BROWSERS_PATH/chromium` (default `/opt/pw-browsers`).
- **R6 `make scans` alone, item 6.** `scans` creates `.run/` as `test` does.
- **R7 Issuer file, item 5.** `p007-issuer.test.mjs` reads `mobile/.env` inside the preview test, so each of its tests reports by name.

## Evidence for the seven items (measured unless marked)
1. mobile-lint "E/G/O the app passes": too literal. `auth.ts` uses its keys only through `d.secure.get/set/remove` with constants, so no fault. The planted case (red log r2) shows the old rule also missed plain storage beside a secure call. Fixed by R3.
2. mobile-switch "A …": the tag was made in P001 as a local tag on the earlier machine, naming `93f0056` (`memory/product/try/P001/legacy.md:7`), and never reached the shared repository (`git ls-remote --tags origin` is empty). Tree check: `legacy/mobile` at HEAD is tree `5d8f862`; `mobile/` has that tree in the 15 commits `4012d13`..`f390c7e` (the last before the switch, `401f5e6`), `93f0056` among them. Fixed by R4.
3. mobile-switch "D package.json …": real. `expo-crypto` came in `02d34cd` (half-built P007 sign-in, per its message), is not in this list or `mobile/yarn.lock`, and no file imports it. Known red, P007-A02.
4. p007-contract "D the A02 endpoints …": no `apps/api/dist`; the test swallows the load error. Passes after R1's build (was labelled inferred; now measured).
5. p007-issuer: the load crash hid both tests (R7). The production-refusal test passes after the build; the preview test needs a running preview and the untracked `mobile/.env`. Known red, P007-A02.
6. planted "X …": two misses, not one: `packages/fixtures/dist` (R1's build) and `make scans` stopping on a missing `.run/` (R6; `evidence/P001-A.SUITE/scans-before.txt`).
7. ui "H/I …": with `npm ci`, Playwright 1.65.2 wants headless shell 1255; only 1243 is installed. Without `node_modules` the global 1.63.0 is used and it passes (so a bare checkout shows 6 failing items, not 7). Fixed by R5.

## Tests
- `scripts/test/suite.test.mjs`: `R1 the reporter builds first: tsc -b on the projects the harness reads; no node_modules or a failed build stops it with exit 2 before any test`, `R1 R2 a failure not on the known-red list makes the reporter exit 1 and is named; a clean run exits 0`, `R2 a listed failure that still fails is accepted; a listed test that passes, or is in another file, makes the reporter exit 1`, `R2 the list is refused when an entry lacks its owner or reason, or names a whole file`, `R2 a test file that fails to load is a new failure under its file name, and its listed tests count as not failing`, `R2 a skipped or todo test, a timed-out test, a failure whose name cannot be read, or a run with no tests makes the reporter exit 1`.
- R3: `E/G/O planted session faults fail: a session key given to plain storage, as a literal, through a constant, or beside a secure-store call; a key in a constant used only through the secure store passes`, and `E/G/O the app passes: …`.
- R4: `A legacy/mobile is byte-identical to mobile/ at the tag legacy/tribe-21-final, file for file`. R5: `H/I when Playwright's own browser build is missing, the runner uses the chromium at $PLAYWRIGHT_BROWSERS_PATH/chromium`. R6: `X planted failures: …`. R7: `the issuer double refuses a production build`.

## Out of scope, and success
- Out: P007's own work (the dependency, the preview), `scripts/planted.mjs`, the gate, red logs, mutation runner.
- Success: each new test red first (`evidence/redlogs/P001-A.SUITE.r1`..`r7`); `node scripts/suite.mjs` exits 0 with exactly the two known-red items (`evidence/P001-A.SUITE/suite.txt`).
