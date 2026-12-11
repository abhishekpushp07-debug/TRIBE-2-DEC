# P001-A.A · Plan (version 4e)

No tables, no endpoints, no screens. One read-only shell script, its test, the committed raw output and a table written by hand. Version 4e changes the tests only (the 4d re-review's 9 findings, 4e rulings 1 to 8); the script stays as version 4d left it, since no test proves it must change. Skills used (the owner's rule 17, CLAUDE.md D1 and D17 to D19): lean-context (bulk runs and checks in scripts, only their results read), spec-kit (spec, plan and tasks before the work), test-driven-development (each new check red or planted before it is relied on). Version 4d's plan: `git show 34c2c15:specs/P001-A.A/plan.md`; version 4c's: `git show 138c0f2:specs/P001-A.A/plan.md`; version 4's: `git show 6534557:specs/P001-A.A/plan.md`.

## Files

| File | Change |
|---|---|
| `scripts/p001/platform-facts.sh` | Version 4d, about 40 lines of bash (R1 to R7, R9, R10). Two functions: `show` prints `$ <command>`, runs it under `timeout -s KILL` (20 s, or the deadline it is given) with standard error dropped, and adds `(exit <code>)` on failure; `probe`, defined inside the network command, runs the 3 attempts per URL. Cut in 4c (D15): the environment section, the CPU model, javac and the GitHub web root; in 4d, the GitHub API root (the 4c re-review's reproduce#0). npm, yarn and pnpm print their `package.json`'s name and version. One variable sets the network deadline and its header. |
| `scripts/test/p001-platform-facts.test.mjs` | The 9 tests of the spec, `// @ts-check`, one temporary root; every assertion gets true or false and a fixed message. Version 4e: one canary set (R3 and R10), one set of fresh HOME, CURL_HOME and TMPDIR folders and one folder listing (R6 and R10), and one set of fakes that write their environment to standard error and exit with their section's code (R2 and R3). |
| `evidence/redlogs/P001-A.A.r9.{json,log}` | Red: R2, R5 and R10 against version 4's script, recorded before the script changes. |
| `evidence/redlogs/P001-A.A.r10.{json,log}` | Red: R10 (13 URLs) against version 4c's script, recorded before the API root is cut. |
| `evidence/redlogs/P001-A.A.r11.{json,log}` | Red: R10's canaries against version 4d's script with one planted line (the network command prints every proxy-named variable), as 4e ruling 1 asks; the script is restored before the commit. |
| `evidence/redlogs/P001-A.A.r12.{json,log}` | Red: the same plant, recorded again after R10's canary check got an assertion of its own (2169432), so that the red run shows that check failing alone; the script is restored before the commit. |
| `evidence/P001-A.A/facts.txt` | One real run with network of the script (unchanged since 3ca4490), made again in version 4e; line 1 is the command and the commit. |
| `evidence/P001-A.A/facts.md` | By hand, with `facts.txt`'s new line numbers. Persistence: "not verified", D-157's documented sentence, P001-A.E. Chromium: measured on both sides. |
| `evidence/P001-A.A/review.md` | Review 4's 41 findings, one row each, typed with D-172's three types and the orchestrator's rulings; review 3's rows retyped (in 4d, a row typed cut that reported a defect is typed by the requirement it broke); the tests named by pointer to the spec. Version 4d adds the 4c re-review's 15 findings, and 4e the 4d re-review's 9. |
| `evidence/P001-A.A/review-v3.json` | Version 1's environment row and its mentions masked, variable and state (review 4's spec#6, reproduce#1, fact#4). Version 4 masked the network-policy text in it (f21879c); 4d masks the web root's and the API root's statuses. |
| `evidence/P001-A.A/mutations.py`, `mutations.txt` | New plants for 4c, 4d and 4e added, plants for cut code removed, the rest unchanged (P005-A.X replaces the harness, D-173); run in a throwaway worktree: in 4e, every plant against version 4d's tests (34c2c15), then against 4e's, twice (the second with a space in TMPDIR's path). |
| `evidence/P001-A.A/lint.txt` | Replaced: shellcheck, tsc, ESLint, mypy and ruff; the simplify numbers of version 4's pass, 4c's, 4d's and 4e's, on files formatted by prettier at printWidth 100 (D-176). |
| `evidence/P001-A.A/suite-before-harness.log`, `suite-after-harness.log` | Replaced: the harness at 34c2c15 (where 4e starts) and at the commit before the logs' own, where the tests are 4e's last. |
| `evidence/P001-A.A/tests.txt` | Not touched: recorded after the merge. |
| `<scratch>/scratchpad/rework-A4e/proposals.md` (not committed) | Register entries (D-NEW-1 and the amended D-157, D-158, D-159, D-164, D-169; 4e cuts D-159's sentence about version 1), the report section and HANDOFF lines for the orchestrator to merge. |

Deleted in version 4 (D-170), each brought back by `git show <commit>:<path>`: `scripts/p001/platform-facts.mjs` at 68c4767; `evidence/P001-A.A/version-1/`, `simplify-before-v2.mjs`, `facts.json`, `maven-probe.sh` and `simplify.txt` (version 3's simplify pass) at 78acc99.

## Design choices (simplest that meets the spec)

- Bash: every fact is a command's output, so the script is the list of commands. No parser, no renderer, no JSON, no seams (D-169 supersedes D-164): the tests control the script only through PATH, HOME, CURL_HOME and TMPDIR, plus the canary variables R3 and R10 plant.
- `timeout -s KILL` runs each command in its own process group and kills the group: a tool that ignores SIGTERM, or leaves a child holding standard output, cannot hang the run (R9). The network deadline is one variable, printed in the section header and given to `show`, so the printed number is the one applied (R10); R10's test reads every deadline through a fake `timeout` that hands over to `/usr/bin/timeout`.
- Cgroups (R7): the limits are read from the process's own cgroup up to the mount point. On this machine the memory limit is set three levels below the mount point, whose file says "no limit"; reading the mount point alone would report no memory limit. The path is used to open the folder and never printed. A file that cannot be read in the own cgroup is left out, with no fallback to the mount point: that happens when the mount does not contain the process's cgroup (a mount root other than `/`, or a path that starts with `/..`, cgroup_namespaces(7)), and nothing produces it here (D15).
- npm, yarn and pnpm: `node -p` prints the name and version of the `package.json` two folders above the resolved command (R5), with no check; they are never run.
