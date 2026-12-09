# P001-A.CRUCIAL: crucial files stay with the head, checked by the gate (D-208)

Rules served: GODS-PLAN.md Rules 29 to 33 (who builds what; the band; trials) and 60 (machines before models). Decision D-208 and `plan/crucial-test.md`. The whole pocket is crucial (kind 8, the proof system), so the head builds all of it.

## What the orchestrator can do after this pocket
1. Trust the gate, not memory, on one point: no commit signed by the hands has changed a crucial file.
2. Trust that every task line written since D-208 carries one builder tag, and that the tag agrees with the crucial list.

## Requirements (each with the test that proves it, by name)
The check lives in `scripts/crucial.mjs`; its tests are in `scripts/test/crucial.test.mjs`. Each test builds its own temporary repository.

- **R1 The list.** `plan/crucial-paths.txt` holds one entry per line. An entry is one of three things:
  - an exact path;
  - a folder ending in `/`, which covers everything under it;
  - a pattern, in which `*` matches within one path segment and `**/` matches zero or more whole segments (so `a/**/b` matches `a/b` and `a/x/y/b`).

  How lines are read:
  - A `\r` at the end of a line is dropped. `#` starts a comment line, and blank lines are ignored.
  - A line is refused, with its number named, if it starts with `/`, holds a `..` segment or a backslash, has a space at either end, or is `**` alone.
  - An entry that matches no tracked file is printed as a warning, not a failure, because a plan may list a file before it exists.
  - If the file is missing, the check fails with "plan/crucial-paths.txt is missing".

  Tests:
  - "crucial: a bad list line fails the check";
  - "crucial: exact, folder and pattern entries match as written";
  - "crucial: a/**/b matches a/b and a/x/y/b";
  - "crucial: CRLF entries match and unmatched entries warn";
  - "crucial: a missing list fails the check".
- **R2 The anchor.**
  - The anchor is the oldest commit reachable from HEAD that added `plan/crucial-paths.txt`.
  - Every commit in `<anchor>..HEAD` is judged: every commit the anchor does not reach, including commits on branches forked before the anchor.
  - The list in force for a commit is the one at its first parent. If the first parent has no list, the anchor's list applies.
  - Tests:
    - "crucial: commits the anchor reaches are not judged";
    - "crucial: a hands commit on a branch forked before the anchor fails";
    - "crucial: the list in force at the parent is used".
- **R3 Hands commits.**
  - A hands commit is one whose message has a line that starts with `Co-Authored-By: Claude Sonnet` or `Co-Authored-By: Claude Haiku`, in any letter case.
  - For an ordinary commit, every path it adds, changes or deletes against its first parent is judged, with renames off, so a rename shows both paths.
  - For a merge, only the paths that differ from every parent are judged (`git diff-tree -c`).
  - A hands commit fails if a judged path matches the list in force.
  - Each failure names the short commit id, the path and the entry that matched. All failures are reported.
  - Tests:
    - "crucial: a hands commit to a crucial path fails";
    - "crucial: the failure names the commit, the path and the entry";
    - "crucial: all failures are reported";
    - "crucial: a head commit to a crucial path passes";
    - "crucial: a hands commit to an ordinary path passes";
    - "crucial: a hands delete of a crucial path fails";
    - "crucial: a hands rename out of a crucial path fails";
    - "crucial: a hands change to the list itself fails";
    - "crucial: trailers in any letter case, Sonnet or Haiku, are hands";
    - "crucial: a hands merge of tribe that brings crucial changes passes".
- **R4 Task lines carry one builder tag that agrees with the list.**
  - A task line is a line of a `specs/*/tasks.md` file that starts with `- [ ]`, `- [x]` or `- [X]`, then a space and a task id: `T` followed by digits.
  - Its tags are the bracket groups after the id, up to the first word that is not in brackets.
  - The line must carry exactly one of `[head]`, `[head-band]`, `[hands]` and `[overview]`.
  - A builder line (any tag but `[overview]`) names at least one path in backticks:
    - every backticked path on a `[head]` line matches the list, except paths under `evidence/` and `specs/`, which hold the pocket's proofs and documents;
    - no backticked path on a `[hands]` or `[head-band]` line matches it.
  - The rule applies to every line whose last change (by `git blame`) is in a commit the anchor does not reach, and to uncommitted lines.
  - A failure names the file, the line number and the reason.
  - Tests:
    - "crucial: an untagged new task line fails";
    - "crucial: a task line with two builder tags fails";
    - "crucial: an old untagged task line is exempt";
    - "crucial: an untagged line from a branch forked before the anchor fails";
    - "crucial: an uncommitted untagged task line fails";
    - "crucial: a [head] task naming an unlisted path fails, except under evidence/ and specs/";
    - "crucial: a [hands] task naming a crucial path fails";
    - "crucial: a builder line with no backticked path fails".
