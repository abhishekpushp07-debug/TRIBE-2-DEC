# P001-A.A · Re-measure the platform facts

Phase P001-A (Build), pocket A. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md` pocket A, and GUIDE Part 4.
Changes a screen: no

Version 4 (8 Dec 2026): decision D-169, the facts as raw command output, after the third independent review (4 lenses, 39 findings, each typed in `evidence/P001-A.A/review.md`). Version 3's spec: `git show 68c4767:specs/P001-A.A/spec.md`.

## Restatement

The guide's Part 4 facts were measured in an Emergent pod (arm64, 16 CPUs with a 4-CPU quota, an 8 GiB limit, `/app` persists, no PostgreSQL, no emulator).
This project builds in a Claude Code cloud container (CLAUDE.md section 3), so none of those facts may be assumed.
This pocket measures the build platform again: one script prints each command and its raw output, the output of one real run is committed, and a table written by hand sets it beside the guide.

**A person (the owner, or the next session) can:**
- run one command and read this machine's facts: each command, then what it printed;
- read GUIDE Part 4's platform facts with this machine's value beside each, each value citing its line in the committed output, or "not measured".

## Requirements (the system must enforce)

- **R1. One command.** `bash scripts/p001/platform-facts.sh` measures everything; `--no-network` skips the network probes. Any other argument list exits 2, with `usage: bash scripts/p001/platform-facts.sh [--no-network]` on standard error and nothing on standard output.
- **R2. Raw output in five sections:** `## machine`, `## cgroup`, `## tools`, `## environment` and `## network`, in that order. Each command is printed as `$ <command>`, then its standard output as written; a command that exits non-zero adds `(exit <code>)`. Nothing is parsed or judged. Standard error is dropped everywhere. With `--no-network` the network command is printed, then `(not run: --no-network)`.
  - machine: the UTC time; `uname -srm`; `nproc` and `nproc --all`; the CPU model; `MemTotal`; the disk of `/`, `/home/user` and `/tmp`; the OS name; `/dev/kvm`.
  - tools: the path `command -v` gives, then `--version`, for node, `/opt/node24/bin/node`, python3, git, gh, psql, docker and every `/usr/lib/postgresql/*/bin/postgres`; `curl -q --version`; `ffmpeg -version`; npm, yarn and pnpm as R5 says; java, javac, gradle, mvn, kotlinc and dockerd located as R4 says; the `Pkg.Revision` lines of the Android SDK's command-line tools and platform-tools (under `ANDROID_HOME`, else `~/android-sdk`); the Chromium platform folders under `PLAYWRIGHT_BROWSERS_PATH` (else `~/.cache/ms-playwright`), listed; `/var/run/docker.sock`, listed.
- **R3. No secret is printed.** No value of a secret-bearing variable (a token, key, password, proxy address, database URL or JVM option string) appears on standard output or standard error, even when a tool writes its whole environment to standard error.
- **R4. No JVM is started.** java, javac, gradle, mvn and kotlinc (and dockerd) are located with `command -v` and `readlink -f`, never run, so no `Picked up` banner can appear. Java's version is the `JAVA_VERSION` line of the `release` file of the JDK that `java` resolves to.
- **R5. npm, yarn and pnpm are never run** (`yarn --version` writes a compile cache under the temporary folder, D-169). Each version is read from the tool's own `package.json`, two folders above the command's resolved path; when that file's `name` is not the tool's name, the line says `package.json of <name>` instead of a version (a corepack shim's `package.json` is corepack's).
- **R6. A run creates no file.** Every curl call starts with `-q`, the version read included, so curl reads no config file. With HOME, CURL_HOME and TMPDIR set to empty folders, and a `.curlrc` in both CURL_HOME and HOME holding `--stderr <file>` and `--trace-ascii <file>`, a run creates neither file, and the three folders stay as they were.
- **R7. Cgroup limits as they apply to this process, with no cgroup path.**
  - The version: each cgroup mount's mount point and filesystem type, from `/proc/self/mountinfo` (`cgroup` is v1, `cgroup2` is v2).
  - The limits: for each hierarchy in `/proc/self/cgroup`, each limit file (v1: `memory.limit_in_bytes`, `cpu.cfs_quota_us`, `cpu.cfs_period_us`; v2: `memory.max`, `cpu.max`) is printed once, as `<hierarchy>/<file>:` followed by its values in this process's own cgroup and in each parent up to the mount point, own first (`-` where a parent has no such file). A file that cannot be read in the process's own cgroup is left out.
  - No path from `/proc/self/cgroup` (it holds a sandbox identifier) and no UUID is printed, and nothing is computed from the path: no level, no minimum.
