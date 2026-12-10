# P001-A.CRUCIAL: crucial files stay with the head, checked by the gate (D-208)

Rules served: GODS-PLAN.md Rules 29 to 33 (who builds what; the band; trials), 50 (each task line names its file paths) and 60 (machines before models). Decision D-208 and `plan/crucial-test.md`. The whole unit is crucial (kind 8, the proof system), so the head builds all of it.

## What the orchestrator can do after this unit
1. Trust the gate, not memory, on one point: no commit signed by the hands has changed a crucial file.
2. Trust that every task line written or changed since D-208 carries one builder tag, and that the tag agrees with the crucial list.

## Requirements (each with the test that proves it, by name)
The check lives in `scripts/crucial.mjs`; its tests are in `scripts/test/crucial.test.mjs`. Each test builds its own temporary repository.

- **R1 The list.** `plan/crucial-paths.txt` holds one entry per line. An entry is one of three things:
  - an exact path;
  - a folder ending in `/`, which covers everything under it;
  - a pattern. In a pattern:
    - `*` matches within one path segment;
    - `**/` matches zero or more whole segments, so `a/**/b` matches `a/b` and `a/x/y/b`;
    - a final `**` matches everything under its folder, so `apps/**` matches `apps/x/y`.

  How the file is read:
  - A `\r` at the end of a line is dropped. `#` starts a comment line, and blank lines are ignored.
  - A line is refused, with its number named, if it starts with `/`, holds a `..` segment or a backslash, has a space at either end, or is `**` alone.
  - An entry that matches no tracked file is printed as a warning, not a failure, because a plan may list a file before it exists.
  - If the file is missing, the check fails with "plan/crucial-paths.txt is missing".

  Tests:
  - "crucial: a bad list line fails the check";
  - "crucial: exact, folder and pattern entries match as written";
  - "crucial: a/**/b matches a/b and a/x/y/b, and apps/** matches below apps";
  - "crucial: CRLF entries match and unmatched entries warn";
  - "crucial: a missing list fails the check".
- **R2 The anchor.**
  - The anchor is the oldest commit on HEAD's first-parent chain whose tree holds `plan/crucial-paths.txt`.
  - Every commit in `<anchor>..HEAD` is judged: every commit the anchor does not reach, including commits on branches forked before the anchor.
  - The list in force for a commit is the one at its first parent. If the first parent has no list, the anchor's list applies.
  - Tests:
    - "crucial: commits the anchor reaches are not judged";
    - "crucial: a hands commit on a branch forked before the anchor fails";
    - "crucial: a list added on a side branch does not move the anchor";
    - "crucial: the list in force at the parent is used".
- **R3 Hands commits.**
  - A hands commit is one whose message has a line that starts with `Co-Authored-By: Claude Sonnet` or `Co-Authored-By: Claude Haiku`, in any letter case.
  - **An ordinary commit:** every path it adds, changes or deletes against its first parent is judged, with renames off, so a rename shows both paths. It fails if a judged path matches the list in force.
  - **A merge:** for each listed path, take the parents' merge base. For every parent whose version of the path differs from the base, the merge's version must equal that parent's. With more than one merge base, any listed path that differs between the merge and any parent fails.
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
    - "crucial: a hands merge of tribe that brings crucial changes passes";
    - "crucial: a hands merge that keeps an old crucial file fails";
    - "crucial: a hands merge that changes a crucial file neither side changed fails" (added by the builder: the stricter reading, in the assumptions);
    - "crucial: a hands merge with two merge bases fails on a crucial path that differs from any parent" (added by the builder).
