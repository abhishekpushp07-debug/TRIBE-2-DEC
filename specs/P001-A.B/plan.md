# P001-A.B · Plan

No tables, no endpoints, no screens. One script, one map, their tests and one baseline run.

## Files

| File | Change |
|---|---|
| `scripts/verify-steps.mjs` | New (R4). Reads the `verify:` prerequisites from the Makefile and the `test:` scripts from `package.json`, runs each on its own, writes one log per step plus `verify-steps.json` and `verify-steps.md`. |
| `scripts/test/p001-verify-steps.test.mjs` | New. Four tests, each against a throwaway git checkout with a small Makefile, `package.json` and node test files (reported with spec and with TAP, and one whose nested test prints diagnostics that must not be counted). |
| `plan/repo-map.md` | New (R1 to R3). One row per top-level path, the six template questions, the lightness list. Built from the first-build audit (`plan/maps/guide/first-build-audit.md` at bab9f46), every row checked again against the files. |
| `scripts/test/p001-repo-map.test.mjs` | New. Three tests against the real map and the files git tracks. |
| `evidence/redlogs/P001-A.B.{json,log}` | The red run of the script's tests, recorded by `scripts/redlog.mjs` before the script exists. |
| `evidence/P001-A.B/` | `red-map.log` (the map tests before the map existed), `baseline/` (R5: one run of the script in a clean worktree), `tests.txt`, `mutations.txt`, `simplify.txt`. |

## Design choices (simplest that meets the spec)

- Plain Node 24 standard library: `node:util` `parseArgs` in strict mode refuses unknown flags; `spawnSync` runs each step.
- A step's stdout and stderr both go to the same open log file, so their order is kept and no output is held in memory.
- Each step runs under coreutils `timeout -k 10 <seconds>`. `timeout` signals its whole process group, so `make`, `npm` and the test processes they start all stop. Exit status 124 (or 137 after the kill) with the elapsed time at the limit means "timed out".
- Test counts come from the summary lines node prints: `ℹ tests N` (spec reporter) and `# tests N` (TAP), summed over every summary in a step's output. The key must start the line, so a test's own diagnostics (indented) and TAP's `# Subtest:` lines are not counted.
- `Picked up` lines (the JVM's proxy settings) are removed after the step ends and counted; nothing else in a log is changed.
- The output folder must be empty or absent, so one folder never mixes two runs.
- The map is plain Markdown tables, so a person reads it and a test parses it. A `file:line` citation is a backticked `path:N` (or `path:N-M`) whose path git tracks; commands are written `` `$ command` ``.

## The baseline run (R5)

- `git worktree add --detach <scratch>/b-baseline <commit>`: a clean checkout of a named commit, outside this working tree, so the build's `dist/` folders never change the working tree that the reviewers re-run.
- `PATH=/opt/node24/bin:$PATH node scripts/verify-steps.mjs --dir <scratch>/b-baseline --out evidence/P001-A.B/baseline --skip "testdb=needs root: sudo, apt-get install postgresql-15 and /app paths (scripts/pg-bootstrap.sh); PostgreSQL comes in P001-A.D"`.
- The database steps (`migrations`, `dblint`, `test:worker`, `test:api-integration`) are expected to fail with no server; they run anyway, so the baseline records how they fail.
- Before the commit: `node scripts/scan-logs.mjs` on the new logs, and `Picked up` lines are already removed by the script.

## Risks

- `npm ci` and `yarn install` need the registries (reachable here, D-157). If `yarn install --frozen-lockfile` refuses the lockfile (the first-build audit expects it: `expo-crypto` is missing from `mobile/yarn.lock`), the `install` step fails and later steps run with whatever was installed; the baseline records it as it is.
- A step that hangs costs the full timeout (900 s by default).
