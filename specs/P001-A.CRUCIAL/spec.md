# P001-A.CRUCIAL: crucial files stay with the head, checked by the gate (D-208)

Rules served: GODS-PLAN.md Rules 31 and 32 (the head builds crucial work; the band), 40 (a rule that code can check is checked by code), 50 (every task line says who builds it). Decision D-208 and `plan/crucial-test.md`. Head-built from end to end, because it is gate code (kind 8).

## What the orchestrator can do after this pocket
1. Trust the gate, not memory, that no commit signed by the hands changed a crucial file.
2. Trust that every task line written since D-208 says who builds it.

## Requirements (each with the test that proves it, by name)
The check lives in `scripts/crucial.mjs`; its tests are in `scripts/test/crucial.test.mjs`. Each test builds its own temporary repository.

- **R1 The list.** `plan/crucial-paths.txt` holds one entry per line.
  - An entry is one of:
    - an exact path;
    - a folder ending in `/`, which covers everything under it;
    - a pattern in which `*` matches within one path segment and `**` matches any depth.
  - `#` starts a comment line. Blank lines are ignored.
  - These lines are refused, naming the line number:
    - a path that starts with `/`;
    - a path that holds a `..` segment, a backslash, or a space at either end;
    - a path that is `**` alone.
  - Tests: "crucial: a bad list line fails the check"; "crucial: exact, folder and pattern entries match as written".
- **R2 The anchor.**
  - The anchor is the oldest commit reachable from HEAD that added `plan/crucial-paths.txt`.
  - If HEAD has no such file, the check fails with "plan/crucial-paths.txt is missing".
  - Only commits that descend from the anchor are checked (`git rev-list --ancestry-path <anchor>..HEAD`). Older history is never judged by a rule it did not know.
  - Test: "crucial: commits older than the list are not judged".
- **R3 Hands commits.**
  - The hands' commits are those whose message has a line that starts with `Co-Authored-By: Claude Sonnet` or `Co-Authored-By: Claude Haiku`, in any letter case.
  - For each such commit after the anchor, every path it adds, changes or deletes against its first parent is read with renames off, so a rename shows both of its paths.
  - The commit fails the check if any of those paths matches the list in force at its first parent. If the list is absent there, the list in the commit itself is used.
  - The message names the short commit id, the path and the entry that matched. All failures are reported, not only the first.
  - Tests:
    - "crucial: a hands commit to a crucial path fails";
    - "crucial: a head commit to a crucial path passes";
    - "crucial: a hands commit to an ordinary path passes";
    - "crucial: a hands rename out of a crucial path fails";
    - "crucial: a hands change to the list itself fails";
    - "crucial: the list in force at the parent is used".
- **R4 Task lines carry a builder.**
  - A task line is a line of a `specs/*/tasks.md` file that starts with `- [ ]`, `- [x]` or `- [X]`, then a space and a task id `T` followed by digits.
  - The line must carry exactly one `[head]` or `[hands]` among the bracket groups that follow the id, before the first word that is not in brackets.
  - This applies to every task line that `git blame` attributes to a commit after the anchor, or to no commit yet (an uncommitted line). Older lines are exempt until someone touches them.
  - A failure names the file, the line number and the reason: no tag, or both tags.
  - Tests:
    - "crucial: an untagged new task line fails";
    - "crucial: a task line with both tags fails";
    - "crucial: an old untagged task line is exempt";
    - "crucial: an uncommitted untagged task line fails".
- **R5 The gate runs the check and fails closed.**
  - `node scripts/gate.mjs check` runs `node scripts/crucial.mjs check`.
  - A non-zero exit, a crash or a missing script fails the gate, and the gate shows the check's message.
  - Tests: "gate: a crucial-check failure fails the gate"; "gate: a crucial-check crash fails the gate".
- **R6 Git reads ignore user settings.** Every git call runs with `GIT_CONFIG_GLOBAL=/dev/null` and `GIT_CONFIG_NOSYSTEM=1`. That way rename detection, colour or a diff driver set by the user cannot change what the check sees.
  - Test: "crucial: user diff settings do not hide a path".

## The first list (written by this pocket)
- The rules and the register: `GODS-PLAN.md`, `CLAUDE.md`, `docs/CLAUDE-DETAIL.md`, `plan/02-decision-register.md`.
- The crucial test itself: `plan/crucial-paths.txt`, `plan/crucial-test.md`, `plan/crucial-units.csv`.
- The proof system (kind 8): the gate, mutation runner, red-log judge, suite reporter, card checker and crucial check, their tests, and the defect lists that prove them.
- The budget code: `scripts/budget.py`, `scripts/cost-report.py`, the cost ledger, and their tests.
- `scripts/test/known-red.json`, because excusing a failure is crucial.
- The security lint: `scripts/mobile-lint.mjs` and its tests.
- Each new crucial unit adds its own paths when the head writes its plan (Rule 50). App paths are not listed yet, because no app unit has started.

## Out of scope
- A hands commit that leaves out its trailer. The check trusts the trailer, and every hands brief requires it.
- `scripts/test/test-names.json`. The hands add test names in ordinary pockets, and a removed name shows in review.
- The band itself: `scripts/budget.py share` reports it.
- Waivers. A hands commit that touched a crucial path is dropped from its unmerged branch, and the head rebuilds that work. The merge gate keeps such a commit out of `tribe`.

## How success is measured
- The suite is green. `node scripts/gate.mjs check` prints gate_ok true on the real repository.
- `mutate.mjs` on `specs/P001-A.CRUCIAL/defects/crucial.json` shows 0 survivors, including the reviewers' plants.
- On the real history the check passes: no hands commit since the anchor touches a crucial path.

## Assumptions
- [inferred] In a shallow clone, the oldest commit present shows every file as added, so it becomes the anchor. The check covers the commits that are present.
- [inferred] The head's merges carry the head's trailer or none, so a merge commit is judged like any other commit.