- **R4 Task lines carry one builder tag that agrees with the list.**
  - A task line is a line of a `specs/*/tasks.md` file that starts with `- [ ]`, `- [x]` or `- [X]`, then a space and a task id: `T` followed by digits.
  - Its tags are the bracket groups after the id, up to the first word that is not in brackets.
  - The line must carry exactly one of `[head]`, `[head-band]`, `[hands]` and `[overview]`.
  - A path is a backticked text with no whitespace that either holds a `/` or names a tracked file (Rule 50: a task line names its files).
  - A builder line (any tag but `[overview]`):
    - names at least one path;
    - has no word outside backticks that holds a `/`.
  - The paths must agree with the tag:
    - every path on a `[head]` line matches the list, except paths under `evidence/` and `specs/`, which hold the pocket's proofs and documents;
    - no path on a `[hands]` or `[head-band]` line matches the list.
  - The rule applies to every line whose last change (by `git blame`) is in a commit the anchor does not reach, and to uncommitted lines. Ticking a box is a change.
  - A failure names the file, the line number and the reason.
  - Tests:
    - "crucial: an untagged new task line fails";
    - "crucial: a task line with two builder tags fails";
    - "crucial: an old untagged task line is exempt";
    - "crucial: an old untagged line fails once its box is ticked";
    - "crucial: an untagged line from a branch forked before the anchor fails";
    - "crucial: an uncommitted untagged task line fails";
    - "crucial: a [head] task naming an unlisted path fails, except under evidence/ and specs/";
    - "crucial: a [hands] task naming a crucial path fails";
    - "crucial: a builder line with no path fails";
    - "crucial: a path outside backticks fails";
    - "crucial: a backticked command is not a path".
- **R5 The gate runs the check and fails closed.**
  - `node scripts/gate.mjs check` runs `node scripts/crucial.mjs check`.
  - A non-zero exit, a crash or a missing script fails the gate, and the gate shows the check's message. Warnings are shown but do not fail.
  - Tests:
    - "gate: a crucial-check failure fails the gate";
    - "gate: a crucial-check crash fails the gate";
    - "gate: a missing crucial script fails the gate".
- **R6 Git cannot be fooled (amended 11 Dec by the head: the hardened practice of P001-A.GP and D-211).**
  - Every git call goes through `scripts/hardened-git.mjs` (P001-A.GP R60, R65): the caller's `GIT_` variables are dropped; `GIT_NO_REPLACE_OBJECTS=1`, `GIT_GRAFT_FILE=/dev/null`, `GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL=/dev/null` and `GIT_ATTR_NOSYSTEM=1` are set; every call carries its `-c` settings (hooks, fsmonitor, attributes file, commit-graph, signatures, the graft advice). The check adds `-c blame.ignoreRevsFile=` to blame, `--no-ext-diff --no-renames` to every diff, and `-z` wherever paths are read. [Builder, T005, measured on git 2.43: the `-c` value alone clears nothing, so blame also takes `--ignore-revs-file=`; row 10.]
  - A shallow clone is normal work (a cloud session clones 50 commits by default). The check needs the history from the anchor to HEAD: it passes in a shallow clone when the anchor is in the clone and no boundary commit (listed in the file `rev-parse --git-path shallow` names) is the anchor or comes after it; otherwise it fails, naming the fetch to run (`git fetch --deepen=<n>` or `--unshallow`).
  - The spec lists every git call of the check with its inputs outside HEAD and their guards, as P001-A.GP's table does (R65). Deliberate tampering with git's internals is a known limit (D-211).
  - Tests:
    - "crucial: user diff settings do not hide a path";
    - "crucial: repo settings and replace refs do not hide a change";
    - "crucial: a graft file does not hide a commit";
    - "crucial: a shallow clone that holds the anchor's history passes, and one that does not fails, naming the fetch";
    - "crucial: blame.ignoreRevsFile does not give a changed line to an older commit" (T005, red log P001-A.CRUCIAL.r4);
    - "crucial: the caller's GIT_ variables reach neither a merge nor the shallow check" (T005).
