# P001-A.A · Plan (version 3)

No tables, no endpoints, no screens. One read-only script, its tests, its evidence, and the records it corrects.

## Files

| File | Change |
|---|---|
| `scripts/p001/platform-facts.mjs` | Version 3: `// @ts-check` with JSDoc types; row values as one union keyed by kind (`plain`, `memory`, `disk`, `limit`, `tool`, `probe`), rendered by one exhaustive switch; limits named by file base name and level; the CPU count from `Cpus_allowed_list`; a cgroup walk that ends, skips malformed lines and decodes `mountinfo`'s escapes; tools as data rows with a version source of one of five kinds; the Docker daemon by socket or `dockerd`; Chromium in Playwright's default folder; versions matched on standard output only; curl with `-q` first and curl's documented exit-code meanings; deadline labels; the deadline read from the `FACTS_HOSTS` file; no documented network row; strict `--from`; `--json` removed. |
| `scripts/test/p001-platform-facts.test.mjs` | Version 3: 21 tests (spec section "Tests"), `// @ts-check`, one temporary root removed in `after()`. |
| `evidence/redlogs/P001-A.A.r3.{json,log}` | Red: the `FACTS_HOSTS` file format (decision 13), against version 2. |
| `evidence/redlogs/P001-A.A.r4.{json,log}` | Red: every other new or changed test, against version 2 with the new seam. |
| `evidence/redlogs/P001-A.A.r5.{json,log}` | Red: the cgroup outside its mount, against version 3 written without that guard. |
| `evidence/redlogs/P001-A.A.r6.{json,log}` | Red: three behaviours the planted defects showed untested (`--from` without `--md` or with `--no-network`; `mountinfo` escapes; an absent tool in the Part 4 table), against version 3 with their code removed. |
| `evidence/P001-A.A/` | `facts.json` (one run with network) and `facts.md` (rendered from it); `maven-probe.sh` with `curl -q` and its new output; `simplify.txt` with `simplify-before-v2.mjs` (version 2 as committed); `lint.txt` (ESLint and tsc commands and output); `mutations.py` and `mutations.txt`; `suite-before-harness.log` and `suite-after-harness.log`. |
| `<scratch>/scratchpad/rework-A3/proposals.md` (not committed) | Decision-register entries (D-157, D-158, D-159 corrected; D-NEW-1 for the test seams; D-NEW-2 for the lint thresholds), the report section, and HANDOFF and NOTES lines, for the orchestrator to merge. |

## Design choices (simplest that meets the spec)

- One file, no classes. A tool is a data row: name, how to find it, and how to read its version (`run`, `client`, `text`, `names` or `package`), with one switch over that kind.
- **Test seams (proposed D-NEW-1):** exactly two environment variables, each with one user (the test file):
  - `FACTS_PROC` (default `/proc`): `self/mountinfo`, `self/cgroup` and `self/status` are read under it, so a fixture can give the facts this machine cannot show (a CPU quota, a cgroup v2 tree, an affinity list).
  - `FACTS_HOSTS`: a JSON file `{"deadlineSeconds": n, "hosts": [{"name", "url", "purpose"}]}` that replaces the host list and the 120-second deadline, so probes run against a local server in seconds. Version 2's third variable, `FACTS_DEADLINE_SECONDS`, is removed.
- Version files: the JDK `release` file (java, javac), the jar names in `lib/` (`gradle-launcher-<v>.jar`, `maven-core-<v>.jar`), the tool's own `package.json` (npm, yarn, pnpm), `build.txt` (kotlinc), `source.properties` (Android command-line tools, platform-tools). Every other tool was traced with strace and writes nothing when asked for its version.
- Disk size is statfs blocks times bsize. Node does not expose frsize; the code says so, and the test compares the size with `df`.
