# P001-A.A · Plan (version 2)

No tables, no endpoints, no screens. One read-only script, its tests, its evidence, and the records it corrects.

## Files

| File | Change |
|---|---|
| `scripts/p001/platform-facts.mjs` | Rewrite: cgroup v1/v2 from `/proc/self/mountinfo` and `/proc/self/cgroup`; versions read from files for tools that write when run; no raw tool output; curl exit names; deadline; strict flags; `--from`; per-row labels; documented facts tied to their platform; the Part 4 table. |
| `scripts/test/p001-platform-facts.test.mjs` | Rewrite: 14 tests (spec section "Tests"), with fixture `/proc` trees, fake tools, a local HTTP server, canary values and a write trace. |
| `gate.config.json` | Adopt the first build's tests-first gate for P001-A (D-163): phase, base commit, ledger `evidence/redlogs`. |
| `evidence/redlogs/P001-A.A.r2.{json,log}` | The red run against version 1, recorded by `scripts/redlog.mjs`. |
| `evidence/P001-A.A/` | `tests.txt` (green), `facts.json` (one run), `facts.md` (rendered from it), `maven-probe.sh` and `maven-probe.txt` (the command and its output), `simplify.txt` (lines and complexity before and after), `mutations.py` and `mutations.txt` (planted defects), suite logs before and after; version 1's evidence moves to `version-1/`. |
| `plan/02-decision-register.md` | Correct D-157 (13.35 GiB limit, cgroup v1), D-158 (the probe command), D-159 (release assets are reachable); add D-163 (the gate). |
| `plan/conflicts.md` | C-004: every Part 4 difference, with the memory limit compared as a limit. |
| `reports/P001-A.md` | Pocket report, including the true order of the version 1 network-probe red run. |
| `HANDOFF.md` | `scripts/cpu-quota.mjs` fails on cgroup v1: pocket P001-A.C. |

## Design choices (simplest that meets the spec)

- One file, no classes. A table of tools (name, how to find it, how to read its version), not one function per tool.
- The fixture override is one variable, `FACTS_PROC` (default `/proc`): mount points come from its `self/mountinfo`, so a test can point them at temporary folders. A second test-only variable, `FACTS_HOSTS`, swaps the probe list for a JSON file.
- Version files: the JDK `release` file (java, javac), `lib/gradle-launcher-<v>.jar`, `lib/maven-core-<v>.jar`, the tool's own `package.json` (npm, yarn, pnpm), `build.txt` (kotlinc), `source.properties` (Android command-line tools, platform-tools). Every other tool was traced with strace and writes nothing when asked for its version.