- **R7 The band reads the tags.**
  - `scripts/budget.py share` counts `[head]` and `[head-band]` lines as the head's pockets and `[hands]` lines as the hands'. It skips `[overview]`.
  - `budget.py target` prices `[head-band]` lines at the head's rate. It skips `[overview]`, because Rule 22 already counts the card and the reviews.
  - Tests:
    - "budget: share skips overview lines and counts head-band as head";
    - "budget: target skips overview lines";
    - "budget: target prices head-band at the head's rate".

## Git calls and their inputs (R6)
Every git call of `scripts/crucial.mjs check`, all through `scripts/hardened-git.mjs`; what of its output the check reads; every input outside HEAD that could change that output, and its guard. The guards are those of P001-A.GP's table: a flag, plumbing with `-z` or a fixed format, a byte check in Node, a refusal, or "cannot change" with the reason. "Measured" means tried on git 2.43 while T001 was built. The check reads files in Node too: `plan/crucial-paths.txt`, each `specs/<folder>/tasks.md` and the shallow file.

| # | Call | Output read | Inputs outside HEAD that could change it, each with its guard |
|---|---|---|---|
| 0 | Every call: the runner's `-c` settings (fsmonitor, hooks, attributes file, commit-graph, signatures) and its five variables | (each row below) | As P001-A.GP's row 0: the caller's `GIT_` variables are dropped (GIT_DIR, GIT_WORK_TREE, GIT_INDEX_FILE, GIT_CONFIG_COUNT and its keys, GIT_CONFIG_PARAMETERS, GIT_GRAFT_FILE and every other); replace refs, grafts, system and global config are off; a `-c` setting outranks the same key from a file. Tests: "user diff settings do not hide a path" (GIT_DIR and the others name a clean repository; the user's config and GIT_CONFIG_* set diff settings), "repo settings and replace refs do not hide a change", "a graft file does not hide a commit" (`.git/info/grafts`, and GIT_GRAFT_FILE naming it). |
| 1 | `ls-files -z` | the tracked paths: an entry that matches none warns (R1); a backticked name with no `/` is a path when it is one (R4) | The index: what the next commit holds; only its paths are read. GIT_INDEX_FILE: dropped. `core.quotePath`: `-z`. |
| 2 | `rev-list --first-parent HEAD` | HEAD's first-parent chain, for the anchor | Replace refs, grafts: the variables. The commit-graph: flag. A shallow clone: row 5. `log.*`, `pretty.*`: rev-list reads none, and only ids are printed. |
| 3 | `cat-file --batch-check`, input `<commit>:plan/crucial-paths.txt` for each chain commit and for each hands commit's first parent, and `HEAD:specs/<folder>/tasks.md` | a blob id, or none (missing, or not a blob) | The object store: a rewritten object is a known limit (D-211). Replace refs: variable. The output format is the default, which no setting changes. A folder name that holds a newline would split its input line: no normal work makes one (known limit). |
| 4 | `cat-file blob <id>` | the list in force at a commit | Raw bytes: no filter or textconv applies to `cat-file blob`. The object store: known limit. |
| 5 | `rev-parse --git-path shallow`, then the file it names, read in Node; `merge-base --is-ancestor <boundary> <anchor>` | the boundary commits; whether the anchor reaches each | GIT_DIR, GIT_COMMON_DIR: dropped. The shallow file is git's own record of the clone's boundary; a forged one is tampering (known limit). Replace refs, grafts: variables; the commit-graph: flag. A boundary that is the anchor, or that the anchor does not reach, fails the check (test: "a shallow clone that holds the anchor's history passes, and one that does not fails, naming the fetch"). |
| 6 | `rev-list --no-commit-header --encoding=UTF-8 --format=%x00%H %P%x00%B <anchor>..HEAD` | each judged commit's id, parents and message | `i18n.logOutputEncoding`: flag `--encoding=UTF-8` (measured: UTF-16 output otherwise, which hid the trailer); a commit's own `encoding` header: re-encoded to UTF-8 by the same flag. `format.pretty`, `pretty.*`, `log.*`, notes, mailmap: cannot change, the format is explicit and `%B` is the raw message. Replace refs: variable (a replaced commit loses its trailer in the test); grafts: variables (a graft hides a commit in the test); the commit-graph: flag. NUL in a message: git refuses to make one. |
| 7 | `diff-tree -r -z --root --no-commit-id --name-only --no-renames --no-ext-diff --ignore-submodules=none <commit>` | every path an ordinary hands commit adds, changes or deletes against its first parent (a root commit against nothing) | `ignore = all` in `.gitmodules`, `submodule.<name>.ignore`, `diff.ignoreSubmodules`: flag `--ignore-submodules=none` (measured: `.gitmodules` alone hid a gitlink). `diff.renames`: diff-tree reads none (measured); `--no-renames` is kept as R6 asks. `diff.external`, GIT_EXTERNAL_DIFF: `--name-only` runs no driver; `--no-ext-diff` is kept as R6 asks. `diff.relative`: the check runs from the root, and plumbing reads none. `diff.orderFile`: order only. `core.quotePath`: `-z` (test: a path with a space and a non-ASCII letter). |
| 8 | `merge-base --all --octopus <parents>` | the merge bases of a hands merge (exit 1: none) | As row 5. |
| 9 | `ls-tree -r -z <commit>` | mode, type, id and path of every file of a hands merge, its parents and its one base | As P001-A.GP's row 3. |
| 10 | `-c blame.ignoreRevsFile= blame --ignore-revs-file= --porcelain --no-textconv -- <tasks file>` | each line's last commit (all zeros: not committed) and its text | `blame.ignoreRevsFile`: flag `--ignore-revs-file=` (test). Measured: `-c blame.ignoreRevsFile=` alone clears nothing, since git reads the values in sorted order and the empty one comes first; the empty command-line value comes after them all and clears the list. A file named in the config that does not exist stops blame (exit 128), so the check fails closed. Textconv (`diff.<driver>.textconv` with a `diff=` attribute): `--no-textconv` (measured: blame applies textconv by default). Clean filters, eol conversion (`core.autocrlf`, `text` and `eol` attributes in `.gitattributes` or `.git/info/attributes`) and `core.worktree`: the byte check, blame's text lines must equal the file's bytes read in Node, else a failure that names the file (test: a clean filter). `diff.indentHeuristic`: blame reads it, but it can only move a line among lines of the same text: a new or changed line has text that no parent version has, so it stays with its commit. `diff.algorithm`: blame does not read it (measured: a bogus value passes). `i18n.logOutputEncoding`: porcelain prints its summaries unconverted (measured). `core.abbrev`, `blame.date`, `blame.showEmail`, `blame.blankBoundary`, `blame.showRoot`, `blame.coloring`, `blame.mark*`, `color.*`: cannot change, the porcelain bytes were the same with each set (measured). In a shallow clone, a boundary commit takes the lines older than it; row 5 makes every boundary older than the anchor, so those lines are exempt either way. |

