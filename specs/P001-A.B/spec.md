# P001-A.B · Map the repository and baseline the inherited checks

Phase P001-A (Build), pocket B. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md` pocket B ("Map the Emergent template").
Changes a screen: no

## Restatement

The guide's pocket B maps the Emergent pod template: the supervisor programs, the file that serves `/api` on :8001, the folder the Expo preview serves, the ports, the `.env` URL keys and `eas.json`, and it lists the template parts to remove once their replacements are proven (the lightness rule).
This project builds in a Claude Code cloud container (D-157), with no supervisor and no preview URL. So the pocket maps the repository as it stands: what each top-level path is, which parts belong to the Emergent template, and what each becomes.
It also measures, before any folder moves (P001-A.S4, D-160), what every step of `make verify` and every test layer does in this container, from a clean checkout.

**A person (the owner, the next session, a reviewer) can:**
- open one map and find, for every top-level path, what it is and what happens to it;
- read the guide's six template questions answered for this platform, with evidence;
- run one command that measures every `make verify` step and every test layer, and read the result as a table.

## Requirements (the system must enforce)

- **R1. The map.** `plan/repo-map.md` has one row for every top-level name among the files git tracks (`git ls-files`), and no other rows. Each row gives the path, its kind (`engine`, `emergent`, `legacy-app`, `claude`, `docs`, `config`), what it is, its fate (`keep`, `re-verify`, `reference`, `retire`, `move-S4`) and the evidence (a `file:line` or a command).
- **R2. The template questions.** The map answers the guide's six questions for this platform (supervisor programs, the file serving `/api` on :8001, the folder the preview serves, ports, `.env` URL keys, `eas.json`). Each answer cites a `file:line` or a command (written `` `$ command` ``), or says "not applicable here" with the reason. Every `file:line` citation in the map names a tracked file that has that line.
- **R3. The lightness list.** Every path whose fate is `retire` or `move-S4` is in the list, with the replacement that must be proven first and the pocket (an id in `plan/progress.csv`) that proves it.
- **R4. One command for the baseline.** `node scripts/verify-steps.mjs --dir <checkout> --out <folder> [--skip <target>=<reason> ...] [--timeout <seconds>]`:
  - reads the prerequisites of the `verify:` rule from `<checkout>/Makefile` and runs `make -s <target>` for each, in order, continuing after a failure;
  - then runs every `test:` script of `<checkout>/package.json` on its own (`npm run -s <name>`), because `make test` chains the layers with `&&` and stops at the first failing one;
  - writes each step's output (stdout and stderr together, in order) to `<folder>/<NN>-<step>.log` (a `:` in a step name is written `-`), without the JVM's `Picked up` lines, which it counts;
  - writes `<folder>/verify-steps.json` and `<folder>/verify-steps.md`: for each step its command, exit code, seconds and, when the output holds node test summaries (spec reporter or TAP), the summed tests, pass, fail, skipped, todo and cancelled counts;
  - records the checkout's commit and whether its working tree was clean before the first step, and the Node version on its PATH;
  - a skipped step is listed as `not run` with its reason; a step that runs longer than the timeout (default 900 seconds) is stopped with its child processes and listed as `timed out`;
  - exits 1 when a step that ran failed or timed out, and 0 otherwise;
  - an unknown flag, a missing `--dir` or `--out`, a bad `--skip` or `--timeout`, an output folder that is not empty, or a checkout without a `verify:` rule exits 2 with a usage line.
- **R5. The baseline.** `evidence/P001-A.B/` holds one run of R4 from a clean checkout of a named commit (a git worktree), with every step's log. Steps that need root or install system packages (`testdb`: `sudo`, `apt-get` and `/app` paths) are not run, with the reason. The run uses Node 24, the version `package.json` pins.
- **R6. Nothing else changes.** This pocket moves no folder and changes no inherited code.

## Out of scope

- Moving folders (P001-A.S4), a PostgreSQL server for the database layers (P001-A.D, P001-A.E), fixing inherited failures, CI (P001-A.S).

## Tests

Test files: `scripts/test/p001-verify-steps.test.mjs` (R4, against fixture checkouts with a small Makefile) and `scripts/test/p001-repo-map.test.mjs` (R1 to R3, against the real map and HEAD).

- `R4 every verify target runs in order, a failure does not stop the rest, and each gets a log, an exit code and seconds`
- `R4 test layers run one by one, and node test counts are summed from the spec reporter and from TAP`
- `R4 a skipped step is not run and gives its reason, a slow step times out, and Picked up lines are dropped and counted`
- `R4 bad flags, a missing --dir or --out, and a Makefile without verify exit 2 with a usage line`
- `R1 the map has exactly one row per top-level path git tracks, each with a kind, a fate and evidence`
- `R2 the map answers the six template questions, each with a citation or a reason`
- `R3 every lightness item names its replacement and the pocket that proves it`

## How success is measured

- The tests above are red before the script and the map exist (recorded with `scripts/redlog.mjs`), then green.
- `evidence/P001-A.B/verify-steps.md` and its logs come from one run in a clean worktree of a named commit.
- The inherited harness layer has the same failures before and after.

## Assumptions

- `make`, `npm` and `yarn` are installed (P001-A.A facts); `npm ci` and `yarn install` reach their registries (unrestricted network, D-157).
- The first build's audit (`plan/maps/guide/first-build-audit.md` at bab9f46) is the starting point for the map; every row is re-checked against the files before it is written.