- **R8. Environment rows** for ANDROID_HOME, JAVA_HOME, GRADLE_USER_HOME, DATABASE_URL, CI and CLAUDE_CODE_REMOTE say `set` or `not set`, never a value; a variable set to an empty value is `set`.
- **R9. A hung tool cannot hang the run.** Every command outside the network section is killed with its whole process group after 20 s; its line then shows `(exit 137)`, and the run goes on.
- **R10. Network.** One section probes every host the build downloads from: npm; Maven Central and Google's mirror of it (D-158); Google Maven; the Android SDK repository; the Gradle distribution and plugin portal; GitHub pages, release downloads and the API; Docker Hub's registry and tokens; the Ubuntu archive; PyPI and its downloads. Each URL gets 3 attempts with `curl -q`, first byte only (`-r 0-0`) and redirects followed (`-L`), each printed as the URL, the HTTP status, curl's exit code and the time in seconds. The whole section is killed at 120 s, as its header says. Tests never use the network: R10's results are read in `evidence/P001-A.A/facts.txt`; the printed probe command is what a run executes, so the R10 test reads it for `-L` and `-r 0-0`, and R6's test reads every printed curl command for `-q`.

## Out of scope

- Installing PostgreSQL, the Android SDK or anything else (pockets P001-A.D and P001-A.I).
- Persistence across a container restart: the script measures only this machine, and a session cannot restart its own container. `facts.md` says "not measured".
- Judging the output: `evidence/P001-A.A/facts.md` is written by hand from `facts.txt`.
- Part 4's service facts (the preview, object storage, LiveKit): their own pockets (P001-A.K to P001-A.O).
- `scripts/cpu-quota.mjs`, the first build's quota labeller, which reads only cgroup v2 (pocket P001-A.C).

## Tests

Test file: `scripts/test/p001-platform-facts.test.mjs`. Every run uses `--no-network` (no network in tests), from the repository root, with fresh HOME, CURL_HOME and TMPDIR folders. A test changes only PATH (fake tools first), HOME, CURL_HOME and TMPDIR, plus the variables whose reporting it checks (R3, R4, R8). One temporary root, removed when the file ends.

- `R1 any argument other than --no-network exits 2 with the usage line on standard error and nothing on standard output`
- `R2 every section is present, and --no-network prints the network command without running it`
- `R3 no value of a secret-bearing variable is printed, even when a tool writes its environment to standard error`
- `R4 java, javac, gradle, mvn and kotlinc are located, never started, and Java's version is read from its release file`
- `R5 npm, yarn and pnpm are never run: each version comes from the tool's own package.json, and another package's is named, not used`
- `R6 a run creates no file: curl reads no config file, every curl command starts with -q, and HOME, CURL_HOME and TMPDIR stay as they were`
- `R7 each cgroup limit is printed from this process's own cgroup up to its mount point, and no cgroup path or UUID appears`
- `R8 environment rows say set or not set, and a variable set to an empty value is set`
- `R9 a tool that hangs is killed with its process group after 20 s, and the run goes on to the end`
- `R10 the printed probe command follows redirects and asks for the first byte only`

## How success is measured

- Every test is red before the script exists, recorded with `scripts/redlog.mjs` (`evidence/redlogs/P001-A.A.r7`), each on an assertion of its own, then green. The R10 test came later, when the third review's surviving defects (removing `-L` or `-r 0-0`) were checked against version 4: red with both deleted from the probe command (`evidence/redlogs/P001-A.A.r8`), then green with them back.
- Planted defects (`evidence/P001-A.A/mutations.py`): at least one per requirement R1 to R10, and every defect a reviewer showed surviving that the new code can still have; all caught on an assertion.
- `evidence/P001-A.A/facts.txt` holds one real run with network, its command and commit on line 1; `facts.md` cites its lines. Neither holds a cgroup path, a UUID, a secret or a scratch path.
- shellcheck passes on the script; the test file passes `tsc --strict` (with `--noUncheckedIndexedAccess --exactOptionalPropertyTypes`) and ESLint with complexity at most 10 and nesting depth at most 3.
- The inherited harness layer has the same failures before and after.

## Assumptions

- Linux, with `/proc`, cgroups under `/sys/fs/cgroup`, bash, coreutils `timeout` and awk; node on PATH for R5's `package.json` reads.
- curl is installed where the tests run (R6's test reads its version), and this machine's memory controller is cgroup v1 (R7's test reads it). On a cgroup v2 machine R7's test must change with the platform, and the facts must be measured again.
