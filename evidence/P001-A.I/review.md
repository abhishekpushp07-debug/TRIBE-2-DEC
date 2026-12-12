# P001-A.I: the second and third reviews' findings and the three re-reviews', typed (D-172, D-197)

## The second review (version 2 at 387e979): 37 findings, answered by version 3

The second independent review read version 2 at 387e979 in four lenses: spec 13 findings, break-it 13, simplicity 8,
reproduce 3 (`review-v2.json`, with scratch paths written `<scratch>`; break-it 4 and the break-it lens's checked list
no longer name the options this machine's JVM option variable sets). Each row: the finding, its severity, its type and
what version 3 did: the test that covers it, by its name in `scripts/test/p001-android-sdk.test.mjs` (I1 is the one
test of `scripts/test/p001-android-sdk.integration.mjs`), the planted defects of `mutations.txt` it catches, the file
that changed, or the reason nothing changed. Requirement numbers are version 3's (`specs/P001-A.I/spec.md`); they keep
version 2's except R3, which was `--check` and is now the one definition of "installed". Code and tests: commit 99a86e2.
Test names in these rows are version 3's; version 3c renamed five (R1 from zero, R1 SHA-1, R1 404, R4 and R11: the
third review's rows give the new names), and replaced `integration-green.log`, `lint.txt` and the two harness logs (the
rows below say where version 3's copies are). Version 3c corrected rows that the third review showed wrong
(fact-check 2, 4, 5 and 8; spec 2 and break-it 2); each corrected row says so at its end (the break#6 row's note was
added in version 3d, after the re-review's fact check 1). Version 3e renamed three more (R1 with ANDROID_HOME unset,
R1 exit 1 and R11's refusals; the fifth table gives their names, and R11 has a second test, its pass side) and replaced
`integration-green.log`, `lint.txt`, `mutations.txt` and the two harness logs again (version 3d's copies: `git show
317cf0d:<path>`); the rows that this made untrue end with "(Corrected in version 3e …)".

Types: 25 breaks (22 of a requirement, D8, D16 or a CLAUDE.md section 9 check, each fixed with its test or evidence; 3
of spec text only), 10 cut (one of them left to decision D-173), 2 not needed (D15). Version 3d retyped reproduce#1,
which said "gone by design", under D-197 (no other word is an answer).

| Finding | Severity | Type (D-172) | Resolution (test name or reason) |
|---|---|---|---|
| spec#1 | major | breaks R4 | Every failure path runs with the canaries (`scripts/test/p001-android-sdk.canaries.mjs`), and the R4 test's five paths with a `.curlrc` canary in HOME; exit 4 is an https URL on a `.invalid` host through the canary proxy, with a user and a password: `R4 on every path (exit 0, 3, 4, 5 and 6) the output holds no part of a secret value, no curl message and no JVM banner`. Defects caught: "exit 4 prints the proxy and JVM options", "exit 4 names the proxy, as the reviewer planted it". (Corrected in version 3c, fact-check 5: only the R4 test wrote a `.curlrc`; in version 3c every fixture HOME holds one.) |
| spec#2 | minor | breaks R8 | Fail closed: a CLI that exits non-zero ends the install at once with exit 5 and its exit code. `R8 a CLI that exits non-zero makes the install exit 5 with its exit code, even when it installed everything` (the stub installs every package, then exits 7). Defect caught: "a CLI that exits non-zero passes when it installed everything". |
| spec#3 | minor | breaks R1, R9 | The usage check runs before the HOME check. `R1 with neither HOME nor ANDROID_HOME set it exits 1 and says so` (exit 1; stderr is bash's one line, compared whole) and `R9 any argument prints the usage line and exits 2, writing nothing, even with HOME and ANDROID_HOME unset`. Defects caught: "HOME and ANDROID_HOME unset exit 4", "the HOME check before the usage check", "R1 HOME unset with another message". |
| spec#4 | minor | breaks check 6 | `build-times.txt` names the 7 folders the measurement covered, and records as problem 5 the Kotlin daemon logs the builds wrote into /tmp through java.io.tmpdir; builds from now on set -Djava.io.tmpdir inside scratch. The orchestrator deleted those logs from this machine. No rebuild: no build input changed. |
| spec#5 | minor | breaks D16 | No type-assertion cast in the three test files; `tsc --strict --noUncheckedIndexedAccess --exactOptionalPropertyTypes` is clean on each (`lint.txt`, with the exact commands). |
| spec#6 | minor | breaks check 2 | `build-times.txt` holds the SHA-256 of the SDK listings before and after the builds, the `cmp` command and its result (0, identical); the 15,011-line listings are not committed. |
| spec#7 | nit | breaks R7 | `R7 the CLI runs once with exactly --no-metrics --sdk=<sdk> sdk install and the packages, its homes and XDG folders inside the SDK, and the caller's HOME is not written` compares the whole argument list. Defects caught: "--no-metrics after the packages", "R7 --no-metrics removed". |
| spec#8 | nit | cut | I1's name says what it checks, the caller's HOME and its XDG folders, nothing more: `I1 from zero on Google's servers: installed, a no-op second run, the caller's HOME and its XDG folders untouched, no secret value or JVM banner in the output, no metrics` (green with the script and tests of 99a86e2: `git show 4ff4671:evidence/P001-A.I/integration-green.log`; version 3c's run is at 983f1b1). |
| spec#9 | nit | breaks R7 (spec text only) | R7 now reads: nothing outside the SDK folder is written, apart from the JVM's own temporary files, which it removes when it exits; the SDK folder may itself be inside HOME (R1's default). No code. (Version 3c rewrote R7 again: the JVM's performance-data folder stays; the third review, spec 1.) |
| spec#10 | nit | cut | The test that compared the script's pins with a copy of them is deleted: every install checks the pinned checksums (R1, R3), and `version-sources.txt` compared the pins with Google's published values once (its tool: `git show a161025:evidence/P001-A.I/version-sources.sh`). |
| spec#11 | nit | breaks check 6 | `build-times.txt` names 4be918d, the commit where the spike tree the builds used first appears (unchanged since). |
| spec#12 | nit | cut | Decision D-170: `version-1/`, `android-sdk.pre-simplify.sh`, `simplify.txt` and the one-off tools `counts.sh`, `shmetrics.sh`, `version-sources.sh`, `catalog-versions.py` and `sdk-manifest.py` are deleted; each kept output names the commit and path of the tool that made it. `lint.txt` gave the simplify numbers of the installer and the three test files at 68c4767, ac62475, ff56d0b and 99a86e2 (`git show 4ff4671:evidence/P001-A.I/lint.txt`); version 3c's (`git show f75ebc2:evidence/P001-A.I/lint.txt`) gives them, on formatted code, at 4ff4671, 5af5f82, e996f5d and a5ce2eb, and version 3d's (`git show 317cf0d:evidence/P001-A.I/lint.txt`) at f75ebc2, 3fc6723, 5091c0a, 20686c3, 76a47dd, 4fa9232, ea520b1 and 23b3000; version 3e's `lint.txt` gives them at 317cf0d, 83fee94, bd3e0a7, de08ff0, 57d84e4 and 7721f90. (Corrected in version 3e: version 3d's `lint.txt` is no longer the file in this folder.) |
| spec#13 | nit | breaks the assumptions (spec text only) | The spec assumes an x86-64 Linux machine (the CLI's URL names linux_x86_64, and the tools' `bin/android` is an x86-64 program; elsewhere the install ends with exit 5). No code. |
| break#1 | major | breaks R4 | The CLI's stderr, where its JVM echoes the option variables (a value with a newline spans lines), is dropped whole; version 2's `Picked up` filter is gone, and the script reports the CLI's exit code itself. `R4 on every path …` (the stub prints the three banners, JAVA_TOOL_OPTIONS, _JAVA_OPTIONS and JDK_JAVA_OPTIONS, with two-line canaries) and I1 (a two-line canary appended to JAVA_TOOL_OPTIONS; every line of 8 or more characters of every value is looked for; version 3c looks for every part of 8 or more characters, third review spec 5). Defects caught: "the CLI's stderr through version 2's banner filter", "R4 the CLI's stderr passed through". (Corrected in version 3c, fact-check 4 and 5.) |
| break#2 | minor | breaks R4 | curl runs with `-q` (no config file) and `-s` without `-S` (it prints nothing); on failure the script prints its own line with the URL and curl's exit code. `R4 on every path …` (a `.curlrc` with `verbose` and `write-out` in HOME; the canary proxy) and `R1 an HTTP 404 exits 4 with one line naming the URL and curl's exit code, and leaves nothing` (stderr empty). Defects caught: "curl prints its own errors, -S", "curl reads the caller's .curlrc, no -q", "R4 curl not silent, no -s". |
| break#3 | minor | breaks R7 | The CLI runs with XDG_CACHE_HOME, XDG_CONFIG_HOME and XDG_DATA_HOME inside `<sdk>/.android`: `R7 the CLI runs once with exactly …` (the stub records each) and I1 (the caller's XDG folders are inside its temporary HOME, which stays empty). A `-Duser.home` in `_JAVA_OPTIONS` is the caller's explicit choice: a spec assumption, no code. Defects caught: the three "R7 XDG_… left to the caller", "R7 a file written into the caller's HOME". |
| break#4 | minor | breaks check 6 | As spec#4, the same claim: the 7 folders named, problem 5, -Djava.io.tmpdir from now on, no rebuild. |
| break#5 | minor | breaks R10 | `R10 of two installs racing into one SDK the second waits for the first, then finds it installed; the CLI runs once`: with a CLI that takes 2 s, the run that prints "already installed" must end after more than 1 s. Defects caught: "a lock that does not wait", "R10 no lock", "R10 the missing list worked out before the lock". |
| break#6 | minor | breaks R4 | As spec#1: exits 0, 3, 4, 5 and 6 run with the canaries and are checked for any part of them; exits 1 and 2 print one fixed line, compared whole by the R1 and R9 tests above. Defects caught: "exit 3 prints two tokens", "exit 4 prints the proxy and JVM options", "exit 5 prints the JVM options", "exit 6 prints a token", "R4 exit 1 prints a token", "R4 exit 2 prints a token". (Corrected in version 3c, spec 2 and break-it 2: in version 3 the R4 test matched only the word "canary", and the exit-5 path of line 59 was not checked; version 3c compares every test's whole output.) |
| break#7 | minor | breaks the assumptions (spec text only) | The spec assumes the unit tests have `zip` and Node 24; without zip a test fails on the assertion "zip builds the fixture archive". No code. |
| break#8 | minor | breaks R1 | R1 installs into any `$ANDROID_HOME`, and its tests ran in folders whose names held a `$`: 8 failed there, and `$(...)` in TMPDIR ran as code. `copy()` writes each value single-quoted, with any `'` escaped, and every fixture folder's name holds a space, `$(false)` and `'`, so 14 of the 15 tests run through such a path; the exit-1 test ran the repository's script with HOME unset. The change stays. (Corrected in version 3c, fact-check 5 and 8: typed as the rule it breaks; in version 3c all 15 tests run a copy, and the folder's name also holds a backslash.) |
| break#9 | minor | breaks D16 | As spec#5. |
| break#10 | nit | breaks R7 | R7 asks for exactly `--sdk=<sdk>`, and a planted defect per requirement (CLAUDE.md section 4, step 7) that drops it made the stub write into `/` before any assertion. The stub CLI exits 99 unless its second argument is `--sdk=/…`, so it never writes to a relative path; the defect runner checks `/platform-tools`, `/platforms` and `/build-tools`. Defect caught: "the CLI called without --sdk"; after each planted-defect run, those three did not exist. The change stays. (Corrected in version 3c, fact-check 5 and 8.) |
| break#11 | nit | not needed, D15 | No written rule asks the unit tests to end a child that outlives the script. Version 3: every run of the script has a 120 s timeout (spawnSync and spawn), and the two async tests carry `{ timeout: 120000 }`. The reviewer's plant, `; (sleep 90 &)` after `flock 9`, run at e6eec7a in a throwaway worktree with `--test-name-pattern=R10`: the R10 test is cancelled after 120 s ("test timed out after 120000ms") and the run exits 1 after 180 s, when the planted sleep that holds the output pipes ends; the R10 test fails instead of hanging, for a child that ends. A child that never exits keeps the test file's process alive after the cancellation (measured by the third review, fact-check 2). Killing the whole process group on timeout is decision D-191's plan for `scripts/progress.py` version 4, being built: today's `progress.py` runs the command with a timeout that kills only bash. The change stays as protection the tests already had: version 3c's one `run()` kills bash and closes the pipes at its timeout, as spawnSync does, so the test file no longer waits for such a child (a probe with a 3 s timeout and a planted `(sleep 23.7 &)` after `flock 9`: R1 failed after 3.2 s; e996f5d's `run()` waited 23.8 s). Not a planted defect in `mutations.txt`: it fails by timeout, not on an assertion. (Corrected in version 3c, fact-check 2 and 8.) |
| break#12 | nit | breaks R1, R3 | `R1 an HTTP 404 exits 4 with one line naming the URL and curl's exit code, and leaves nothing` (a local server answers 404, so `-f` is pinned) and `R11 a cmdline-tools/latest at another revision (23.0, 24.1, 2.0, 24.0.1) is refused with exit 6 and left as it was` (R3's check matches the whole line). The brief's R5 named no requirement of version 2 or 3 for this (corrected in version 3c, fact-check 5). Defects caught: "curl without -f", "any Pkg.Revision=2... counts as the tools", "R3 the revision matched as part of the line (no -x)". |
| break#13 | nit | not needed, D15 | A run killed with SIGKILL leaves its `.download.XXXXXX` folder inside the SDK folder only, and the next run is unaffected: a spec assumption, no code. |
| simplicity#1 | minor | breaks D16 | As spec#5. |
| simplicity#2 | minor | cut | `version-sources.sh`, `catalog-versions.py` and `sdk-manifest.py` are deleted (D-170); `version-sources.txt` names their commit a161025 and their paths. `lint.txt` measures the installer and the three test files. |
| simplicity#3 | minor | cut | `android-sdk.pre-simplify.sh` is deleted; it is `git show 0a19040:scripts/p001/android-sdk.sh`. |
| simplicity#4 | minor | cut, left to D-173 | One shared planted-defect runner is decision D-173's work; this pocket keeps its `mutations.py` until then. |
| simplicity#5 | nit | cut | One canary list, `scripts/test/p001-android-sdk.canaries.mjs`, imported by both test files. |
| simplicity#6 | nit | cut | As spec#10: the pin-copy test is deleted. |
| simplicity#7 | nit | cut | `counts.sh` and its `eval` are deleted; `counts.txt` named `git show c3f557c:evidence/P001-A.I/counts.sh`. Version 3c deletes `counts.txt` too (the third review, reproduce 1 and simplicity 3): `git show 4ff4671:evidence/P001-A.I/counts.txt`. |
| simplicity#8 | nit | cut | `simplify.txt` is deleted (D-177: its numbers go into the report line) and so is `shmetrics.sh`; `lint.txt` runs it from git (`git show 68c4767:evidence/P001-A.I/shmetrics.sh`) and says why it is used rather than shellmetrics. |
| reproduce#1 | minor | breaks D8 and CLAUDE.md section 9 (the report's suite numbers) | The map test that made the eighth failure (`scripts/test/p001-repo-map.test.mjs`) was removed in 847e166: at 78acc99 and at e6eec7a the harness layer has 85 tests and the same 7 failures, all inherited (`git show 4ff4671:evidence/P001-A.I/suite-before-harness.log` and `suite-after-harness.log`; version 3c's two logs, at 4ff4671 and 983f1b1, show the same 85 tests and 7 failures: `git show f75ebc2:evidence/P001-A.I/suite-before-harness.log` and `suite-after-harness.log`; version 3d's, at f75ebc2 and 23b3000, show them too: `git show 317cf0d:evidence/P001-A.I/suite-before-harness.log` and `suite-after-harness.log`; version 3e's two logs, at 317cf0d and 7721f90, show the same 7 failures among 85 and 86 tests, the new test being R11's pass side), and the report becomes one line per pocket, which gives the suite at both commits (D-177). (Retyped in version 3d under D-197: it was typed "gone by design".) (Corrected in version 3e: version 3d's two logs are no longer the files in this folder.) |
| reproduce#2 | minor | breaks D16 | As spec#5. |
| reproduce#3 | nit | breaks check 6 | `apk-sizes.txt` says the download sizes change by a few bytes with the debug signing key that each new build home creates, and gives them as about 15.37 MB and 1.23 MB. |

## The third review (version 3 at 4ff4671): 41 findings, answered by version 3c

The third independent review read version 3 at 4ff4671 in five lenses: spec 11 findings, break-it 8, reproduce 6,
simplicity 7, fact check 9. Each row: the finding, its severity, its type and what version 3c did, with the same
conventions as above. Requirement numbers are version 3c's (they keep version 3's). Code and tests: commit a5ce2eb;
red logs `evidence/redlogs/P001-A.I.r7.log` (the terms' line, the revision 2400) and `P001-A.I.r8.log` (a backslash in
the SDK's path); planted defects: 89 of 89 caught at 983f1b1 (`git show f75ebc2:evidence/P001-A.I/mutations.txt`);
version 3d's (`git show 317cf0d:evidence/P001-A.I/mutations.txt`) runs the same 89 among its 95, and version 3e's
`mutations.txt` runs them among its 117, three of them (R11's "a foreign folder deleted and replaced", "a foreign
folder moved aside without a word" and "the refusal exits 0") rewritten for `vacant()`. `integration-green.log` is now
version 3e's run (I1 green with the final code's script and test; version 3c's run: `git show
317cf0d:evidence/P001-A.I/integration-green.log`), which measured the same one entry in /tmp, `/tmp/hsperfdata_root`, a
folder with 0 entries. (Corrected in version 3e.)

Types: 28 breaks (each fixed with its test, its evidence or its text), 12 cut, 1 new requirement that no written rule
needs (not needed, D15). Version 3d retyped break#4, which said "rejected", under D-197.

| Finding | Severity | Type (D-172) | Resolution (test name or reason) |
|---|---|---|---|
| spec#0 | major | breaks R1 | The CLI shows its notice of the SDK terms on stderr, which R4 drops, so the install prints the link itself, before the CLI runs and only on a run that installs: `android-sdk: Android SDK terms of service and license agreement: https://developer.android.com/studio/terms` (1141c02). Red log r7; `R1 from zero, the tools and the pinned CLI are checked, unpacked and installed into the SDK, and the SDK terms' link is printed before the CLI runs`, and every test whose run installs compares that line in its whole output; I1's expected stdout holds it (green at the final code, `integration-green.log`). R1, R4 and the spec's assumption say the CLI prints its notice on stderr, the script drops that stream and prints the link itself, and the terms are accepted under decision D-161; D-161's text is amended through D-NEW-1 (proposals). Defects caught: "R1 the terms' link not printed", "R1 the terms' link printed on a no-op run too", "R1 the terms' link on stderr", "R1 the terms' link printed after the CLI ran", "R1 the terms' link changed". |
| spec#1 | minor | breaks R7 (spec text only) | Text only, no `-XX:-UsePerfData`: R7, `plan.md`, the script's header, the integration log's closing note, D-NEW-1 and the HANDOFF note say that the CLI's JVM creates `/tmp/hsperfdata_<user>` when it is missing and leaves it there, empty. Measured again at the final code: I1 in a private, empty /tmp left exactly one entry, `/tmp/hsperfdata_root`, a folder with 0 entries (`integration-green.log`). |
| spec#2 | minor | breaks R4 | `R8 a CLI that installs nothing makes the install exit 5, name what is missing and pass on the CLI's message` compares its whole stderr (the stub CLI's `Unpacking embedded installation...` line and its three `Package … not found.` lines), so anything else printed on that exit-5 path fails it; every other test compares its whole output too (break-it 2). Defects caught: "the JVM options on stderr when the CLI installs nothing (spec 2)", "a token on stderr when the CLI installs nothing (reproduce 0)". |
| spec#3 | minor | breaks R7 | Every run's TMPDIR is a folder that does not exist (`run()` in the unit tests), so a download folder made in TMPDIR fails the run. Defect caught: "the download folder in TMPDIR (spec 3)", by 11 tests. (Corrected in version 3d, the re-review's spec 0 and reproduce 0: the missing TMPDIR catches only a download folder in TMPDIR. Since version 3d the R2 and R7 tests also compare the times of the folder that holds the SDK folder and of HOME, and every path under HOME (`outside()`), before and after the run, so anything made beside the SDK folder or in HOME fails them, even when it is removed again: the fourth table, spec 0.) (Corrected in version 3e: since version 3e every run of the unit tests compares `outside()`, inside `run()`, except the one whose SDK folder is made in HOME, whose test checks HOME's entries instead: the fifth table, spec conformance 0.) |
| spec#4 | minor | breaks R2 | `R2 on a complete SDK a second run prints one line, runs the CLI zero times and writes nothing` also compares the SDK folder's own time, which an entry made and removed changes. Defect caught: "the download folder made before the no-op check (spec 4)". |
| spec#5 | minor | breaks R4 | I1 splits each value at whitespace and `:` `/` `@` `=` `,` `;` and looks for every part of 8 or more characters, after taking the SDK's own path out of the output. A probe (not committed) with the reviewer's example values, JAVA_TOOL_OPTIONS with proxy options and HTTPS_PROXY with a user, and an output naming the host and the user: version 3's check finds no leak, version 3c's finds both variables. I1 green at the final code (`integration-green.log`). |
| spec#6 | minor | breaks D16 | `lint.txt` counts code lines on formatted copies (prettier `--print-width 100`, shfmt `-i 2`) and gives the total and the highest complexity, at 4ff4671, at green (5af5f82) and after the simplify pass (e996f5d, a5ce2eb), with a line saying what was tried for cuts under 2 times (version 3c's: `git show f75ebc2:evidence/P001-A.I/lint.txt`; version 3d's, `git show 317cf0d:evidence/P001-A.I/lint.txt`, and version 3e's `lint.txt` do the same for their rounds). The report line names the commits of each number (proposals). (Corrected in version 3e: version 3d's report line gave lines of code only, without the total or the highest complexity (the re-review of version 3d, fact check 0); version 3e's line gives code lines, the total and the highest complexity, with the commits of each number.) |
| spec#7 | minor | cut | `evidence/redlogs/P001-A.I.r6.json` and `.r6.log` are deleted (835407e) and D-NEW-2 is dropped; T051, the spec and the plan cite `mutations.txt`, where the tighter exit-1 test catches "R4 exit 1 prints a token". `node scripts/gate.mjs check`: gate_ok true with 14 red logs after the deletion, 16 with r7 and r8. |
| spec#8 | nit | breaks R3, R11 | Test first (red log r7): R11 adds 2400, `R11 a cmdline-tools/latest at another revision (23.0, 24.1, 2.0, 24.0.1, 2400) is refused with exit 6 and left as it was`; the script compares the line as text with `grep -qsxF` (1141c02). Defect caught: "the revision matched as a pattern, no -F (spec 8)". |
| spec#9 | nit | breaks CLAUDE.md:478 (public repository) | `integration-green.log` is new (run at 983f1b1): it names no root of the scratch folders and no session log file, and every scratch path is written `<scratch>`. Before each commit, the staged files are searched for that root too. |
| spec#10 | nit | breaks R1 (spec, Tests) | `R1 with neither HOME nor ANDROID_HOME set it exits 1 and says so` runs a copy in the fixture folder (`copy(fx, {})`) and compares bash's line with that copy's path; R9 and R11 run copies too, so all 15 tests run a copy. (Corrected in version 3d, the re-review's break-it 2: the copy fixes the script's path, not the SDK folder; a defect such as `${HOME:-}` would still make the exit-1 test compute `/android-sdk`; the `.invalid` URLs and the canary proxy keep every copy off the network. Since version 3d every copy's download URLs point at a `.invalid` host unless the test points them elsewhere: one object, `NOWHERE`.) (Corrected in version 3e: version 3e has 16 tests, and all 16 run a copy.) |
| break#0 | blocker | breaks R1, R2, R3 | Test first: the fixture folder's name holds a backslash (red log r8: 10 of 15 tests fail on assertions against 1141c02); both sums read the file on standard input, so its name never reaches the sum's text (5af5f82). Every test runs in that folder. Defects caught: "the CLI's sum read with its file name (break-it 0)", "a download's sum read with its file name (break-it 0)". |
| break#1 | blocker | breaks R1 | As spec#0. The link is a line of its own rather than part of the installing line, as the orchestrator ruled. |
| break#2 | major | breaks R4 | Every test compares the whole stdout and stderr of each of its runs (red log r7), so any part of a value, in any case, fails the test; `R4 every test compares the whole output of its runs (exits 0 to 6), and a download through a proxy with a user and a password fails with only the script's own lines` keeps the one path no other test runs. The canaries' header no longer says every part of a value says canary. Defects caught: the reviewer's P1, P2, P4, P5, P7 and P8. |
| break#3 | major | breaks CLAUDE.md:478 (public repository) | As spec#9. |
| break#4 | minor | new requirement: not needed, D15 | No written rule asks a network call to end in bounded time: CLAUDE.md section 4 asks for tests that try to break each promise with "a lost connection", and `R1 an HTTP 404 or a lost connection exits 4 with one line naming the URL and curl's exit code, and leaves nothing` does (the local server sends 10 of 1000 bytes and closes the connection: exit 4, curl exit 18; defect caught: "R1 a connection closed mid-download (curl exit 18) not a failed download"). A stalled connection (open, silent) is not ended by the script: a spec assumption, and an open issue in the report line's proposal. (Retyped in version 3d under D-197: it was typed "rejected: not needed, D15".) |
| break#5 | minor | breaks R1 | `R1 a download whose SHA-1 does not match is refused before anything is unpacked: unzip never runs` puts a recording `unzip` first on PATH and asserts it never ran. Defect caught: "the archive unpacked before its checksum is compared (break-it 5, P6)". |
| break#6 | minor | cut | As spec#7. |
| break#7 | nit | breaks D16 | The report line gives the total and the highest complexity, and the commits of each number (proposals). (Corrected in version 3e: version 3d's line gave lines of code only (the re-review of version 3d, fact check 0); version 3e's gives the total and the highest complexity again, with the commits of each number.) |
| reproduce#0 | major | breaks R4 | As spec#2. |
| reproduce#1 | minor | cut | `counts.txt` is deleted (835407e; D-170, D-177). D-158 cites the two greps on `evidence/P001-A.I/spike-project/gradle/verification-metadata.xml` instead (442 components, 754 SHA-256; D-NEW-1 in the proposals); `plan.md` and this file's simplicity#7 row say so. |
| reproduce#2 | minor | breaks CLAUDE.md:478 (public repository) | As spec#9. |
| reproduce#3 | minor | breaks D8, D16 | As break#7: each number of the report line names its commits. (Corrected in version 3e, as break#7.) |
| reproduce#4 | nit | breaks the brief's hard rule 14 (exact text) | The proposals quote the start of each HANDOFF line to replace, as they stand on tribe at bab9f46: ``- `P001-A.I` version 3`` (after two spaces), `2. Finish A version 4` and `- Android:`. |
| reproduce#5 | nit | cut | As spec#7. |
| simplicity#0 | minor | cut | curl's `--retry 3` is deleted (e996f5d), and so is its copy in `mutations.py`'s CURL text. The third review measured the R4 test at 7.26 s of the file's 10.17 s at 4ff4671; at a5ce2eb's code it takes 25 ms of 2.9 s (`unit-green-isolated.log`). |
| simplicity#1 | minor | cut | (1) The R4 test keeps only the canary-proxy path (r7). (2) One async `run()` instead of `env()`, `run()` and `runAsync()` (e996f5d); it kills bash and closes the pipes at its timeout, as spawnSync did (a5ce2eb). (3) `tree()` and `calls()` have no branch. (4) R1 from zero drops the two assertions its exact output implies. (5) R9 and R11 run a plain copy. `lint.txt` says what was tried for the cut under 2 times (version 3c's: `git show f75ebc2:evidence/P001-A.I/lint.txt`). Variant B was not taken whole: its check of every run's output for "canary" gives way to the whole-output comparisons of break-it 2. |
| simplicity#2 | minor | cut | As spec#7. |
| simplicity#3 | minor | cut | As reproduce#1. |
| simplicity#4 | nit | cut | D-NEW-1 becomes amendment lines ("Amended by D-NEW-1: …") for D-161, D-162, D-170 and D-158, with one short entry that records why; no options list (proposals). (Corrected in version 3e: since version 3d, D-NEW-1 also records the one choice that changes, D-170's, with Options, Choice and Undo lines (the fourth table, spec 2), so it has an options list; the re-review of version 3d, fact check 2.) |
| simplicity#5 | nit | cut | The HANDOFF Android line no longer repeats zip and Node 24; its note on the JVM's performance-data folder stays, in one clause, as ruled for spec#1 (proposals). |
| simplicity#6 | nit | cut | Every defect in `mutations.py` is a plain string found once; `plant()` has no branch (ruff C901 at 1 passes, `lint.txt`) and the list is `list[tuple[str, str, str]]`. |
| fact-check#0 | minor | breaks R7 (spec text only) | As spec#1; the script's header says it too (1141c02). |
| fact-check#1 | minor | breaks CLAUDE.md:478 (public repository) | As spec#9. |
| fact-check#2 | minor | breaks check 6 | The break#11 row above says that killing the whole process group on timeout is D-191's plan for `progress.py` version 4, being built, not what today's tools do, and that a child that never exits kept version 3's test file alive (the third review's probe). Version 3c's `run()` closes the pipes at its timeout, so such a child no longer holds the test file (measured, same row). |
| fact-check#3 | minor | cut | As spec#7. |
| fact-check#4 | nit | breaks check 6 | Version 3's I1 looked for every line of 8 or more characters of every value; the break#1 row says so. Version 3c's I1 looks for every part of 8 or more characters (spec#5), and the spec and plan say that. |
| fact-check#5 | nit | breaks check 6 | The five statements are corrected in the rows above: break#1 (the three banners), spec#1 (a `.curlrc` on the R4 test's five paths), break#8 (14 of the 15 tests), break#10 (never writes to a relative path) and break#12 (R5 named no requirement). |
| fact-check#6 | nit | breaks D8 | As break#7. (Corrected in version 3e, as break#7.) |
| fact-check#7 | nit | breaks the brief's hard rule 14 (exact text) | As reproduce#4. |
| fact-check#8 | nit | breaks D-172 | The three rows typed "breaks test safety" are retyped: break#8 breaks R1 and break#10 breaks R7, each change stays; break#11 is not needed (D15), and its change stays as protection the tests already had. |

## The re-review of version 3c (at f75ebc2): 13 findings, answered by version 3d

The re-review read version 3c at f75ebc2 in four lenses: spec conformance 3 findings, break it 4, reproduce 3, fact
check 3; 3 major and 10 minor, each typed "breaks" by the reviewer. Each row: the lens, the finding's index in that lens
(from 0, as the re-review numbers them), its type, the answer and the commits that hold it. Requirement numbers are
version 3d's (they keep version 3c's). Script: 195f0b0 (the R11 guard; 3fc6723 and 76a47dd change only its header
comment); tests: 20686c3 (4fa9232, for ruling 1, and 23b3000 change only comments; ea520b1 only R11's name, which now
names its two new cases, and the rows above give its earlier names); red log `evidence/redlogs/P001-A.I.r9.log`; planted
defects: `mutations.txt`, 95 of 95 caught by version 3d's test file and 89 of 95 by version 3c's (the 6 new ones pass
all of version 3c's tests). "Proposals": the text handed to the orchestrator for `plan/02-decision-register.md`,
`reports/P001-A.md` and `HANDOFF.md`, which this branch does not change. "This commit": the commit that last changed
this table, with `mutations.txt`, `lint.txt`, `r2-r7-stability.log` and `suite-after-harness.log`: 317cf0d. (Corrected
in version 3e: version 3e replaced those files, and `r2-r7-stability.log` with `stability.log`; version 3d's are at
`git show 317cf0d:evidence/P001-A.I/<file>`.)

Types: 13 breaks. 4 are fixed in the tests or the script (spec 0, reproduce 0, break it 1 and 2), 3 in text of this
branch (break it 0, reproduce 1, fact check 1) and 6 in the proposals (spec 1 and 2, break it 3, reproduce 2, fact check
0 and 2).

| Lens | Index | Type (D-172) | Answer | Commit |
|---|---|---|---|---|
| spec | 0 | breaks R7, R2, R10 (their tests) | Tests only, so no red log (the orchestrator's ruling 1). The R2 and R7 tests build the copy first, then take `outside()`: the times of the folder that holds the SDK folder and of HOME, and every path under HOME; they compare it after the run, so anything made beside the SDK folder or in HOME fails them, even when it is removed again. Defects "a lock file beside the SDK folder (spec 0)" (failing R2 and R7), "a download folder in HOME, removed at exit (spec 0, reproduce 0)" and "a download folder beside the SDK folder, removed at exit (spec 0, reproduce 0)" (failing R7): each SURVIVED version 3c's test file and is CAUGHT by version 3d's (`mutations.txt`, runs 2 and 1). R2 and R7 passed 20 of 20 runs each, and each planted write failed the tests that catch it in 20 of 20 runs (the lock file R2 and R7, each download folder R7; `r2-r7-stability.log`). The spec's Tests paragraph, `run()`'s comment in the test file and the spec#3 row above say what is checked: a missing TMPDIR catches a download folder in TMPDIR; `outside()` catches anything made beside the SDK folder or in HOME, even when it is removed again. (Corrected in version 3e: `r2-r7-stability.log` is replaced by `stability.log`, and version 3d's runs are at `git show 317cf0d:evidence/P001-A.I/r2-r7-stability.log`. The runs of these two tests download nothing, so a write made only while downloading or unpacking still passed: since version 3e every run compares `outside()`, the fifth table, spec conformance 0.) | 23ec4b5 (tests, spec), 6989ee2 (planted defects), 4fa9232 (`run()`'s comment), this commit |
| spec | 1 | breaks CLAUDE.md section 9 (the unit summary) | The P001-A.I block for `reports/P001-A.md` opens with its summary of 5 lines, whose 5th is "- **Next:** the focused re-review of version 3d, the merge, then T048 after PROG version 4 and `mark P001-A.I done`."; the Net bullet is gone; the 160-character line comes after the summary. | proposals |
| spec | 2 | breaks CLAUDE.md section 8 (a changed choice recorded without its options) | D-NEW-1's Status names the one choice that changes, D-170's "Keep the SDK manifest check that D-161 cites", and records it: Options (keep `sdk-manifest.py` in `evidence/`, or keep only its output, `version-sources.txt`, commit a161025, and let git hold the tool), Choice (the second, under D-170's first Choice line), Undo (`git show a161025:evidence/P001-A.I/sdk-manifest.py`). "There is nothing to choose between" is gone. | proposals |
| break it | 0 | breaks R7 (spec text only) | Text only, no code (ruling 2): R7, `plan.md`, the script's header and D-NEW-1's amendment of D-161 name both things the CLI writes outside the SDK folder: its JVM's `/tmp/hsperfdata_<user>`, and its repository-index files `repo-index<digits>.tmp` and `repo-index<digits>.tmp.part` in `java.io.tmpdir` (`/tmp` unless `-Djava.io.tmpdir` is set; TMPDIR does not move it), which it removes before it exits; that folder must be writable, otherwise the install exits 5. "Has one exception" becomes two. The script's two changes for it (3fc6723, 76a47dd) are comments, which change no behaviour, so they have no red log. | 23ec4b5 (spec, plan), 3fc6723 and 76a47dd (header); proposals |
| break it | 1 | breaks R11 | Test first, red log r9 (against version 3c's script, 14 of 15 tests pass; R11 fails on both new cases: exit 1 after "downloading", bash's error on stderr, one curl call each). `R11 a cmdline-tools/latest at another revision (23.0, 24.1, 2.0, 24.0.1, 2400) or a link to nowhere, or a file named cmdline-tools, is refused with exit 6 before any download and left as it was` (its name since ea520b1) adds a link to nowhere at `cmdline-tools/latest` and a file named `cmdline-tools`, with a recording `curl` first on PATH; each case compares the exit code, the whole stdout (the script's refusal line) and stderr, the whole SDK folder and the calls (no download). The guard: `{ [ ! -e "$TOOLS" ] && [ ! -L "$TOOLS" ] && [ ! -f "$SDK/cmdline-tools" ]; } \|\|` before the refusal (the reviewer's `-L`, and the smallest addition for the file). Defects "R11 a link to nowhere at cmdline-tools/latest passes the guard (break-it 1)", "R11 a file named cmdline-tools passes the guard (break-it 1)" and "R11 the archive fetched, then refused (break-it 1)": each SURVIVED version 3c's test file and is CAUGHT by version 3d's. (Corrected in version 3e: the guard is now `vacant()` with the pre-flight checks, and the test is `R11 anything in the way is refused with exit 6 before any download and left as it was: …`, with its pass side `R11 an empty cmdline-tools folder, or a link to a folder, is used as it is: the install puts latest in it`: the fifth table, break it 0 and 1. The three defects are rewritten for `vacant()` and still CAUGHT.) | 23ec4b5 (test, red log r9), 195f0b0 (guard), 5091c0a and 20686c3 (simplify pass), 6989ee2 (planted defects), ea520b1 (R11 in the spec and the test's name), 23b3000 (its comment) |
| break it | 2 | breaks check 6 (the spec#10 row) and the spec's Tests paragraph | `copy()` starts from one object, `NOWHERE`, which the R4 test also reads, so the exit-1, R9 and R11 copies get `.invalid` download URLs, as the Tests paragraph says, with no new line in those tests. The spec#10 row above is corrected. No planted defect tells the two test files apart here: a download on those paths fails their whole-output comparisons either way; the `.invalid` URLs keep a defect that also bypasses the proxy off the network. | 23ec4b5, 23b3000 (`NOWHERE`'s comment), this commit |
| break it | 3 | breaks CLAUDE.md section 9 (the line and the summary) | As spec 1. The line names what changed, the tests file and red log r9, the harness layer at both commits (78 of 85), the simplify pass and the net lines; each summary bullet names its evidence files. | proposals |
| reproduce | 0 | breaks R7 | As spec 0, the same defect: the plants in HOME and beside the SDK folder are this finding's. | as spec 0 |
| reproduce | 1 | breaks check 6 | The canaries' header says "the integration test looks for every part of 8 or more characters of the real values of the same names". | 23ec4b5 |
| reproduce | 2 | breaks CLAUDE.md section 9 (the unit summary) | As spec 1. | proposals |
| fact check | 0 | breaks CLAUDE.md section 9 and D-177 | As spec 1 and break it 3. | proposals |
| fact check | 1 | breaks check 6 | The second review's break#6 row ends with the reviewer's correction note, and this file's header lists spec 2 and break-it 2 among the rows version 3c corrected. | this commit |
| fact check | 2 | breaks the brief's hard rule 14 (exact text) | The proposals say "tribe at the hash at merge time (479408d when this was written)" and put the new entry after the register's last entry (D-197 when this was written: tribe added D-197 after the orchestrator's ruling, which named D-196); they quote text, never line numbers, and each quoted anchor was checked with `git show tribe:<file>` at 479408d. | proposals |

## The re-review of version 3d (at 317cf0d): 8 findings, answered by version 3e

The re-review read version 3d at 317cf0d in four lenses: spec conformance 3 findings, break it 2, reproduce 0, fact
check 3; 1 major and 7 minor, each typed "breaks" by the reviewer. Each row: the lens, the finding's index in that lens
(from 0), its type, the answer and the commits that hold it. Requirement numbers are version 3e's (they keep version
3d's). Script: bd3e0a7 (`vacant()` and the pre-flight checks); tests: 83fee94 (the tests first), de08ff0 (the simplify
pass) and 7721f90 (R11's `cmdline-tools/latest` cases get their launcher back: the last section below; the final code);
red log `evidence/redlogs/P001-A.I.r10.log`; planted defects: `mutations.txt`, 117 of 117 caught at 7721f90 (run 1),
and the 6 of them that apply to version 3d's script each pass all 15 of version 3d's tests (run 2). "Proposals": the
text handed to the orchestrator for `plan/02-decision-register.md`, `reports/P001-A.md` and `HANDOFF.md`, which this
branch does not change. "This commit": the commit that last changed this table, with `mutations.txt`, `lint.txt`,
`stability.log`, `integration-green.log` and `suite-after-harness.log` (`suite-before-harness.log`, at 317cf0d, is in
83fee94).

Types: 8 breaks. 5 are fixed in the tests or the script (spec conformance 0 and 2, break it 0 and 1, fact check 1), 2
in the proposals (spec conformance 1; fact check 0, with four rows of this file) and 1 in this file (fact check 2).

| Lens | Index | Type (D-172) | Answer | Commit |
|---|---|---|---|---|
| spec conformance | 0 | breaks R7 (its tests) | Tests only, so no red log (ruling 1). `run()` takes `outside()` before every run and compares it after, so every run that reaches a download or an unpack is checked, and every other run too; the one exception, the run whose SDK folder is made in HOME, is listed below with its reason. Every fixture now holds an empty SDK folder, so that no run has to make one in the folder that `outside()` watches (R9 removes it, so that a run that made one would show). Defects "a download folder in HOME while downloading, removed", "a download folder beside the SDK folder while downloading, removed", "a file in HOME while unpacking, removed" and "a file beside the SDK folder while unpacking, removed", each made and removed within the curl step or the unzip step only: each passes all 15 of version 3d's tests (run 2) and is CAUGHT at 7721f90 (run 1: 8, 8, 4 and 4 tests fail). The unit test file passed 20 of 20 runs, and each of the four writes failed the same tests in 20 of 20 runs (`stability.log`). | 83fee94 (tests, spec), 57d84e4 (planted defects), this commit |
| spec conformance | 1 | breaks D15, D16 (the report line gives code lines and complexity at both commits) | The report line for `reports/P001-A.md` gives the simplify pass's numbers with their complexity again, as version 3c's did: code lines, total complexity and the highest function, before and after, for the script and the unit tests, with the commits (bd3e0a7→7721f90: script 70→70 LOC, cx 22→22, max 10→10; tests 488→488 LOC, cx 77→77, max 6→6). | proposals |
| spec conformance | 2 | breaks R11 (its tests: the passing side) | Tests only. `R11 an empty cmdline-tools folder, or a link to a folder, is used as it is: the install puts latest in it`: on an SDK whose `cmdline-tools` is an empty folder, or a link to a folder, the install runs to the end (exit 0, the whole output of an install from zero, the CLI's line on stderr), and the link is still a link. Defects "R11 -e: every existing cmdline-tools refused, a folder too" and "R11 a link to a folder refused" are CAUGHT (run 1); the first passes all 15 of version 3d's tests (run 2). Both sides of every guard are listed below. | 83fee94, 57d84e4 |
| break it | 0 | breaks R11 | Test first, red log r10: against version 3d's script, 15 of 16 tests pass and R11's refusal test fails on its 16 new cases (a regular file, a link to nowhere or a FIFO as the SDK folder, `cmdline-tools`, `.android` or `.android/bin`; a folder, a link to a folder, a link to nowhere or a FIFO at `.android/bin/android-cli`), while its 6 `cmdline-tools/latest` cases pass. R11 now refuses anything in the way that is not what the install puts there, before any download: `vacant()` refuses anything at a path, a link to nowhere included, and leaves it as it is; the pre-flight lines call it, before anything is made, for the SDK folder, `cmdline-tools`, `.android` and `.android/bin` when they are not folders, and for `.android/bin/android-cli` when it is not a regular file; the tools step calls it for `cmdline-tools/latest` after `flock` and after `mktemp -d` has made the run's `.download.XXXXXX` folder in the SDK folder, which the EXIT trap removes before the run ends, so that refusal leaves the entries of the SDK folder as they were (its time changes). (Corrected in version 3f: this cell said every refusal came before anything is made, which holds only for the pre-flight lines; the re-review of version 3e, fact check a 0.) The line names the path and what it is not, e.g. `android-sdk: <sdk>/cmdline-tools is not a folder; move it away, then run again`. `R11 anything in the way is refused with exit 6 before any download and left as it was: …` runs 22 cases with a recording `curl`, each compared whole: exit 6, the line, empty stderr, the folder that holds the thing unchanged, no call to `curl`. Defect "R11 the old -f form: only a regular file named cmdline-tools refused" (version 3d's guard) is CAUGHT, and so are the other R11 defects of version 3e's checks (`mutations.txt`). | 83fee94 (tests, red log r10), bd3e0a7 (`vacant()`), 57d84e4 |
| break it | 1 | breaks R11 (its tests: the passing side) | As spec conformance 2. The `-e` slip is the defect "R11 -e: every existing cmdline-tools refused, a folder too": it passes all 15 of version 3d's tests (run 2), and at 7721f90 it fails 8 tests, R11's pass test among them (run 1). | 83fee94, 57d84e4 |
| fact check | 0 | breaks D15, D16 (the report line's numbers) and check 6 (four rows said the line gave them) | As spec conformance 1 for the line. The four rows that said the report line gives the total and the highest complexity (the third table's spec#6, break#7, reproduce#3 and fact-check#6) now say that version 3d's line did not, and that version 3e's does. | proposals, this commit |
| fact check | 1 | breaks R11 and the exit table (exit 1 after the download, on a path the table does not give exit 1) | Fixed with break it 0: a link to nowhere, a FIFO or a regular file named `cmdline-tools` now ends with exit 6 and the refusal line, before any download. The proposals' open issues no longer say "No rule names that case (D15)". Every command after the guards that can end a run is listed below with its exit; the exits that are not in the table come from causes outside the script's control (the file system refuses a write, the caller closes stdout, the process is killed), and the spec's Assumptions say so. | 83fee94, bd3e0a7, proposals, this commit |
| fact check | 2 | breaks check 6 (simplicity#4 contradicts spec 2 of the fourth table) | The third table's simplicity#4 row ends with a correction: since version 3d, D-NEW-1 records D-170's changed choice with Options, Choice and Undo lines. This file was read whole, and the rows that later rounds made untrue end with "(Corrected in version 3e …)": the second table's header, spec#12 and reproduce#1; the third table's header, spec#3, spec#6, spec#10, break#7, reproduce#3, simplicity#4 and fact-check#6; the fourth table's header, spec 0 and break it 1. | this commit |

### Which runs compare `outside()` (ruling 1)

`outside()` is the time of the folder that holds the SDK folder, the time of HOME and every path under HOME. `run()`
takes it before each run and compares it after, unless the SDK folder is directly in HOME. Every test that runs the
script, with what its runs reach:

1. `R1 from zero, …`: an install from zero (both downloads and the unpack): compared.
2. `R1 a download whose SHA-1 does not match …`: a download, refused before the unpack: compared.
3. `R1 a CLI whose SHA-256 does not match …`: both downloads and the unpack: compared.
4. `R1 an HTTP 404 or a lost connection …`: two failed downloads: compared, each run.
5. `R1 with ANDROID_HOME unset the SDK is $HOME/android-sdk, made and installed from zero, and HOME holds nothing else`:
   an install from zero into `$HOME/android-sdk`: not compared, because this run makes the SDK folder in HOME, so HOME's
   time and paths change by design. The test checks instead that HOME then holds only its `.curlrc` and `android-sdk`.
   A write made in HOME and removed again during this run would not show here; the same download and unpack steps run
   with `outside()` compared in tests 1, 3, 14 and 16, and the four planted writes fail them (`mutations.txt`).
6. `R1 with neither HOME nor ANDROID_HOME set it exits 1 and says so; with ANDROID_HOME set it needs no HOME`: two runs,
   no download (exit 1; then a no-op with HOME unset): compared, each run (the fixture's HOME folder is there, but the
   run is not told about it).
7. `R2 …`: a no-op: compared, and so are the SDK folder's own time and every path in it.
8. `R3 …`: three runs (the CLI fetched again; two CLI runs): compared, each run.
9. `R4 …`: a download through the canary proxy, which fails: compared.
10. `R7 …`: a CLI run, no download: compared.
11. `R8 a CLI that installs nothing …` and 12. `R8 a CLI that exits non-zero …`: a CLI run each: compared.
13. `R9 …`: ten runs, each refused with the usage line: compared, each run.
14. `R10 …`: two runs racing, one of them an install from zero: compared, each run.
15. `R11 anything in the way …`: 22 runs, each refused before any download: compared, each run.
16. `R11 an empty cmdline-tools folder, or a link to a folder, …`: two installs from zero: compared, each run.
17. I1 (`scripts/test/p001-android-sdk.integration.mjs`, opt-in, Google's servers): two runs (from zero, then a no-op):
    not `outside()`, because its first run makes the SDK folder, so the time of the folder that holds it changes by
    design. It checks that the caller's HOME is still empty after the install, and the closing note of
    `integration-green.log` counts the entries left in /tmp, java.io.tmpdir, user.home, TMPDIR, HOME and
    GRADLE_USER_HOME.

### Both sides of every guard (ruling 3)

Lines are `scripts/p001/android-sdk.sh` at 7721f90 (the script as at bd3e0a7). Tests are named by the start of their
names. New in version 3e on the passing side: the HOME check with ANDROID_HOME set and HOME unset (test 6's second
run), the SDK folder made when it is missing (test 5) and R11's pass test (test 16).

| Guard | Where it refuses (or acts) | Where it lets the run go on |
|---|---|---|
| :14 no argument, else the usage line and exit 2 | R9 (five argument lists, with and without HOME and ANDROID_HOME) | every other test (no argument); defect "R9 no argument refused and one accepted" |
| :15 HOME is needed only when ANDROID_HOME is unset, else exit 1 | R1 with neither HOME nor ANDROID_HOME set (first run) | its second run (ANDROID_HOME set, HOME unset: "already installed"); R1 with ANDROID_HOME unset (HOME set); defects "R1 HOME needed even with ANDROID_HOME set", "R1 ANDROID_HOME needed" |
| :43 the SDK folder, `cmdline-tools`, `.android` and `.android/bin` must be folders or absent, else exit 6 | R11 anything in the way (a regular file, a link to nowhere, a FIFO, at each of the four) | folders: every test that starts from `installed()` (R2, R3, R7, R8, R1 exit 1's second run); absent: R1 from zero and every install from zero; a link to a folder: R11's pass test (`cmdline-tools`); defects "R11 a link to a folder refused", "R11 a regular file counts as a folder (-e for -d)" and one per path |
| :44 `.android/bin/android-cli` must be a regular file or absent, else exit 6 | R11 anything in the way (a folder, a link to a folder, a link to nowhere, a FIFO) | a regular file: R2, R7, R8; a regular file with other bytes, replaced: R3; absent: R1 from zero; defects "R11 android-cli not checked", "R11 anything at android-cli counts (-e for -f)" |
| :28-29 `vacant()`: anything at the path, a link to nowhere included, refused | R11 anything in the way (all 22 cases) | absent paths: R1 from zero; defects "R11 a FIFO or a regular file passes (vacant sees only links)", "R11 a link to nowhere at cmdline-tools/latest passes the guard" |
| :45 the SDK folder made when it is missing | R1 with ANDROID_HOME unset (made) | every other install (already there); defect "R1 the SDK folder not made when it is missing" |
| :46 the lock: a second run waits | R10 (the second run waits, then finds the SDK installed) | every single run (no wait); defects "a lock that does not wait", "R10 no lock" |
| :48 nothing missing: "already installed", exit 0 | R2, R10's second run, R1 exit 1's second run | R1 from zero and every run that installs |
| :50 the tools fetched only when `cmdline-tools;latest` is missing | R1 from zero, R11's pass test (fetched) | R3, R7, R8 (tools in place: their whole stdout has no download of the tools) |
| :51 anything at `cmdline-tools/latest`, when the tools are to be installed, refused with exit 6 | R11 (latest at 23.0, 24.1, 2.0, 24.0.1, 2400, or a link to nowhere) | R1 from zero (absent), R11's pass test (an empty `cmdline-tools`); defect "R11 cmdline-tools/latest not checked" |
| :38 a failed download, exit 4 | R1 an HTTP 404 or a lost connection, R4 | every install from zero; defect "curl without -f" |
| :40 a checksum that does not match, exit 3 | R1 SHA-1, R1 SHA-256 | every install from zero |
| :56 the CLI fetched only when it is missing or has other bytes | R1 from zero, R3 (other bytes) | R7, R8 (the CLI in place: not fetched) |
| :65-67 the CLI exits non-zero, exit 5 | R8 a CLI that exits non-zero | R1 from zero, R3, R7 |
| :69 something still missing after the CLI, exit 5 | R8 a CLI that installs nothing | R1 from zero, R3, R7 |
| :32 in `missing()`: the tools count only when source.properties says exactly `Pkg.Revision=24.0` | R11's latest cases (counted missing, so refused), R1 from zero (absent) | R2, R7, R8 (24.0: not fetched); defects "R3 any executable bin/android counts as the tools", "R3 the revision matched as part of the line (no -x)" |
| :33 in `missing()`: the CLI counts only with the pinned SHA-256 | R3 (other bytes), R1 from zero (absent) | R2, R7, R8; defect "R3 any CLI file counts (no SHA-256 check)" |
| :34 in `missing()`: a package counts only when its package.xml names it | R3 (empty, another package), R7 (absent) | R2; defect "R3 the packages not checked" |

### The commands that can end a run after the guards (ruling 4)

Under `set -e`, a command that fails ends the run with its own exit code. Each command after the guards, at 7721f90:

| Line | Command | Ends the run when | Exit | In the exit table |
|---|---|---|---|---|
| :43-44, :51 | `vacant` | something is in the way (R11) | 6 | yes |
| :45 | `mkdir -p "$SDK"` | a folder above the SDK folder is not a folder (measured: exit 1, `mkdir: cannot create directory '…': Not a directory`), or the file system refuses: no permission, read-only, no space | 1, mkdir's message | no: the caller's file system, outside the script's control |
| :46 | `exec 9< "$SDK"` | the SDK folder cannot be read (no permission) | 1, bash's message | no: outside the script's control |
| :46 | `flock 9` | the file system has no locks, or a signal | flock's code | no: outside the script's control |
| :47, :68 | `todo="$(missing)"` | never: each check in `missing()` ends with `\|\| echo`, so it returns 0 (a FIFO at a file it reads makes it wait instead: an open issue in the proposals) | none | none |
| :48 | the no-op line | nothing is missing | 0 | yes |
| :49 | `mktemp -d "$SDK/.download.XXXXXX"` | no permission or no space in the SDK folder | 1, mktemp's message | no: outside the script's control |
| :38 | `curl` | the download fails | 4 | yes |
| :39 | `"$2sum" < "$work/$4" \| cut …` | its own download cannot be read (an I/O error, or another process removed it) | 1 | no: outside the script's control |
| :40 | the checksum line | the sum does not match | 3 | yes |
| :53 | `unzip -q` | no space or an I/O error (the archive is the pinned one, checked at :40) | unzip's code | no: outside the script's control |
| :54 | `mkdir -p "$SDK/cmdline-tools"; mv …` | no permission or no space (after :43 and :51, `cmdline-tools` is absent, a folder or a link to one, and `latest` is absent) | 1 | no: outside the script's control |
| :58 | `install -D -m 755 …` | no permission or no space (after :43-44, `.android` and `.android/bin` are absent or folders, and `android-cli` is absent or a regular file) | 1 | no: outside the script's control |
| :65-67 | the CLI | it exits non-zero | 5 | yes |
| :69 | the after-check | something is still missing | 5 | yes |
| :27 (each `say`) | `echo` | the caller has closed stdout | 141 (SIGPIPE) or 1 | no: the caller's doing |
| the EXIT trap | `rm -rf "$work"` | it fails (no permission or an I/O error in the script's own download folder): bash then exits 1 whatever the exit was (measured with bash 5.2.21: `bash -c 'set -e; trap false EXIT; exit 3'` exits 1) | 1 | no: outside the script's control |
| any line | a signal (SIGINT, SIGTERM, SIGKILL) | the process is killed | 128 + the signal | no: outside the script's control; a run killed with SIGKILL leaves its download folder inside the SDK folder (an assumption since version 3) |

What version 3d did on the paths R11 now refuses, measured with a throwaway probe (not committed) on 317cf0d's script
and on 7721f90's, each on a fixture SDK served from local files: a regular file, a link to nowhere or a FIFO as the SDK
folder ended with exit 1 at `mkdir -p "$SDK"` ("File exists"); a link to nowhere or a FIFO as `cmdline-tools` with exit
1 after the download, at `mkdir -p "$SDK/cmdline-tools"`; a regular file or a link to nowhere as `.android` or
`.android/bin` with exit 1 after both downloads, at `install -D`; a folder or a link to a folder at `android-cli` with
exit 5 after the CLI's launcher ran; a FIFO at `android-cli` never ended (stopped after 20 s); a regular file named
`cmdline-tools` with exit 6, but the line named `cmdline-tools/latest`; a link to nowhere at `android-cli` was replaced
(exit 0). At 7721f90 each of these ends with exit 6 and the line that names the path, before any download. Both
versions: an empty `cmdline-tools` folder, or a link to a folder, installs (exit 0); a link to a regular file at
`android-cli`, or one with other bytes, is replaced (exit 0, R3; version 3f refuses the link with exit 6: the sixth table); a regular file named `platforms` makes the CLI fail
(exit 5); a FIFO at `cmdline-tools/latest/source.properties` or at a package's package.xml makes the run wait forever
(7721f90: stopped after 20 s; the open issue above).

### Found in this round by the planted-defect run, not by the re-review

The first planted-defect run of version 3e, at 57d84e4, caught 116 of 117: "R3 any executable bin/android counts as
the tools" passed all 16 tests. The simplify pass (de08ff0) had left the stub launcher out of R11's
`cmdline-tools/latest` cases, so a check that looked only for `bin/android` refused them too. 7721f90 gives them the
launcher again (as at bd3e0a7) and says why in `place()`'s comment; tests only, so no red log: with that defect planted,
R11 fails on its assertion (15 of 16 pass), and without it 16 of 16 pass. Run 1 of `mutations.txt` is at 7721f90; the
simplify pass therefore leaves the tests at 488 code lines (`lint.txt`).

## The re-review of version 3e (at 83fd573): 4 findings, answered by version 3f

The re-review read version 3e at 83fd573 in four lenses and gave 5 findings, all minor and typed "breaks" by the
reviewer: spec conformance a 0, break it a 0 and b 0 (the same defect, found twice), fact check a 0 and b 0; 4 distinct.
Each row: the lens, the finding's index, its type, the answer and the commits that hold it. Requirement numbers are
version 3f's (they keep version 3e's). Tests first: 71b8ccd (red log `evidence/redlogs/P001-A.I.r11.log`: against
version 3e's script, 15 of 17 tests pass; R11's refusal test fails on its new case and the new R1 test fails, each on
its assertion); script: a52ce39 (green), 8e03dbf (the simplify pass, the final code); planted defects: 40d23c4 (the
list) and `mutations.txt` (121 of 121 caught at 40d23c4, run 1; the four new ones first). "This commit": the commit that last changed this table, with `mutations.txt`,
`lint.txt`, `unit-green-isolated.log`, `integration-green.log` and `suite-after-harness.log` (`suite-before-harness.log`,
at 83fd573, is in 71b8ccd).

Types: 4 distinct breaks. 2 are fixed test-first in the tests and the script (spec conformance a 0, R11; break it a 0
and b 0, R1) and 2 in the documents (fact check a 0 in this file and in `tasks.md`; fact check b 0 in `tasks.md` and a
new isolated unit run).

| Lens | Index | Type (D-172) | Answer | Commit |
|---|---|---|---|---|
| spec conformance | a 0 | breaks R11 | Test first, red log r11: `R11 anything in the way is refused with exit 6 before any download and left as it was: …` gains a link to a regular file at `.android/bin/android-cli` (`place()` puts the target, a regular file, beside the link), compared whole like every case: exit 6, the line `android-sdk: <sdk>/.android/bin/android-cli is not a regular file; move it away, then run again`, empty stderr, the folder that holds the link and its target unchanged, no call to `curl`. Against 83fd573 that case ended with exit 1 after the archive's download (the recording `curl` wrote nothing); the other 22 cases passed. The guard is now `{ [ -f "$p" ] && [ ! -L "$p" ]; } \|\| vacant …` (in `preflight()` since the simplify pass). R11 in the spec says any link there is refused. Defect "R11 a link to a regular file at android-cli passes (the -L half dropped; spec 0)": CAUGHT (R11's refusal test fails, 16 of 17 pass), and it is the guard of 83fd573, which red log r11 shows failing. | 71b8ccd (tests, spec, red log r11), a52ce39, 8e03dbf, 40d23c4 |
| break it | a 0 | breaks R1 (and the exit table: exit 1 is for HOME and ANDROID_HOME both unset) | Test first, red log r11: `R1 a relative ANDROID_HOME that starts with - is a path, never an option: the install goes into that folder` runs the script with ANDROID_HOME=`-sdk` in the fixture folder (every run's working folder is now the fixture folder, `run()`) and compares the whole output of an install from zero into `<fixture>/-sdk`, with exit 0. Against 83fd573: exit 1, `mkdir: invalid option -- 's'`. The script makes a relative SDK path absolute from its working folder, `[[ "$SDK" == /* ]] \|\| SDK="$PWD/$SDK"`, so no command (`mkdir`, `mktemp`, `install`, `mv`, the CLI's `--sdk=`) reads a first `-` as an option, and the stub CLI, which refuses a relative `--sdk`, gets an absolute one. R1 in the spec says a relative path is taken from the folder the install runs in, a first `-` included. Defects: the relative path left relative (CAUGHT, the new R1 test fails), taken from HOME (CAUGHT, the new R1 test fails: the install goes into HOME), and an absolute path prefixed too (CAUGHT, 15 of 17 tests fail). | 71b8ccd, a52ce39, 40d23c4 |
| break it | b 0 | breaks R1 (and the exit table) | The same defect as break it a 0, the same answer. | 71b8ccd, a52ce39, 40d23c4 |
| fact check | a 0 | breaks check 6 (a document must describe the code it cites) | The fifth table's answer to break it 0 now says that the pre-flight cases are refused before anything is made and the `cmdline-tools/latest` case after `flock` and after `mktemp -d` made the run's `.download.XXXXXX` folder in the SDK folder, which the EXIT trap removes; marked "(Corrected in version 3f …)". The same correction in `tasks.md` T076, and R11 in the spec says when each case is refused. The probe paragraph of the fifth table, which says a link to a regular file at `android-cli` is replaced, now says that version 3f refuses it. | this commit, 71b8ccd (spec, tasks.md) |
| fact check | b 0 | breaks check 6 (a count its cited log does not hold) | `tasks.md` T036, T046 and T061 give the counts their logs held and the commits that hold those logs (19 of 19 at bc7dde3, version 2; 15 of 15 at 4ff4671, version 3; 15 of 15 at f75ebc2, version 3c's tests and script as at a5ce2eb), and say that the file now holds version 3f's run. `unit-green-isolated.log` is a new run at version 3f's final code (first line: commit 8e03dbf, the final code, run from a clean detached worktree of it): a new network namespace with only loopback up, `/root` hidden behind an empty tmpfs, `env -i`: 17 of 17 pass. The spec's Success line cites it. | 71b8ccd (tasks.md), this commit |

### Both sides of the new lines

| Line (8e03dbf) | Where it refuses (or acts) | Where it lets the run go on |
|---|---|---|
| :16 a relative SDK path made absolute from the working folder | R1 a relative ANDROID_HOME that starts with - (made absolute); defects "R1 a relative SDK path left relative: a first - read as an option", "R1 a relative SDK path taken from HOME, not the working folder" | every other run (absolute ANDROID_HOME or `$HOME/android-sdk`: left as it is); defect "R1 an absolute SDK path prefixed with the working folder too" |
| :39 in `preflight()`: `.android/bin/android-cli` must be a regular file that is not a link, or absent, else exit 6 | R11 anything in the way (a folder, a link to a folder, a link to a regular file, a link to nowhere, a FIFO) | a regular file: R2, R7, R8; one with other bytes, replaced: R3; absent: R1 from zero; defects "R11 a link to a regular file at android-cli passes (the -L half dropped; spec 0)", "R11 anything at android-cli counts (-e for -f)", "R11 android-cli not checked" |

The new R1 test's run compares `outside()` like every other run (its SDK folder, `<fixture>/-sdk`, is made before the
run, so the time of the folder that holds it does not change); the list "Which runs compare `outside()`" above is
version 3e's, and this test joins its compared runs.

## The fix check of version 3f (at 14461b9, 11 Dec; Rule 70 and D-213: one new reviewer): no blocker or major
| Item | Answer |
|---|---|
| The 3e findings | All 5 closed: spec a by the R11 refusal test's case "a link to a regular file" (the plant "the -L half dropped" is caught); break a and break b by the test "R1 a relative ANDROID_HOME that starts with - is…" (red log r11: the old code's mkdir exits 1 at 83fd573); facts a by the corrected break-it 0 cell above; facts b by T036, T046 and T061, whose counts and commits match their logs. |
| New bugs in normal use | None. Unit tests 17 of 17 at 14461b9; the spec's test list and the test names match, 17 of 17; the scripts are the same from 8e03dbf to 14461b9; the integration log shows a real no-op second run. |
| Evidence counts | Match their files: mutations.txt run 1, 121 caught with 17 tests each; unit-green-isolated.log 17 of 17 at 8e03dbf; suite-after-harness.log 80 of 87, the same 7 inherited failures by name; red log r11 fails 2 of 17 on assertions. |
| Minor, breaks R1's tests (scripts/test/p001-android-sdk.test.mjs:220, with :95 and :123) | The test runs the script copy from its own folder, so it cannot tell "made absolute from the working folder" from "from the script's folder", and it uses only a path that starts with a dash. Two of the reviewer's five plants lived (P1: the path taken from the script's folder; P2: only a dash path made absolute). The script itself is right: the reviewer ran it from another folder and it used the working folder. Follow-up T093 (convergence rule of D-213: a minor goes to a follow-up pocket): done at d168eca, red logs r12 (P1) and r13 (P2); `mutations.txt` run 1 is now T093's (123 of 123 caught at c9d3689, P1 and P2 first), and version 3f's run of 121, cited in this file, is at 14461b9. |
| Plants | 5: P3 and P4 (the -L check moved or inverted) caught by R11; P5 ("./" for the working folder) caught by the new R1 test; P1 and P2 lived (above). |

## The fix check of T093 (at 9e3aa38, 12 Dec; Rule 70 and D-213: one new reviewer): no blocker or major
| Item | Answer |
|---|---|
| The 3f finding | Closed: plant P1 fails R1's test on `ANDROID_HOME=-sdk` and P2 on `ANDROID_HOME=sdk`; the reviewer's variants (the script's folder found through `$0` and `readlink -f`; a path taken from the repository root) are caught. Unplanted, 17 of 17 tests pass. |
| Records | Match their evidence: red logs r12 and r13 record the plants applied to the script; `mutations.txt` run 1 has 123 caught, P1 and P2 first, the other 121 line for line as at 14461b9; the spec, plan and task lines agree with the commits. |
| Known limits (D-214: only a deliberately wrong edit of the script makes them; not fixed) | (1) A path taken from the parent of the script's folder passes, because the test's copy sits one folder below the working folder. (2) An edit that leaves relative paths holding a `/` relative passes, so `-a/sdk` would be read as an option; the test's loop has no such path. |