Known limits (D-211: deliberate tampering): a loose object rewritten under its own id, a forged shallow file, and a folder name that holds a newline.

## Defect list (T005)
- `specs/P001-A.CRUCIAL/defects/crucial.json`: 109 defects, 101 on `scripts/crucial.mjs` (every rule and branch of R1 to R4 and R6, the result line and the usage) and 8 on `scripts/budget.py` (R7); its test is `scripts/test/crucial.test.mjs` with `scripts/test/budget.test.mjs`, and it binds `scripts/hardened-git.mjs`. Evidence: `evidence/P001-A.CRUCIAL.mut-crucial/mutations.json`. The gate call (R5) joins the list with T003.
- Tests added in T005 for defects the first tests let live (each found by reading the plants against the tests, the last by a trial run):
  - "crucial: the anchor's list judges a commit whose first parent holds none";
  - "crucial: a hands merge where both sides changed a crucial file differently fails";
  - "crucial: a hands octopus merge is judged against the base of all its parents";
  - "crucial: a CRLF task line is judged";
  - "crucial: a git error stops the check";
  - "crucial: any command but check is refused";
  - "crucial: tags are case-sensitive, and a word with more than tags ends them";
  - "crucial: the caller's GIT_ variables reach neither a merge nor the shallow check";
  - "crucial: blame.ignoreRevsFile does not give a changed line to an older commit".
