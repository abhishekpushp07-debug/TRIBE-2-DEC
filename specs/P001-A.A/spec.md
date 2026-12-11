# P001-A.A · Re-measure the platform facts

Phase P001-A (Build), pocket A. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md` pocket A, and GUIDE Part 4.
Changes a screen: no

Version 4e (9 Dec 2026): the answer to the convergence re-review of version 4d (at 34c2c15: 3 lenses, 9 findings; its reproduce lens did not run); version 4d answered the convergence re-review of version 4c (at 138c0f2: 4 lenses, 15 findings); version 4c answered the fourth independent review (of version 4 at 6534557: 5 lenses, 41 findings). Each finding is typed in `evidence/P001-A.A/review.md` with the orchestrator's rulings. Version 4d's spec: `git show 34c2c15:specs/P001-A.A/spec.md`; version 4c's: `git show 138c0f2:specs/P001-A.A/spec.md`; version 4's: `git show 6534557:specs/P001-A.A/spec.md`; version 3's: `git show 68c4767:specs/P001-A.A/spec.md`.

## Restatement

The guide's Part 4 facts were measured in an Emergent pod (arm64, 16 CPUs with a 4-CPU quota, an 8 GiB limit, `/app` persists, PostgreSQL installed with apt and lost at a restart, no emulator).
This project builds in a Claude Code cloud container (D-157), so none of those facts may be assumed.
This pocket measures the build platform again: one script prints each command and its raw output, the output of one real run is committed, and a table written by hand sets it beside the guide.

**A person (the owner, or the next session) can:**
- run one command and read this machine's facts: each command, then what it printed;
- read GUIDE Part 4's platform facts with this machine's value beside each, each value citing its line in the committed output, or "not measured".

## Requirements (the system must enforce)

- **R1. One command.** `bash scripts/p001/platform-facts.sh` measures everything; `--no-network` skips the network probes. Any other argument list exits 2, with `usage: bash scripts/p001/platform-facts.sh [--no-network]` on standard error and nothing on standard output.
- **R2. Raw output in four sections:** `## machine`, `## cgroup`, `## tools` and `## network`, in that order. Each command is printed as `$ <command>`, then its standard output as written; a command that exits non-zero adds `(exit <code>)`. Nothing is parsed or judged. Standard error is dropped everywhere. With `--no-network` the network command is printed, then `(not run: --no-network)`. Every item below is read by `facts.md` or by D-157, D-158 or D-159 (version 4c cut the CPU model, javac and the environment rows, which nothing read: D15).
  - machine, in this order: `date -u +%FT%TZ`; `uname -srm`; `nproc`; `nproc --all`; `grep MemTotal /proc/meminfo`; `df -B1 --output=target,size,avail / /home/user /tmp`; `grep PRETTY_NAME /etc/os-release`; `ls -l /dev/kvm`.
  - tools: the path `command -v` gives, then `--version`, for node, `/opt/node24/bin/node`, python3, git, gh, psql, docker and every `/usr/lib/postgresql/*/bin/postgres`; `curl -q --version`; `ffmpeg -version`; npm, yarn and pnpm as R5 says; java, gradle, mvn, kotlinc and dockerd located as R4 says; the `Pkg.Revision` lines of the Android SDK's command-line tools and platform-tools (under `ANDROID_HOME`, else `~/android-sdk`); the Chromium platform folders under `PLAYWRIGHT_BROWSERS_PATH` (else `~/.cache/ms-playwright`), listed; `/var/run/docker.sock`, listed.