- **R5 The gate runs the check and fails closed.**
  - `node scripts/gate.mjs check` runs `node scripts/crucial.mjs check`.
  - A non-zero exit, a crash or a missing script fails the gate, and the gate shows the check's message. Warnings are shown but do not fail.
  - Tests:
    - "gate: a crucial-check failure fails the gate";
    - "gate: a crucial-check crash fails the gate";
    - "gate: a missing crucial script fails the gate".
- **R6 Git reads ignore settings.**
  - Every git call runs with `GIT_CONFIG_GLOBAL=/dev/null`, `GIT_CONFIG_NOSYSTEM=1` and `GIT_NO_REPLACE_OBJECTS=1`, plus `-c blame.ignoreRevsFile=` and `--no-ext-diff`, through plumbing commands, with `-z` where paths are read.
  - Then neither user settings, the repository's own config nor replace refs can hide a path or a line.
  - Tests:
    - "crucial: user diff settings do not hide a path";
    - "crucial: repo settings and replace refs do not hide a change".
- **R7 The band reads the tags.**
  - `scripts/budget.py share` counts `[head]` and `[head-band]` lines as the head's pockets and `[hands]` lines as the hands'. It skips `[overview]`.
  - `budget.py target` prices `[overview]` and `[head-band]` lines at the head's rate.
  - Test: "budget: share skips overview lines and counts head-band as head".

## The first list (T002 writes it; at least these paths)
- **Rules and register:** `GODS-PLAN.md`, `CLAUDE.md`, `docs/CLAUDE-DETAIL.md`, `plan/02-decision-register.md`, `plan/conflicts.md`.
- **The crucial test:** `plan/crucial-paths.txt`, `plan/crucial-test.md`, `plan/crucial-units.csv`.
- **The gate and what it reads or runs:**
  - `scripts/gate.mjs`, `gate.config.json`, `Makefile`, `package.json`, `package-lock.json`, `eslint.config.mjs`;
  - `scripts/redlog.mjs`, `scripts/mutate.mjs`, `scripts/planted.mjs`, `scripts/summaries.mjs`, `scripts/crucial.mjs`, `scripts/suite.mjs`, `scripts/suite-events.mjs`, `scripts/suite-check.mjs`, `scripts/scan-logs.mjs`, `scripts/secret-scan.sh`, `scripts/scan-allowlist.json`, `scripts/numbers-lint.mjs`, `scripts/doubles.mjs`, `scripts/briefing-check.mjs`, `scripts/mobile-lint.mjs`;
  - `packages/contracts/scripts/check.mjs`;
  - `scripts/test/known-red.json`.
- **Tests and defect lists of the files above:**
  - each one's test file under `scripts/test/`;
  - `specs/P001-A.GP-tools/defects/gate.json`, `budget.json`, `summaries.json`;
  - `specs/P001-A.CRUCIAL/defects/`.
- **Budget code:** `scripts/budget.py`, `scripts/cost-report.py`, `plan/cost-ledger.csv`.
- **App code that exists today:**
  - `db/migrations/`, `db/migrate.mjs`, `db/rehearse.mjs`, `db/lint.mjs`;
  - `apps/api/src/auth.ts`, `apps/api/src/session.ts`, `apps/issuer/src/`;
  - `packages/policy/src/`, `packages/contracts/`.
- **Completing the list:** T002 also reads `scripts/gate.mjs`, the `Makefile` and the scripts in `package.json`, and adds any other file they read or run. It records how it found each one in `evidence/P001-A.CRUCIAL/list-derivation.txt`.
- **Later units:** each new crucial pocket adds its own files in the commit that writes its task line.

## Out of scope
- A hands commit that leaves out its trailer. The check trusts the trailer, and every hands brief requires it.
- `scripts/test/test-names.json`. The hands add test names in ordinary pockets, and a removed name shows in review.
- Waivers. A hands commit that touched a crucial path is dropped from its unmerged branch, and the head rebuilds that work. The merge gate keeps such a commit out of `tribe`.

## How success is measured
- The suite is green, and `node scripts/gate.mjs check` prints gate_ok true on the real repository.
- `mutate.mjs` on `specs/P001-A.CRUCIAL/defects/crucial.json` shows 0 survivors, including the reviewers' plants.
- On the real history the check passes, with no hands commit to a listed path since the anchor.

## Assumptions
- [inferred] In a shallow clone, the oldest commit present shows every file as added, so it becomes the anchor. The check covers the commits that are present.
- [inferred] Task lines from before D-208 are not retagged: they record who really built them.