- A real gap the plants found: with only `-c blame.ignoreRevsFile=`, a line that an ignored commit changed was given to the commit before it. The last test above failed on the code (red log P001-A.CRUCIAL.r4); blame now takes `--ignore-revs-file=` (row 10).
- Not planted, because each is equivalent on every input the check can meet:
  - dropping `-c blame.ignoreRevsFile=`: it clears nothing (row 10); it stays because R6 names it;
  - dropping `--no-renames` from diff-tree: diff-tree finds renames only with `-M` and does not read `diff.renames` (measured);
  - dropping `--no-ext-diff` from diff-tree: with `--name-only` no diff text is made, so no external diff runs;
  - `.+` for `.*` in a final `**`: a tracked path never ends in `/`;
  - `[^/]*` for `[^/]+` in a `**/` segment: a tracked path never holds an empty segment;
  - dropping the sort of the shallow boundaries: git writes the shallow file sorted by id (measured);
  - `${c.parents[0]}` for `${c.parents[0] ?? anchor}` in the list-in-force lookup: for a root commit `undefined:<list>` names nothing, so the anchor's list applies as before.

## The first list (T002 writes it)
- **What counts:**
  - "Read or run" means the program and config files that the gate, `make test`, lint and the scans load or execute. It does not mean the files they check.
  - T002 classifies every tracked file under `scripts/`, `apps/`, `packages/`, `db/`, `plan/` and `docs/`, and at the root, by the twelve kinds of `plan/crucial-test.md`.
  - Each file gets one line in `evidence/P001-A.CRUCIAL/list-derivation.txt`: the path, then its kind, or "ordinary" with a reason.
- **At least these entries:**
  - **Rules and register:** `GODS-PLAN.md`, `CLAUDE.md`, `AGENTS.md`, `docs/CLAUDE-DETAIL.md`, `plan/02-decision-register.md`, `plan/conflicts.md`, `plan/crucial-paths.txt`, `plan/crucial-test.md`, `plan/crucial-units.csv`.
  - **Gate, build and config:** `scripts/gate.mjs`, `gate.config.json`, `Makefile`, `package.json`, `package-lock.json`, `tsconfig.base.json`, `eslint.config.mjs`.
  - **Proof and scan scripts:**
    - `scripts/redlog.mjs`, `scripts/mutate.mjs`, `scripts/planted.mjs`, `scripts/summaries.mjs`, `scripts/crucial.mjs`;
    - `scripts/suite.mjs`, `scripts/suite-events.mjs`, `scripts/suite-check.mjs`;
    - `scripts/scan-logs.mjs`, `scripts/secret-scan.sh`, `scripts/scan-allowlist.json`, `scripts/numbers-lint.mjs`, `scripts/doubles.mjs`, `scripts/briefing-check.mjs`, `scripts/mobile-lint.mjs`;
    - `scripts/pg-bootstrap.sh`, `scripts/test-db.sh`, `packages/contracts/scripts/check.mjs`.
  - **Budget code:** `scripts/budget.py`, `scripts/cost-report.py`, `plan/cost-ledger.csv`.
  - **Their tests:**
    - `scripts/test/gate.test.mjs`, `mutate.test.mjs`, `planted.test.mjs`, `evidence.test.mjs`, `tools.test.mjs`, `summaries.test.mjs`, `suite.test.mjs`, `mobile-lint.test.mjs`, `budget.test.mjs`, `cost-report.test.mjs`, `crucial.test.mjs`, `p001-verify-steps.test.mjs`, `p007-contract.test.mjs` and `p007-issuer.test.mjs`, each under `scripts/test/`;
    - `scripts/test/known-red.json`.
    - T002 adds any other test file that runs a listed script.
  - **Defect lists:** `specs/P001-A.GP-tools/defects/gate.json`, `budget.json`, `summaries.json`, and `specs/P001-A.CRUCIAL/defects/`.
  - **Crucial evidence:**
    - `evidence/redlogs/P001-A.GP.r*`, `evidence/redlogs/P001-A.SUITE.*`, `evidence/redlogs/P001-A.CRUCIAL.*`;
    - `evidence/P001-A.GP.mut-gate/`, `evidence/P001-A.GP.mut-budget/`, `evidence/P001-A.GP.mut-summaries/`, and `evidence/P001-A.CRUCIAL.mut-*/` (T005);
    - `evidence/P001-A.GP/gate-tests.txt`, `mutate-tests.txt`, `budget-tests.txt`, `summaries-tests.txt`;
    - `evidence/P001-A.SUITE/`, `evidence/P001-A.CRUCIAL/`.
  - **App code and its tests:** `apps/api/`, `apps/worker/`, `apps/issuer/`, `apps/shim/server.py`, `packages/policy/`, `packages/contracts/`, `packages/validators/`, `db/`.
  - **Legacy folders, until S4 moves them:** `backend/`, `frontend/`, `mobile/`, `test_reports/`.