- **R3. No secret is printed.** No value of a secret-bearing variable (a token, a key, a password, a proxy address, a database URL or a JVM option string) appears on standard output or standard error, even when a tool writes its whole environment to standard error.
- **R4. No JVM is started.** java, gradle, mvn and kotlinc (and dockerd) are located with `command -v` and `readlink -f`, never run, so no `Picked up` banner can appear. Java's version is the `JAVA_VERSION` line of the `release` file of the JDK that `java` resolves to.
- **R5. npm, yarn and pnpm are never run** (`yarn --version` writes a compile cache under the temporary folder, D-169). Each line is the `name` and `version` of the `package.json` two folders above the command's resolved path, so the line names the package it came from (a corepack shim's `package.json` is corepack's, and its line says corepack).
- **R6. Curl reads no config file, and a run writes nothing where its tools write.** Every curl call starts with `-q`, the version read included. With HOME, CURL_HOME and TMPDIR set to empty folders, and a `.curlrc` in both CURL_HOME and HOME holding `--stderr <file>` and `--trace-ascii <file>`, a run creates neither file, and the three folders stay as they were. A write by the script itself to a fixed path elsewhere is not tested: no test sees it without a whole-filesystem watch (review 4's break#5, typed not needed under D15 in `review.md`).
- **R7. Cgroup limits as they apply to this process, with no cgroup path.**
  - The version: each cgroup mount's mount point and filesystem type, from `/proc/self/mountinfo` (`cgroup` is v1, `cgroup2` is v2).
  - The limits: for each hierarchy in `/proc/self/cgroup`, each limit file (v1: `memory.limit_in_bytes`, `cpu.cfs_quota_us`, `cpu.cfs_period_us`; v2: `memory.max`, `cpu.max`) is printed once, as `<hierarchy>/<file>:` followed by its values in this process's own cgroup and in each parent up to the mount point, own first (`-` where a parent has no such file). A file that cannot be read in the process's own cgroup is left out.
  - No path from `/proc/self/cgroup` (it holds a sandbox identifier) and no UUID is printed, and nothing is computed from the path: no level, no minimum.
- R8 (environment rows) was cut in version 4c: no register entry, later pocket or report reads them (D15; review 4's simplicity#1). The number is kept so that R9 and R10 keep theirs.
- **R9. A hung tool cannot hang the run.** Every command outside the network section is killed with its whole process group after 20 s; its line then shows `(exit 137)`, and the run goes on.
- **R10. Network.** One section probes every host the build downloads from, 13 URLs: npm; Maven Central and Google's mirror of it (D-158); Google Maven; the Android SDK repository; the Gradle distribution and plugin portal; GitHub release downloads (D-159); Docker Hub's registry and tokens; the Ubuntu archive; PyPI and its downloads. Each URL gets 3 attempts with `curl -q`, first byte only (`-r 0-0`), redirects followed (`-L`) and at most 10 s each (`--max-time 10`), each printed as the URL, the HTTP status, curl's exit code and the time in seconds. The whole section is killed after 120 s; its header prints the same variable that sets that deadline. Tests never use the network: R10's test runs the script bare with a fake curl and a fake timeout first on PATH, and R10's results are read in `evidence/P001-A.A/facts.txt`.

## Out of scope

- Installing PostgreSQL, the Android SDK or anything else (pockets P001-A.D and P001-A.I).
- Persistence across a new container: the script measures only this machine, and a session cannot replace its own container. `facts.md` says "not verified" and quotes D-157's documented sentence; P001-A.E (kept by D-195) checks across a new container that PostgreSQL comes back.
- Judging the output: `evidence/P001-A.A/facts.md` is written by hand from `facts.txt`.
- Part 4's service facts, in their own pockets under D-195 (P001-A C to Z re-aimed): the preview to P001-A.V (P001-A.H is retired), object storage to P001-A.N, LiveKit to P001-A.O.
- `scripts/cpu-quota.mjs`, the first build's quota labeller, which reads only cgroup v2: not touched here.

## Tests

Test file: `scripts/test/p001-platform-facts.test.mjs`. Each run starts from the repository root with fresh HOME, CURL_HOME and TMPDIR folders. Every run uses `--no-network` except R1's, whose arguments are refused, and R10's, which is bare, with a fake curl and a fake timeout first on PATH: no test uses the network or waits for it. A test changes only PATH (fake tools first), HOME, CURL_HOME and TMPDIR, plus the canary variables R3 and R10 plant (one set, defined once). R2's and R3's runs put a fake first on PATH in each section that runs a command with `--no-network`: nproc (machine), awk (cgroup) and gh (tools), each writing its environment to standard error and exiting with its section's own code (3, 5 and 7); R2 reads each code in its `(exit <code>)` line, and R3 checks that each ran and finds no canary value in the output. R10's bare run is the one run where the network command runs: it plants R3's canaries, its fake curl writes its environment to standard error in the tools and network sections, and it checks that no canary value is printed, that HOME, CURL_HOME and TMPDIR stay empty (one folder listing, shared with R6), and that the network command is printed before its output. One temporary root, removed when the file ends. Every assertion is given only true or false and a fixed message, so a failing test never prints output it searched (review 4's break#1). Every item R2 lists is tested: the machine commands in order and the tool commands in R2's test, except the tools that R4, R5, R6, R9 and R10 locate or run, which their own tests check.

- `R1 any argument other than --no-network exits 2 with the usage line on standard error and nothing on standard output`
- `R2 the four sections in order, the machine commands as listed, the tools no other test checks, and --no-network prints the network command without running it`
- `R3 no value of a secret-bearing variable is printed, even when a tool writes its environment to standard error`
- `R4 java, gradle, mvn, kotlinc and dockerd are located, never started, and Java's version is read from its release file`
- `R5 npm, yarn and pnpm are never run: each line is the name and version from the package.json two folders above the command`
- `R6 curl reads no config file, and HOME, CURL_HOME and TMPDIR stay as they were`
- `R7 the cgroup mounts and each v1 limit file from this process's own cgroup up to its mount point are printed, and no cgroup path or UUID appears`
- `R9 a tool that hangs is killed with its process group after 20 s, and the run goes on to the end`
- `R10 a bare run probes 13 URLs 3 times each with curl -q, -L, -r 0-0 and a 10 s limit, Google's Maven Central mirror among them, and only the network section has a deadline other than 20 s: 120 s`

## How success is measured

- Every test is red before its code exists, recorded with `scripts/redlog.mjs`: `evidence/redlogs/P001-A.A.r7` (version 4's first 9 tests, while the script did not exist), `r8` (R10's `-L` and `-r 0-0`), `r9` (version 4c: R2, R5 and R10 red against version 4's script, each on an assertion of its own), `r10` (version 4d: R10's 13 URLs, red against version 4c's script, which probes 14), `r11` (version 4e: R10's canaries, red against version 4d's script with a planted network command that prints every proxy-named variable), `r12` (the same plant, red on R10's canary assertion alone once 2169432 gave that check an assertion of its own); then green. Two checks came after the code and have planted defects, not a red log, as their evidence: R2's check of the tools no other test checks (5054753, which renamed R2's test from the name r9 shows) and R10's check of the network header's number (7b68f49, from the converge check). So do version 4d's checks that need no code change: R2's exit line, R3's proxy-address canaries, R7's cgroup2 mount, and R10's options after the URL, GitHub's release downloads and curl's standard error, each with a planted defect that version 4c's tests missed and 4d's catch. So do version 4e's checks that need no code change: R2's own exit code per section, R3's standard error in the cgroup and tools sections, and R10's canaries, folders and printed network command, each with a planted defect that version 4d's tests missed and 4e's catch.
- Planted defects (`evidence/P001-A.A/mutations.py`): at least one per requirement (R1 to R7, R9, R10), and every defect a reviewer showed surviving that the new code can still have, all caught on an assertion. Two exceptions, each typed not needed under D15 in `review.md`: review 4's write to a fixed path outside HOME, CURL_HOME and TMPDIR (R6), which no test sees without a whole-filesystem watch; and the 4c re-review's v2 limit files not read (R7), which this machine cannot show: its memory and cpu controllers are cgroup v1 (Assumptions).
- `evidence/P001-A.A/facts.txt` holds one real run with network, its command and commit on line 1; `facts.md` cites its lines. Neither holds a cgroup path, a UUID, a secret, a scratch path or anything about how this machine's network is set up (D-157: the network policy is not recorded here).
- shellcheck passes on the script; the test file passes `tsc --strict` (with `--noUncheckedIndexedAccess --exactOptionalPropertyTypes`) and ESLint with complexity at most 10 and nesting depth at most 3.
- The inherited harness layer: before, the bare run at 34c2c15 (7 failures, as recorded); after, the gate's suite runner at the final commit fails only on its known-red list. Amended on 12 Dec by the head (ruling 9): since P001-A.SUITE version 3 is in tribe, a bare `node --test` run in a worktree with no `npm ci` and no build is not the measure.

## Assumptions

- Linux, with `/proc`, cgroups under `/sys/fs/cgroup`, bash, coreutils `timeout` at `/usr/bin/timeout` (R10's fake timeout hands over to it) and awk; node on PATH for R5's `package.json` reads.
- curl is installed where the tests run (R6's test reads its version), and this machine's memory and cpu controllers are cgroup v1 hierarchies named `memory` and `cpu` (R7's test reads them). On a cgroup v2 machine R7's test must change with the platform, and the facts must be measured again.
