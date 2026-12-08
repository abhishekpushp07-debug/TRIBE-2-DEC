# P001-A.A · Re-measure the platform facts

Phase P001-A (Build), pocket A. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md` pocket A, and GUIDE Part 4.
Changes a screen: no

Version 3 (8 Dec 2026), after the independent review of version 2 failed (3 lenses, 49 findings). The findings are tasks T023 onward in `tasks.md`. Version 2's spec is in git history (commit 75c1b25).

## Restatement

The guide's Part 4 facts were measured in an Emergent pod (arm64, 16 CPUs with a 4-CPU quota, an 8 GiB limit, `/app` persists, no PostgreSQL, no emulator).
This project now builds in a Claude Code cloud container (CLAUDE.md section 3), so none of those facts may be assumed.
This pocket measures the real build platform again, with the command behind every number, so that later pockets plan against facts.

**A person (the owner, or the next session) can:**
- run one command and get the current platform facts as JSON or as a Markdown table;
- see, for every fact, whether it was measured, documented, or could not be measured;
- see every GUIDE Part 4 fact next to this platform's value.

## Requirements (the system must enforce)

- **R1. One command.** `node scripts/p001/platform-facts.mjs` prints JSON; `--md` prints Markdown; `--no-network` skips the probes; `--md --from <file.json>` renders Markdown from a saved JSON run, so both formats come from one run. Anything else exits 2 with the usage line and prints nothing on standard output: an unknown flag (including `--json`, which version 2 accepted and ignored), a stray word, `--from` without `--md`, `--no-network` with `--from`, an empty `--from` value, and a saved file whose `facts` and `part4` are not both lists. The JSON names the command and the Node version that produced it.
- **R2. Machine facts.**
  - CPU architecture; logical CPUs online; the CPUs this process may run on, counted from `Cpus_allowed_list` in `/proc/self/status` (the count `nproc` shows; a CPU quota does not change it); CPU model; memory in the machine; OS; kernel; `/dev/kvm`; disk for `/`, `/home/user` and `/tmp` (statfs blocks times bsize, which assumes bsize equals frsize; the test compares it with `df`); the timestamp.
  - **Limits as the process sees them:** the cgroup version (v1, v2, hybrid or none) from `/proc/self/mountinfo`; the memory limit and the CPU quota, read from the process's own cgroup (found through `/proc/self/cgroup`) and each parent up to the mount (v1: `memory.limit_in_bytes`, and `cpu.cfs_quota_us` over `cpu.cfs_period_us`; v2: `memory.max`, and `cpu.max` as quota over period). The smallest limit up the tree wins. Values of 2^62 or more, `max`, and a quota of -1 mean "no limit".
  - A limit names its file by base name and its level (0 = the process's own cgroup, 1 = its parent, and so on), never by its path, so no cgroup path or identifier appears in any output.
  - A limit with no readable file, or whose cgroup lies outside its mount's root, is "not measured", never "no limit". No file outside the mount is read.
  - The walk up the tree ends: the mount point is resolved first, so it may be written with or without a trailing slash, and the walk stops there; malformed `mountinfo` and `cgroup` lines are skipped; `mountinfo`'s octal escapes (a space is written `\040`) are decoded in the mount point and the root.
- **R3. Tools.** Each tool's value is one of five kinds, each with `path` and `version`: `absent`; `runs` (ran with `--version` and exited 0; the version is matched on standard output only, or is null); `fails` (a non-zero exit, with the exit code); `read` (never run: the version is read from an installed file, which is named); `not run` (with a note). The tools: Node (default and `/opt/node24`), npm, yarn, pnpm, Java, javac, Gradle, Maven, the Kotlin compiler, the Android command-line tools and platform-tools (under `ANDROID_HOME`, else `~/android-sdk`), the PostgreSQL client and server, FFmpeg, Python 3, curl, the Docker client, the Docker daemon, Chromium for Playwright, git and gh.
  - The Docker daemon is present when `/var/run/docker.sock` exists or `dockerd` is on `PATH`, and its path is that. Its version comes from `docker version --format {{.Server.Version}}` only when the client exists; otherwise it is `not run`, with a note.
  - Chromium for Playwright is looked for in `PLAYWRIGHT_BROWSERS_PATH`, else in Playwright's default folder `~/.cache/ms-playwright` (Playwright documentation, "Managing browser binaries": https://playwright.dev/docs/browsers#managing-browser-binaries, read 2026-12-08). Its version is matched on standard output only, anchored: `Chromium` or `Google Chrome for Testing`, then four numbers.
  - Every present tool's path and version equal an independent read of the same install. A tool's standard error is never read, and raw tool output is never shown.
- **R4. Network.** For every host the build needs, including the hosts that serve the downloads (npm; Maven Central and Google's mirror of it; Google Maven and the Android SDK repository; the Gradle distribution and plugin portal; GitHub pages, release downloads and the API; Docker Hub's registry and tokens; the Ubuntu archive; PyPI and its downloads): status codes for 3 attempts, the number of answered attempts, and the median time.
  - A failure is reported as curl's exit code with the meaning curl's manual gives it (curl 8.5.0, `curl --manual`, section EXIT CODES, read 2026-12-08) for codes 5, 6, 7, 28, 35, 47, 52, 56 and 60; any other code is "other error". curl's own message is never shown.
  - curl runs with `-q` as its first argument, so no curl config file is read.
  - A missing curl, or `--no-network`, marks every probe "not run" and "not measured".
  - All probes together stop at one deadline (120 seconds). An attempt never runs past it. A probe whose attempts were all skipped by the deadline is "not measured", with the note "not run: deadline"; a probe with at least one attempt run stays "measured", and its attempts show which were skipped.
  - Rows are labelled with the URL's real scheme. Supplier APIs (Mux, LiveKit, Razorpay, DigitalOcean) are probed by their own pockets.
- **R5. No secrets.** No secret-bearing value from the environment (a token, key, password, proxy address, database URL or its credentials, or a JVM option string) appears in any output, even when a tool prints its environment. Install paths that come from `ANDROID_HOME`, `PLAYWRIGHT_BROWSERS_PATH`, `HOME` and `PATH` may appear, as tool paths. Environment rows say only whether a variable is set.
- **R6. Changes nothing.** A run installs nothing and creates, changes or removes no file anywhere: under strace, no successful call that can change a file (creating, writing, truncating, renaming, linking or removing it, or changing its mode, owner, times or extended attributes, by path or by file descriptor) touches anything but `/dev/null`. Tools that write caches or state when started (Java, javac, Gradle, Maven, yarn, npm, pnpm, the Kotlin compiler, the Android command-line tools and platform-tools) are never run: their versions are read from their installed files. curl reads no config file.
- **R7. Labels and the Part 4 comparison.**
  - Every row is labelled `measured`, `documented` or `not measured`.
  - The one documented fact, what persists, is shown only on the platform it was documented for (a Claude Code cloud session), and cites https://code.claude.com/docs/en/claude-code-on-the-web with the date it was read. The network policy is not a row: the probes are the measured truth.
  - A second table lists every machine fact of GUIDE Part 4 (CPU architecture, CPUs shown by `nproc`, cgroup version, CPU quota, memory limit, what persists, disk, PostgreSQL, `/dev/kvm`, FFmpeg), with its line in GUIDE.md and the guide's own words, next to this platform's value and whether they are the same. A tool's value is "absent" only when the tool is not present; a present tool with no version shows "present, version unknown", and "not measured" for the comparison. Part 4's service facts (the preview, object storage, LiveKit) are re-measured by their own pockets (P001-A.K to P001-A.O).

## Out of scope

- Installing PostgreSQL, the Android SDK or anything else (pockets P001-A.D and P001-A.I).
- Proving persistence across a container restart: a session cannot restart its own container, so persistence is recorded from the platform documentation and labelled `documented`.
- Fixing `scripts/cpu-quota.mjs`, the first build's quota labeller, which reads only cgroup v2 (pocket P001-A.C).

## Tests

Test file: `scripts/test/p001-platform-facts.test.mjs`. It makes one temporary root and removes it when it ends. The R6 test runs the script under `strace`. Facts this machine cannot show (a CPU quota, a cgroup v2 tree, an affinity list) come from `FACTS_PROC` fixtures.

- `R1 JSON by default, Markdown with --md, both from one run with --from, and the command is recorded`
- `R1 an unknown flag, --json, an empty --from or a saved file that is not a run exits 2 with a usage line`
- `R2 cgroup v1: the smallest memory limit up the tree and the CPU quota over its own period, each named by file and level`
- `R2 cgroup v2: memory.max and cpu.max up the tree, with max meaning no limit`
- `R2 no cgroup files: the limits are not measured, never no limit`
- `R2 a cgroup outside its mount's root is not measured, and no file outside the mount is read`
- `R2 the cgroup walk ends with a trailing-slash mount point, skips malformed mountinfo and cgroup lines, and decodes mountinfo's escapes`
- `R2 no cgroup path or identifier appears: a limit names its file by base name and level`
- `R2 the nproc row counts the CPUs in the affinity list, not the CPU quota`
- `R2 machine facts match an independent read of the same machine`
- `R3 a tool that fails or prints no version on standard output has a null version and never shows its output`
- `R3 every required tool is reported, and every present tool's path and version equal an independent read`
- `R3 the Docker daemon is found by its socket or dockerd, and is asked only through the client`
- `R3 Chromium is found in PLAYWRIGHT_BROWSERS_PATH, else in Playwright's default folder, with its version from standard output only`
- `R4 probes record three statuses, answered attempts, a median time and curl's exit codes by their documented meaning`
- `R4 all probes together stop at the deadline: after a hanging first host, every later host is not run and not measured`
- `R4 a missing curl marks every probe as not run`
- `R5 secret-bearing values from the environment never appear in any output, even when tools print them, and env rows say only whether a variable is set`
- `R6 a full run changes nothing: no file is created, changed or removed, tools that write when started are never run, and curl reads no config file`
- `R7 every row is labelled measured, documented or not measured, and the documented fact needs its platform and its public source`
- `R7 the Part 4 table lists every GUIDE Part 4 fact with its line, this platform's value and whether they match`

## How success is measured

- Each new or changed test is shown red before the code it covers changes, recorded with `scripts/redlog.mjs` (an assertion failure, not a missing file or a hang), each on its own requirement, then green.
- Planted defects (`evidence/P001-A.A/mutations.py`): every old defect, every defect the version 2 review showed surviving, and at least one per new or changed requirement; all caught.
- `evidence/P001-A.A/facts.json` holds one full run with network probes, and `facts.md` is rendered from it with `--from`. Neither holds a cgroup path or identifier.
- The inherited harness layer has the same failures before and after.
- The script passes `tsc --strict` with `// @ts-check` and JSDoc types, and ESLint with complexity at most 10 and nesting depth at most 3.

## Assumptions

- Linux with `/proc` (the script reports what it cannot read; it does not guess).
- `strace` is installed where the tests run (the R6 test needs it).
