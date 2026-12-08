# P001-A.A · Re-measure the platform facts

Phase P001-A (Build), pocket A. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md` pocket A, and GUIDE Part 4.
Changes a screen: no

Version 2 (8 Dec 2026), after the independent review failed version 1. The review's findings are tasks T010 onward in `tasks.md`.

## Restatement

The guide's Part 4 facts were measured in an Emergent pod (arm64, 16 CPUs with a 4-CPU quota, an 8 GiB limit, `/app` persists, no PostgreSQL, no emulator).
This project now builds in a Claude Code cloud container (CLAUDE.md section 3), so none of those facts may be assumed.
This pocket measures the real build platform again, with the command behind every number, so that later pockets plan against facts.

**A person (the owner, or the next session) can:**
- run one command and get the current platform facts as JSON or as a Markdown table;
- see, for every fact, whether it was measured, documented, or could not be measured;
- see every GUIDE Part 4 fact next to this platform's value.

## Requirements (the system must enforce)

- **R1. One command.** `node scripts/p001/platform-facts.mjs` prints JSON by default; `--md` prints Markdown; `--no-network` skips the probes; `--md --from <file.json>` renders Markdown from a saved JSON run, so both formats can come from one run. An unknown flag, or `--json` with `--md`, exits 2 with a usage line. The JSON names the command and the Node version that produced it.
- **R2. Machine facts.** CPU architecture, logical CPUs, OS, kernel, `/dev/kvm`, disk for `/`, `/home/user` and `/tmp`, and the timestamp. **Limits as the process sees them:** the cgroup version (v1, v2, hybrid or none) from `/proc/self/mountinfo`; the process's own cgroup paths from `/proc/self/cgroup`; the memory limit and the CPU quota read from those paths and their parents (v1: `memory.limit_in_bytes`, `cpu.cfs_quota_us` with `cpu.cfs_period_us`; v2: `memory.max`, `cpu.max`). The smallest limit up the tree wins, and values of 2^62 or more mean "no limit". Each limit names the file it came from. A limit with no readable file is reported as not measured, never as "no limit".
- **R3. Tools.** Each tool reports `present`, `runs`, `version` and `path`: Node (default and `/opt/node24`), npm, yarn, pnpm, Java, javac, Gradle, Maven, the Kotlin compiler, the Android command-line tools and platform-tools, the PostgreSQL client and server, FFmpeg, Python 3, curl, Docker (client and daemon), Chromium for Playwright, git and gh. A tool that exists but fails, or whose version cannot be parsed, has `runs: false` (or a note) and `version: null`. Raw tool output is never shown.
- **R4. Network.** For every host the build needs, including the hosts that serve the downloads (npm; Maven Central and Google's mirror of it; Google Maven and the Android SDK repository; the Gradle distribution and plugin portal; GitHub pages, release downloads and the API; Docker Hub's registry and tokens; the Ubuntu archive; PyPI and its downloads): status codes for 3 attempts, the number of answered attempts, and the median time. Failures are reported as a curl exit code with a fixed name, never curl's message. A missing curl is reported as "not run". All probes together stop after a fixed deadline. Rows are labelled with the URL's real scheme. Supplier APIs (Mux, LiveKit, Razorpay, DigitalOcean) are probed by their own pockets.
- **R5. No secrets.** No environment variable's value, token, key or proxy address appears in any output, including when a JVM, a tool or the proxy fails. Environment facts are only whether selected variables are set.
- **R6. Changes nothing.** Running it installs nothing and writes nothing anywhere: versions of tools that write caches or state when started (Java, javac, Gradle, Maven, yarn, npm, pnpm, the Android tools, the Kotlin compiler) are read from their installed files instead of being run.
- **R7. Labels and the Part 4 comparison.** Every row is labelled `measured`, `documented` or `not measured`. Documented facts (persistence, network policy) are shown only on the platform they were documented for (a Claude Code cloud session), with the date they were read. A second table lists every machine fact of GUIDE Part 4 (CPU architecture, CPUs shown by `nproc`, cgroup version, CPU quota, memory limit, what persists, disk, PostgreSQL, `/dev/kvm`, FFmpeg), with its line in GUIDE.md and the guide's own words, next to this platform's value and whether they are the same. Part 4's service facts (the preview, object storage, LiveKit) are re-measured by their own pockets (P001-A.K to P001-A.O).

## Out of scope

- Installing PostgreSQL, the Android SDK or anything else (pockets P001-A.D and P001-A.I).
- Proving persistence across a container restart: a session cannot restart its own container, so persistence is recorded from the platform documentation and labelled `documented`.
- Fixing `scripts/cpu-quota.mjs`, the first build's quota labeller, which reads only cgroup v2 (found by this pocket's review; it belongs to pocket P001-A.C).

## Tests

Test file: `scripts/test/p001-platform-facts.test.mjs`. The R6 test runs the script under `strace`.

- `R1 JSON by default, Markdown with --md, both from one run with --from, and the command is recorded`
- `R1 an unknown flag or --json with --md exits 2 with a usage line`
- `R2 cgroup v1: the smallest memory limit up the tree and the CPU quota, each with its file`
- `R2 cgroup v2: memory.max and cpu.max up the tree, with max meaning no limit`
- `R2 no cgroup files: the limits are not measured, never no limit`
- `R2 machine facts match an independent read of the same machine`
- `R3 a tool that fails or prints no version has a null version and never shows its output`
- `R3 every required tool is reported, and a present tool has a real path`
- `R4 probes record three statuses, answered attempts, a median time, fixed curl error names and a deadline`
- `R4 a missing curl marks every probe as not run`
- `R5 canary values in the environment never appear in the output, even when tools and the proxy fail`
- `R6 a full run writes nothing: no file is created or changed, and empty home and temp folders stay empty`
- `R7 every row is labelled measured, documented or not measured, and documented facts need their platform`
- `R7 the Part 4 table lists every GUIDE Part 4 fact with its line, this platform's value and whether they match`

## How success is measured

- Each test above is shown red against version 1 of the script, recorded with `scripts/redlog.mjs` (an assertion failure, not a missing file), then green.
- `evidence/P001-A.A/facts.json` holds one full run with network probes, and `facts.md` is rendered from it with `--from`.
- The inherited harness layer has the same failures before and after.

## Assumptions

- Linux with `/proc` (the script reports what it cannot read; it does not guess).
- The network policy of this environment is unrestricted outbound, with the session's GitHub proxy limiting repository pages and the GitHub API to the repositories attached to the session (environment settings, 2026-12-08; the probes measure it).
