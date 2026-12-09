# P001-A.A · Plan (version 4)

No tables, no endpoints, no screens. One read-only shell script, its test, the committed raw output and a table written by hand.

## Files

| File | Change |
|---|---|
| `scripts/p001/platform-facts.sh` | New, about 40 lines of bash (R1 to R10). One helper, `show`: print `$ <command>`, run it under `timeout -s KILL 20` with standard error dropped, add `(exit <code>)` on failure. |
| `scripts/p001/platform-facts.mjs` | Deleted (467 code lines, D-169); `git show 68c4767:scripts/p001/platform-facts.mjs` brings it back. |
| `scripts/test/p001-platform-facts.test.mjs` | Rewritten: the 10 tests of the spec, `// @ts-check`, one temporary root. |
| `evidence/redlogs/P001-A.A.r7.{json,log}` | Red: the first 9 tests, recorded while the script does not exist. |
| `evidence/redlogs/P001-A.A.r8.{json,log}` | Red: the R10 test, recorded with `-L` and `-r 0-0` deleted from the probe command (the third review's surviving defects, break#3 c and d); the next commit puts them back. |
| `evidence/P001-A.A/facts.txt` | One real run with network; line 1 is the command and the commit. |
| `evidence/P001-A.A/facts.md` | By hand: GUIDE Part 4's platform facts, this machine's value beside each, citing `facts.txt` lines, or "not measured". |
| `evidence/P001-A.A/review.md` | The third review's 39 findings, one row each, typed (D-172). |
| `evidence/P001-A.A/` (D-170) | Deleted: `version-1/`, `simplify-before-v2.mjs`, `facts.json`, `maven-probe.sh`; `maven-probe.txt` names the commit and path of the tool that made it. `simplify.txt` too: its numbers are in `lint.txt` and the report line (D-177). Replaced: `mutations.py`, `mutations.txt`, `lint.txt`, `suite-before-harness.log`, `suite-after-harness.log`. `tests.txt` is recorded after the merge. |
| `<scratch>/scratchpad/rework-A4b/proposals.md` (not committed) | Register entries, the report line and HANDOFF lines for the orchestrator to merge. |

## Design choices (simplest that meets the spec)

- Bash: every fact is a command's output, so the script is the list of commands. No parser, no renderer, no JSON, no seams (D-169 supersedes D-164): the tests control the script only through PATH, HOME, CURL_HOME and TMPDIR.
- `timeout -s KILL 20` runs each command in its own process group and kills the group: a tool that ignores SIGTERM, or leaves a child holding standard output, cannot hang the run (R9).
- Cgroups (R7): the limits are read from the process's own cgroup up to the mount point. On this machine the memory limit is set three levels below the mount point, whose file says "no limit"; reading the mount point alone would report no memory limit. The path is used to open the folder and never printed. A file that cannot be read in the own cgroup is left out, with no fallback to the mount point: that happens when the mount does not contain the process's cgroup (a mount root other than `/`, or a path that starts with `/..`, cgroup_namespaces(7)), and nothing produces it here (D15).
- npm, yarn and pnpm: `node -p` reads `package.json` and checks its `name` (R5); they are never run.