- **Later units:** each new crucial pocket adds its own files, red logs and evidence in the commit that writes its task line.

## Out of scope
- A hands commit that leaves out its trailer. The check trusts the trailer, and every hands brief requires it.
- `scripts/test/test-names.json`. The hands add test names in ordinary pockets, and a removed name shows in review.
- Waivers. A hands commit that touched a crucial path is dropped from its unmerged branch, and the head rebuilds that work. The merge gate keeps such a commit out of `tribe`.

## How success is measured
- The suite is green, and `node scripts/gate.mjs check` prints gate_ok true on the real repository.
- `mutate.mjs` on `specs/P001-A.CRUCIAL/defects/crucial.json` shows 0 survivors, including the reviewers' plants.
- On the real history the check passes, with no hands commit to a listed path since the anchor.

## Assumptions
- [inferred] Task lines from before D-208 keep the tag they have, or none, until they are changed. They record who really built them.
- [chosen by the builder, 11 Dec; the stricter readings where the rules above are open]
  - No anchor yet (the list is only in the working tree): no commit is judged, and every uncommitted task line is, against the working-tree list. In a shallow clone with no anchor, the check fails, since the anchor may lie beyond the clone.
  - A boundary commit "comes after" the anchor when the anchor does not reach it, a boundary on another branch included. The fetch named is `git fetch --unshallow`.
  - A hands merge: where no parent changed a listed path from the single merge base, the merge keeps the base's version. Where parents changed it differently, it cannot keep both, so it fails. An octopus merge takes the octopus merge base.
  - A list in force (at a first parent) that holds a bad line fails each hands commit judged against it; its good entries still apply.
  - A trailer may have spaces or tabs between `Co-Authored-By:`, `Claude` and the model's name.
  - A task line may start with spaces or tabs, as `scripts/budget.py` reads them, and its id need not end its word: `T3:` is a task line whose first word after the id is `:`, so it has no tags.
  - Tags are case-sensitive, and a word that is not all bracket groups (`[head]x`) ends the tags.
  - The paths on a task line are checked against the working-tree list; "a tracked file" is a path in the index.
  - A list line that is only spaces, or that has a tab at either end, is refused as "has a space at either end".
  - When git blame does not read a tasks file's bytes (a filter, an attribute or a work tree elsewhere), the check fails, naming the file, rather than judge lines it cannot see.
