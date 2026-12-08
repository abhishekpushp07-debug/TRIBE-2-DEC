# P001-A.A · Re-measure the platform facts

Phase P001-A (Build), pocket A. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md` pocket A, and GUIDE Part 4.
Changes a screen: no

## Restatement

The guide's Part 4 facts were measured in an Emergent pod (arm64, 4-CPU quota, 8 GiB, `/app` persists, no PostgreSQL, no emulator).
This project now builds in a Claude Code cloud container (CLAUDE.md section 3), so none of those facts may be assumed.
This pocket measures the real build platform again, with the command behind every number, so that later pockets plan against facts.

**A person (the owner, or the next session) can:**
- run one command and get the current platform facts as JSON or as a Markdown table;
- see, for every fact, whether it was measured, or only inferred from documentation.

## Requirements (the system must enforce)

- **R1.** One read-only command, `node scripts/p001/platform-facts.mjs`, prints the facts. `--json` prints JSON, `--md` prints Markdown, `--no-network` skips the network probes.
- **R2.** It reports: CPU architecture, logical CPUs, the cgroup CPU quota, the memory limit, free disk for `/`, `/home/user` and `/tmp`, the OS and kernel, whether `/dev/kvm` exists, and the timestamp.
- **R3.** It reports each tool with `present`, `version` and `path`: Node (default and `/opt/node24`), npm, yarn, pnpm, Java, javac, Gradle, Maven, Kotlin compiler, Android SDK (`sdkmanager`, `adb`, `ANDROID_HOME`), PostgreSQL client and server, FFmpeg, Python 3, Docker (client and daemon), Chromium for Playwright, git and gh.
- **R4.** It probes HTTPS reachability, with status code and time, for every host the stack needs: npm, Maven Central, Google Maven, the Android SDK repository, Gradle distributions and plugins, GitHub, Docker Hub, the Ubuntu archive and PyPI.
- **R5.** It never prints an environment variable's value, a token or a key. It only reports whether selected variables are set.
- **R6.** It installs nothing and changes nothing. Running it twice gives the same shape.
- **R7.** Every fact in the findings is labelled `measured` or `documented` (from the platform documentation), and every difference from GUIDE Part 4 is called out.

## Out of scope

- Installing PostgreSQL, the Android SDK or anything else (pockets P001-A.D and P001-A.I).
- Proving persistence across a container restart: a session cannot restart its own container, so persistence is recorded from the platform documentation and labelled `documented`.

## Tests

Test file: `scripts/test/p001-platform-facts.test.mjs`.

- `R1 --json prints one JSON document with the required top-level facts`
- `R2 CPU, memory, disk, OS and KVM facts are present and typed`
- `R3 every required tool is reported with present, version and path`
- `R4 every required host is listed; --no-network marks the probes skipped`
- `R5 no environment value, token or key is printed; env reports only whether names are set`
- `R6 --md prints a Markdown table, and two runs give the same shape`
- `R7 every fact row in the Markdown output carries a measured or documented label`

## How success is measured

- `node --test scripts/test/p001-platform-facts.test.mjs` is red before the script exists and green after.
- `evidence/P001-A.A/facts.json` and `facts.md` hold a full run with network probes.
- The inherited harness layer has the same results before and after (39 pass, 6 fail at baseline), plus the new tests passing.

## Assumptions

- The container is Linux with cgroup v2 (checked by the script; a missing file is reported, not guessed).
- Network policy for this environment is unrestricted (from the environment settings, 2026-12-08); the probes confirm it.
