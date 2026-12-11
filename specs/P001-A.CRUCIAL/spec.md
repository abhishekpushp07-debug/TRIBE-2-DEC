# P001-A.CRUCIAL: crucial files stay with the head, checked by the gate (D-208)

Rules served: GODS-PLAN.md Rules 29 to 33 (who builds what; the band; trials), 50 (each task line names its file paths) and 60 (machines before models). Decision D-208 and `plan/crucial-test.md`. The whole unit is crucial (kind 8, the proof system), so the head builds all of it.

## What the orchestrator can do after this unit
1. Trust the gate, not memory, on one point: no commit signed by the hands has changed a crucial file.
2. Trust that every task line written or changed since D-208 carries one builder tag, and that the tag agrees with the crucial list.

## Requirements (each with the test that proves it, by name)
The check lives in `scripts/crucial.mjs`; its tests are in `scripts/test/crucial.test.mjs`. Each test builds its own temporary repository.

- **R1 The list.** `plan/crucial-paths.txt` holds one entry per line. Each entry is normalized before it is matched (X3): `//` and `/./` collapse, a leading `./` goes, and `..` resolves inside the root. An entry is then one of three things:
  - an exact path;
  - a folder ending in `/`, which covers the bare path and everything under it: `a/` matches `a` (a file or a symlink of that name) and `a/x`, not `ab`;
  - a pattern. In a pattern:
    - `*` matches zero or more characters other than `/`;
    - `**/` matches zero or more whole segments, so `a/**/b` matches `a/b` and `a/x/y/b`, and `a/**/` matches every path below `a`;
    - a final `**` is `.*` after its folder, so `apps/**` matches `apps/x/y`, and `crit/**` matches `crit/` written with a slash.

  How the file is read:
  - A `\r` at the end of a line is dropped. `#` starts a comment line, and blank lines are ignored.
  - A line is refused, with its number named, if it starts with `/`, holds a backslash, has a space at either end (an indented `#` line too), holds a ` #` note after its entry, leaves the repository once normalized (`../x`, `a/../..`), names the whole tree (`a/..`, `a/../`), or is `**` or `**/` alone.
  - An entry that matches no tracked file is printed as a warning, not a failure, because a plan may list a file before it exists.
  - If the file is missing, the check fails with "plan/crucial-paths.txt is missing".

  Tests:
  - "crucial: a bad list line fails the check";
  - "crucial: exact, folder and pattern entries match as written";
  - "crucial: a/**/b matches a/b and a/x/y/b, and apps/** matches below apps";
  - "crucial: CRLF entries match and unmatched entries warn";
  - "crucial: a missing list fails the check";
  - "crucial: a/**/ matches every path below a" (X3, red log P001-A.CRUCIAL.r7);
  - "crucial: a folder entry matches the bare path, as a symlink would be" (X3, r7);
  - "crucial: a final ** matches its folder written with a slash" (X3, r7);
  - "crucial: list entries are normalized, and one that leaves the repository is refused" (X3, r7);
  - "crucial: a comment after an entry, or an indented one, is refused" (X6, r7);
  - "crucial: * matches zero characters" (X6, C1 P1).
- **R2 The anchor (pinned, X1).**
  - `plan/crucial-anchor.txt` holds the full id of the commit that added the list, `15325384966d8e0b9a7e3fd3e2696a88f468892c` (T002), and nothing more but a line end (LF or CRLF). It is itself listed, and crucial whatever the lists say (R3).
  - Every commit HEAD reaches and the anchor does not (`<anchor>..HEAD`) is judged, commits on branches forked before the anchor included.
  - The check fails, naming the anchor, when the file is missing or does not hold one full id; when the id is not a commit here (in a shallow clone: not in the clone, with the fetch to run); when HEAD does not reach it (a rebase or an amend rewrote it, or HEAD is on another history); or when the anchor holds no list.
  - The list in force for a commit is the one at its first parent; for a merge, the entries of the lists at all its parents together (X2). A parent without a list, or a root commit, takes the anchor's list.
  - Tests:
    - "crucial: commits the anchor reaches are not judged";
    - "crucial: a hands commit on a branch forked before the anchor fails";
    - "crucial: a list added on a side branch does not move the anchor";
    - "crucial: the list in force at the parent is used";
    - "crucial: a pre-anchor hands branch that merges main and then changes a crucial file fails, on the branch and after main fast-forwards to it" (X1, red log P001-A.CRUCIAL.r5);
    - "crucial: a rebase that rewrites the anchor fails, naming the anchor" (X1, r5);
    - "crucial: a missing or malformed anchor file fails the check" (X1, r5);
    - "crucial: an anchor id that names a tree or a file, not a commit, fails" (X6, red log P001-A.CRUCIAL.r9);
    - "crucial: a hands commit that adds or changes the list fails" (X1);
    - "crucial: a hands commit that changes the anchor file fails" (X1).
- **R3 Hands commits.**
  - A hands commit is one whose message has a line that starts with `Co-Authored-By: Claude Sonnet` or `Co-Authored-By: Claude Haiku`, in any letter case.
  - **An ordinary commit:** every path it adds, changes or deletes against its first parent is judged, with renames off, so a rename shows both paths. It fails if a judged path matches the list in force.
  - **A merge:** for each path that the lists of its parents list (X2), in the merge or in any parent, take the parents' merge base. For every parent whose version of the path differs from the base, the merge's version must equal that parent's. With more than one merge base, any listed path that differs between the merge and any parent fails. With no merge base (unrelated histories), every listed path in the merge or its parents fails: the head merges unrelated histories (X7).
  - `plan/crucial-paths.txt` and `plan/crucial-anchor.txt` are crucial paths for every hands commit, a merge included, whatever the lists say (X2: a merge's own change to the list is a change to a crucial path).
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
    - "crucial: a hands merge with two merge bases fails on a crucial path that differs from any parent" (added by the builder);
    - "crucial: a hands merge keeps a path main newly listed only as main changed it" (X2, A1-2, red log P001-A.CRUCIAL.r6);
    - "crucial: a hands merge is judged against every parent's list" (X2, C1-3, r6);
    - "crucial: a hands merge's own change to the list fails" (X2, r6);
    - "crucial: a hands merge with no merge base fails on every crucial path" (X7, C1-8, r6);
    - "crucial: a hands octopus merge that drops a third parent's crucial change fails" (X6, C1-2, C1 P8);
    - "crucial: a hands merge that adds a crucial file neither parent has fails" (X6, A1 plant B);
    - "crucial: a folder at the list's path in a parent holds no list, so the anchor's applies" (X6).
- **R4 Task lines carry one builder tag that agrees with the list.**
  - A task line is a line of a `specs/*/tasks.md` file that matches `^[ \t]*- \[[ xX]\] T\d+[a-z]*` (X5): a box, then a space and a task id, `T`, digits, then lower-case letters (`T7a`).
  - Its tags are the bracket words right after the id, up to the first word that is not all bracket groups. One reader, `scripts/task-lines.mjs`, finds the task lines and their tags for this check and for `scripts/budget.py` (R7).
  - The line must carry exactly one of `[head]`, `[head-band]`, `[hands]` and `[overview]`.
  - A path is a backticked text with no whitespace (a space, a tab or a line end) that either holds a `/` or names a tracked file (Rule 50: a task line names its files). Before it is matched it loses a trailing `:<line>` or `:<line>-<line>` and is normalized as list entries are (X3); one that leaves the repository (`../x`, `/etc/x`) fails.
  - A builder line (any tag but `[overview]`):
    - names at least one path;
    - has no word outside backticks that holds a `/`.
  - The paths must agree with the tag:
    - every path on a `[head]` line matches the list, except paths under `evidence/` and `specs/` (the slash included: `evidence.txt` is not exempt), which hold the pocket's proofs and documents;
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
    - "crucial: a backticked command is not a path";
    - "crucial: task-line paths are normalized before matching" (X3, red log P001-A.CRUCIAL.r7);
    - "crucial: the evidence and specs exemption needs the slash" (X3, r7);
    - "crucial: a tab inside backticks is not a path" (X3, C1 P6);
    - "crucial: an absolute path on a task line leaves the repository" (X3);
    - "crucial: task paths are judged against the working-tree list" (X6, A1 plant E);
    - "crucial: SUITE's T7a to T7e task lines pass" (X5, red log P001-A.CRUCIAL.r8);
    - "crucial: task-lines.mjs refuses no file, and a file it cannot read" (X5).
- **R5 The gate runs the check and fails closed.**
  - `node scripts/gate.mjs check` runs `node scripts/crucial.mjs check`.
  - A non-zero exit, a crash or a missing script fails the gate, and the gate shows the check's message. Warnings are shown but do not fail.
  - Tests:
    - "gate: a crucial-check failure fails the gate";
    - "gate: a crucial-check crash fails the gate";
    - "gate: a missing crucial script fails the gate".
- **R6 Git cannot be fooled (amended 11 Dec by the head: the hardened practice of P001-A.GP and D-211).**
  - Every git call goes through `scripts/hardened-git.mjs` (P001-A.GP R60, R65): the caller's `GIT_` variables are dropped; `GIT_NO_REPLACE_OBJECTS=1`, `GIT_GRAFT_FILE=/dev/null`, `GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL=/dev/null` and `GIT_ATTR_NOSYSTEM=1` are set; every call carries its `-c` settings (hooks, fsmonitor, attributes file, commit-graph, signatures, the graft advice). The check adds `-c blame.ignoreRevsFile=` to blame, `--no-ext-diff --no-renames` to every diff, and `-z` wherever paths are read. [Builder, T005, measured on git 2.43: the `-c` value alone clears nothing, so blame also takes `--ignore-revs-file=`; row 10.]
  - A shallow clone is normal work (a cloud session clones 50 commits by default). The check needs the history from the anchor to HEAD: it passes in a shallow clone when the pinned anchor is in the clone and no boundary commit (listed in the file `rev-parse --git-path shallow` names, which a linked worktree shares with its clone) is the anchor or comes after it; otherwise it fails, naming the fetch to run (`git fetch --unshallow`).
  - The spec lists every git call of the check with its inputs outside HEAD and their guards, as P001-A.GP's table does (R65). Deliberate tampering with git's internals is a known limit (D-211).
  - Tests:
    - "crucial: user diff settings do not hide a path";
    - "crucial: repo settings and replace refs do not hide a change";
    - "crucial: a graft file does not hide a commit";
    - "crucial: a shallow clone that holds the anchor's history passes, and one that does not fails, naming the fetch";
    - "crucial: blame.ignoreRevsFile does not give a changed line to an older commit" (T005, red log P001-A.CRUCIAL.r4);
    - "crucial: the caller's GIT_ variables reach neither a merge nor the shallow check" (T005);
    - "crucial: a linked worktree of a shallow clone reads the clone's shallow file" (X6, A1 plant A).
- **R7 The band reads the tags.**
  - `scripts/budget.py` reads task lines through `scripts/task-lines.mjs`, the reader of R4 (X5), which it runs with `node`; a reader error stops it (exit 2).
  - `budget.py share` counts the ticked task lines with exactly one builder tag: `[head]` and `[head-band]` as the head's pockets, `[hands]` as the hands'. It skips `[overview]`.
  - `budget.py target` stops on a task line without exactly one builder tag, prices `[head-band]` lines at the head's rate, and skips `[overview]`, because Rule 22 already counts the card and the reviews.
  - Tests:
    - "budget: share skips overview lines and counts head-band as head";
    - "budget: target skips overview lines";
    - "budget: target prices head-band at the head's rate";
    - "budget: share counts only task lines whose tags follow the id" (X5, A1-5, red log P001-A.CRUCIAL.r8);
    - "budget: target reads task lines as the crucial check does" (X5, C1-5, r8);
    - "budget: target without a tasks file stops, and share with none counts nothing" (X5).

## Git calls and their inputs (R6)
Every git call of `scripts/crucial.mjs check`, all through `scripts/hardened-git.mjs`; what of its output the check reads; every input outside HEAD that could change that output, and its guard. The guards are those of P001-A.GP's table: a flag, plumbing with `-z` or a fixed format, a byte check in Node, a refusal, or "cannot change" with the reason. "Measured" means tried on git 2.43 while T001 was built. The check reads files in Node too: `plan/crucial-paths.txt`, `plan/crucial-anchor.txt`, each `specs/<folder>/tasks.md` and the shallow file. `scripts/task-lines.mjs` makes no git call. Changed after the crucial review (X8): row 2, the first-parent chain, is gone with the anchor rule it served; rows 2a and 3 read the pinned anchor; row 8 fails a merge with no base.

| # | Call | Output read | Inputs outside HEAD that could change it, each with its guard |
|---|---|---|---|
| 0 | Every call: the runner's `-c` settings (fsmonitor, hooks, attributes file, commit-graph, signatures) and its five variables | (each row below) | As P001-A.GP's row 0: the caller's `GIT_` variables are dropped (GIT_DIR, GIT_WORK_TREE, GIT_INDEX_FILE, GIT_CONFIG_COUNT and its keys, GIT_CONFIG_PARAMETERS, GIT_GRAFT_FILE and every other); replace refs, grafts, system and global config are off; a `-c` setting outranks the same key from a file. Tests: "user diff settings do not hide a path" (GIT_DIR and the others name a clean repository; the user's config and GIT_CONFIG_* set diff settings), "repo settings and replace refs do not hide a change", "a graft file does not hide a commit" (`.git/info/grafts`, and GIT_GRAFT_FILE naming it). |
| 1 | `ls-files -z` | the tracked paths: an entry that matches none warns (R1); a backticked name with no `/` is a path when it is one (R4) | The index: what the next commit holds; only its paths are read. GIT_INDEX_FILE: dropped. `core.quotePath`: `-z`. |
| 2a | `merge-base --is-ancestor <anchor> HEAD` (X1) | whether HEAD reaches the pinned anchor (exit 1: no, and the check fails naming it) | Replace refs, grafts: the variables (a graft that hid the anchor's descendants would make the answer no, so the check fails closed). The commit-graph: flag. A shallow clone: the anchor must be in it (row 3, row 5). An exit other than 0 or 1 stops the check. |
| 3 | `cat-file --batch-check`, input the anchor's id (its type), `<anchor>:plan/crucial-paths.txt`, `<parent>:plan/crucial-paths.txt` for each parent of each hands commit (every parent of a merge, X2), and `HEAD:specs/<folder>/tasks.md` | an object's id and type, or none: the anchor must be a commit, a list a blob | The id in `plan/crucial-anchor.txt` is read in Node: one full id of 40 or 64 hex digits and a line end, else the check fails. | The object store: a rewritten object is a known limit (D-211). Replace refs: variable. The output format is the default, which no setting changes. A folder name that holds a newline would split its input line: no normal work makes one (known limit). |
| 4 | `cat-file blob <id>` | the list in force at a commit | Raw bytes: no filter or textconv applies to `cat-file blob`. The object store: known limit. |
| 5 | `rev-parse --git-path shallow`, then the file it names, read in Node; `merge-base --is-ancestor <boundary> <anchor>` | the boundary commits; whether the anchor reaches each | GIT_DIR, GIT_COMMON_DIR: dropped. The shallow file is git's own record of the clone's boundary; a forged one is tampering (known limit). Replace refs, grafts: variables; the commit-graph: flag. A boundary that is the anchor, or that the anchor does not reach, fails the check (test: "a shallow clone that holds the anchor's history passes, and one that does not fails, naming the fetch"). |
| 6 | `rev-list --no-commit-header --encoding=UTF-8 --format=%x00%H %P%x00%B <anchor>..HEAD` | each judged commit's id, parents and message | `i18n.logOutputEncoding`: flag `--encoding=UTF-8` (measured: UTF-16 output otherwise, which hid the trailer); a commit's own `encoding` header: re-encoded to UTF-8 by the same flag. `format.pretty`, `pretty.*`, `log.*`, notes, mailmap: cannot change, the format is explicit and `%B` is the raw message. Replace refs: variable (a replaced commit loses its trailer in the test); grafts: variables (a graft hides a commit in the test); the commit-graph: flag. NUL in a message: git refuses to make one. |
| 7 | `diff-tree -r -z --root --no-commit-id --name-only --no-renames --no-ext-diff --ignore-submodules=none <commit>` | every path an ordinary hands commit adds, changes or deletes against its first parent (a root commit against nothing) | `ignore = all` in `.gitmodules`, `submodule.<name>.ignore`, `diff.ignoreSubmodules`: flag `--ignore-submodules=none` (measured: `.gitmodules` alone hid a gitlink). `diff.renames`: diff-tree reads none (measured); `--no-renames` is kept as R6 asks. `diff.external`, GIT_EXTERNAL_DIFF: `--name-only` runs no driver; `--no-ext-diff` is kept as R6 asks. `diff.relative`: the check runs from the root, and plumbing reads none. `diff.orderFile`: order only. `core.quotePath`: `-z` (test: a path with a space and a non-ASCII letter). |
| 8 | `merge-base --all --octopus <parents>` | the merge bases of a hands merge (exit 1: none, and every listed path fails, X7) | As row 5. |
| 9 | `ls-tree -r -z <commit>` | mode, type, id and path of every file of a hands merge, its parents and its one base | As P001-A.GP's row 3. |
| 10 | `-c blame.ignoreRevsFile= blame --ignore-revs-file= --porcelain --no-textconv -- <tasks file>` | each line's last commit (all zeros: not committed) and its text | `blame.ignoreRevsFile`: flag `--ignore-revs-file=` (test). Measured: `-c blame.ignoreRevsFile=` alone clears nothing, since git reads the values in sorted order and the empty one comes first; the empty command-line value comes after them all and clears the list. A file named in the config that does not exist stops blame (exit 128), so the check fails closed. Textconv (`diff.<driver>.textconv` with a `diff=` attribute): `--no-textconv` (measured: blame applies textconv by default). Clean filters, eol conversion (`core.autocrlf`, `text` and `eol` attributes in `.gitattributes` or `.git/info/attributes`) and `core.worktree`: the byte check, blame's text lines must equal the file's bytes read in Node, else a failure that names the file (test: a clean filter). `diff.indentHeuristic`: blame reads it, but it can only move a line among lines of the same text: a new or changed line has text that no parent version has, so it stays with its commit. `diff.algorithm`: blame does not read it (measured: a bogus value passes). `i18n.logOutputEncoding`: porcelain prints its summaries unconverted (measured). `core.abbrev`, `blame.date`, `blame.showEmail`, `blame.blankBoundary`, `blame.showRoot`, `blame.coloring`, `blame.mark*`, `color.*`: cannot change, the porcelain bytes were the same with each set (measured). In a shallow clone, a boundary commit takes the lines older than it; row 5 makes every boundary older than the anchor, so those lines are exempt either way. |

Known limits (D-211: deliberate tampering): a loose object rewritten under its own id, a forged shallow file, and a folder name that holds a newline.

## Defect list (T005; extended in the fix pass)
- `specs/P001-A.CRUCIAL/defects/crucial.json`: 172 defects, 140 on `scripts/crucial.mjs` (every rule and branch of R1 to R4 and R6, the result line and the usage), 20 on `scripts/task-lines.mjs` (X5) and 12 on `scripts/budget.py` (R7); its test is `scripts/test/crucial.test.mjs` with `scripts/test/budget.test.mjs`, and it binds `scripts/hardened-git.mjs`. Evidence: `evidence/P001-A.CRUCIAL.mut-crucial/mutations.json`. The gate call (R5) joins the list with T003.
- The fix pass rewrote the finds for the new code, planted each new rule of X1 to X7, the three defects that left `specs/P001-A.GP-tools/defects/budget.json` with X5 (on the reader and on budget.py), and every reviewer plant, adapted to the new code: C1 P1 to P8 and A1 A to E and G (X6). Each plant that lived had a killing test first:
  - the tests named under R1 to R4 and R6 with "X6" or a reviewer's plant;
  - "crucial: a folder at the list's path in a parent holds no list, so the anchor's applies" (a list is a file);
  - "crucial: an anchor id that names a tree or a file, not a commit, fails" (red log P001-A.CRUCIAL.r9: the message said "not in this repository" for an object that is there; it now says "not a commit in this repository");
  - and cases added to tests already named: `c#d.txt` (a `#` inside a name is part of the entry), `x/../..` (an entry that is `..` once normalized), a task line indented by a tab, and a `[head]` line naming `/etc/hosts` (a path that leaves the root fails once, for that reason).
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
  - `[^/]*` for `[^/]+` in a `**/` segment: a tracked path never holds an empty segment, and a normalized one neither;
  - dropping the sort of the boundaries outside the anchor's history: git writes the shallow file sorted by id (measured);
  - `[c.parents[0]]` for `[c.parents[0] ?? anchor]` in the parents a list is read from: for a root commit `undefined:<list>` names nothing, so the anchor's list applies and a bad line is named at the anchor, as before.
  - The claim of part 1 that `.+` for `.*` in a final `**` was equivalent is withdrawn (X3, C1-4): `crit/` on a task line tells them apart, and it is planted.

## The first list (T002 writes it)
- **What counts:**
  - "Read or run" means the program and config files that the gate, `make test`, lint and the scans load or execute. It does not mean the files they check.
  - X4 widened it: every file a tool reads by name or by its default search when the gate, `make`, the npm scripts or lint run, measured (each tool run under strace on the real tree), not guessed. A file such a tool only judges (a report the number lint reads, a task line R4 reads, a red log the gate reads) is not its program or settings: a hands change to it is itself judged, so it stays ordinary unless a kind of `plan/crucial-test.md` covers it.
  - T002 classifies every tracked file, in every top-level folder and at the root (X4), by the twelve kinds of `plan/crucial-test.md`.
  - Each file gets one line in `evidence/P001-A.CRUCIAL/list-derivation.txt`: the path, then its kind, or "ordinary" with a reason. The derivation also names each entry that matches no tracked file yet, with the tool that reads it.
- **At least these entries:**
  - **Rules and register:** `GODS-PLAN.md`, `CLAUDE.md`, `AGENTS.md`, `docs/CLAUDE-DETAIL.md`, `plan/02-decision-register.md`, `plan/conflicts.md`, `plan/crucial-paths.txt`, `plan/crucial-anchor.txt` (X1), `plan/crucial-test.md`, `plan/crucial-units.csv`.
  - **Gate, build and config:** `scripts/gate.mjs`, `gate.config.json`, `Makefile`, `package.json`, `package-lock.json`, `tsconfig.base.json`, `eslint.config.mjs`.
  - **Read by default search (X4, measured on this tree):** `GNUmakefile`, `makefile`, `RCS/` and `SCCS/` (make looks for them before `Makefile`); `eslint.config.*`, `.eslintignore`, `eslint-suppressions.json`, `.eslintcache` (ESLint 9.39); `.npmrc`, `npm-shrinkwrap.json` (npm); `.yarnrc`, `.yarnrc.yml` (yarn 1.22 in `mobile/`, up the tree); `**/.gitignore` (the gate, in every folder), `**/.gitattributes`, `.gitmodules`, `.mailmap` (git); `**/node_modules/` (tsc and ESLint resolve from it); `.run/` (make test writes it, make suite and the scans read it); `scripts/*.py`, `scripts/*.pyc`, `scripts/*.so`, `scripts/*/__init__.*` (Python puts the folder of `budget.py`, `cost-report.py` and `legacy-counts.py` first on their import path: a `json.py` there was the `json` budget.py got). No tool read `.nvmrc`, `.node-version` or a `.env` file; `legacy-counts.py` loads `.env` from its working folder, `backend/` (listed).
  - **Named by the review (X4):** `memory/product/TRIBE-BUILD-GUIDE/ROADMAP-100.md` (kind 1: budget.py's caps and forecast read it by name, as summaries.mjs does for the map), `.emergent/cron/` (kind 9: the platform runs it every minute, `dispatch_webhook.sh` sends the webhooks), with `.emergent/crons.yml`, `.emergent/emergent.yml`, `.emergent/markers/` and `.emergent/stripped_env_names`.
  - **What Claude Code reads in every session, the head's included (kind 9):** `.claude/`, `.mcp.json`, `**/CLAUDE.md`.
  - **Proof and scan scripts:**
    - `scripts/redlog.mjs`, `scripts/mutate.mjs`, `scripts/planted.mjs`, `scripts/summaries.mjs`, `scripts/crucial.mjs`, `scripts/task-lines.mjs` (X5);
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
  - **App code and its tests:** `apps/api/`, `apps/worker/`, `apps/issuer/`, `apps/shim/` (X4: the folder, since Python imports from the folder of `server.py` first), `packages/policy/`, `packages/contracts/`, `packages/validators/`, `db/`.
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

## Changes after the crucial review (X1 to X10)
The crucial review of part 1 (commit b349429) found one blocker and seven majors; the head ruled X1 to X8. Each change was driven by a test that failed first (red logs P001-A.CRUCIAL.r5 to r9), or, where the code already held, by a killing test for a reviewer's plant that lived.
- **X1, the anchor is pinned (A1-1, blocker).** The oldest-first-parent rule is gone: a pre-anchor hands branch that merged main became the anchor and nothing was judged, and a rebase below the anchor moved it. `plan/crucial-anchor.txt` holds the T002 commit's full id and is listed; the check judges `<anchor>..HEAD` and fails, naming the anchor, when HEAD does not reach it (R2). Red log r5; tests in R2.
- **X2, a hands merge is judged against all its parents' lists (A1-2, C1-3).** A merge that kept a path main newly listed was judged only by its first parent's list, which lacked it. The lists of all parents are joined, and the list and the anchor file are crucial paths for every hands commit, so a merge's own change to the list fails (R3). Red log r6.
- **X3, paths are normalized on both sides (A1-3, C1-1, C1-4, C1-6, C1 P1, P4, P6).** `a/**/` matched nothing directly below `a`; `./x`, `a//b`, `a/./b`, `x:12` and the bare name of a listed folder (`apps/api`) passed on a `[hands]` line. Entries and task-line paths are normalized (POSIX), `..` resolves inside the root and one that leaves it is refused, a trailing `:<line>` or `:<line>-<line>` goes, a folder entry `X/` is `^X(/|$)`, a final `**` is `.*`, `*` matches zero or more characters, the exemption needs its slash, and a tab or a line end inside backticks makes no path (R1, R4). Red log r7. The claim that `.+` for `.*` in a final `**` was equivalent is withdrawn: `crit/` on a hands line told them apart.
- **X4, the first list grows (A1-4, C1-7).** Every file a tool reads by name or by default search when the gate, make, the npm scripts or lint run, measured under strace; T002 covers every top-level folder; the derivation is regenerated. The new entries are under "The first list".
- **X5, one task-line reader (A1-5, C1-5).** `scripts/task-lines.mjs` reads task lines for R4 and for budget.py's `share` and `target` (R7): `^[ \t]*- \[[ xX]\] T\d+[a-z]*`, tags the bracket words right after the id. SUITE's T7a to T7e lines pass R4. Red log r8 (it covers `scripts/task-lines.mjs`, new). Three defects of `specs/P001-A.GP-tools/defects/budget.json` planted budget.py's old regular expressions; their code moved to the reader, so they left that list (now 53, and it binds `scripts/task-lines.mjs`) and their cases are planted in crucial.json on the reader.
- **X6, killing tests for every plant that lived (A1-6, C1 plants).** C1 P1, P2, P4, P6, P7, P8 and A1 A, B, E, G each have a test (named in R1 to R4 and R6) and are planted in crucial.json with the other reviewer plants and the new rules' own; the list was rerun at the final code to 0 survivors ("Defect list"). One plant found a wrong message: an anchor id that names a tree or a file was "not in this repository"; it is now "not a commit in this repository" (red log r9). For a ` # note` after an entry, the stricter reading: refused (R1).
- **X7, a hands merge of unrelated histories fails (C1-8).** With no merge base, every listed path in the merge or its parents fails; the head merges unrelated histories (R3, assumptions).
- **X8, this section and the git-call table.** Row 2 (the first-parent chain) is gone; row 2a and row 3 read the pinned anchor; row 8 notes X7. D-211 still applies.
- **X9, the Python entries stay (head ruling, 11 Dec).** `scripts/*.py` and the other Python names beside `scripts/budget.py` are listed: Python loads a module from the script's own folder first, so a file there decides what the budget code imports (kind 8). `scripts/progress.py` is a proof tool (D-211), so kind 8 makes it crucial in any case. This does not clash with D-210: D-210 says who builds an ordinary tool script, and a listed script is not ordinary. A new ordinary Python tool goes in a folder of its own, not `scripts/`. The budget scripts are not moved: every Python file beside them is a tool that Opus builds already, so a move would change many references for no gain.
- **X10, the agent files stay listed (head ruling, 11 Dec).** `.claude/`, `.mcp.json` and `**/CLAUDE.md` are listed from Claude Code's documentation [inferred, not measured under strace]: settings there grant permissions, hooks run commands on every tool call, and `CLAUDE.md` holds the rules every agent here reads (kinds 8 and 11). An entry listed in error costs one Opus build; one missing would let the hands change what every agent obeys.

## Assumptions
- [inferred] Task lines from before D-208 keep the tag they have, or none, until they are changed. They record who really built them.
- [chosen by the builder, 11 Dec; the stricter readings where the rules above are open]
  - (Withdrawn by X1: the anchor is pinned, so a missing anchor fails the check.)
  - A boundary commit "comes after" the anchor when the anchor does not reach it, a boundary on another branch included. The fetch named is `git fetch --unshallow`.
  - A hands merge: where no parent changed a listed path from the single merge base, the merge keeps the base's version. Where parents changed it differently, it cannot keep both, so it fails. An octopus merge takes the octopus merge base.
  - A list in force (at a first parent, or at any parent of a merge) that holds a bad line fails each hands commit judged against it; its good entries still apply.
  - A trailer may have spaces or tabs between `Co-Authored-By:`, `Claude` and the model's name.
  - A task line may start with spaces or tabs, as `scripts/budget.py` reads them, and its id need not end its word: `T3:` is a task line whose first word after the id is `:`, so it has no tags.
  - Tags are case-sensitive, and a word that is not all bracket groups (`[head]x`) ends the tags.
  - The paths on a task line are checked against the working-tree list; "a tracked file" is a path in the index.
  - A list line that is only spaces, or that has a tab at either end, is refused as "has a space at either end".
  - When git blame does not read a tasks file's bytes (a filter, an attribute or a work tree elsewhere), the check fails, naming the file, rather than judge lines it cannot see.
- [chosen by the builder in the fix pass, 11 Dec; the stricter readings where X1 to X8 are open]
  - The list and the anchor file are crucial for every hands commit, not only for merges (X2 names the merge's change; a plain commit that adds or changes them is the same change).
  - X7: a hands merge with no merge base fails on every listed path in the merge or in any parent, the paths the sides agree on included.
  - The anchor must hold the list, and the anchor file is read from the working tree, as the list is; it may end in LF or CRLF, nothing else.
  - A ` # note` after an entry is refused, not read as a comment (X6), and an indented `#` line is refused as "has a space at either end".
  - A task-line path that starts with `/` leaves the repository and fails, as `../x` does.
  - `**/` alone is refused with `**`: once normalized it would name every path, as `**` would.
  - The Python entries (`scripts/*.py` and the rest) make `scripts/progress.py` crucial, though D-210 makes tool scripts `[head-band]`: a module beside budget.py is what its imports load. Its test and evidence stay ordinary, since no listed script imports it. Ruled by the head as X9.
  - `.claude/`, `.mcp.json` and `**/CLAUDE.md` are listed (kind 9) though no gate tool reads them: Claude Code reads them by default in every session, the head's included, and settings and hooks there run commands. Ruled by the head as X10.
  - `legacy/` is ordinary (only `legacy/mobile/.gitignore` is crucial, through `**/.gitignore`): no check, build, test or lint reads it. Of `.emergent/`, the crons, `crons.yml`, the settings, the markers and the stripped names are listed; the browser timings are not. `tests/`, `e1_test_reports/`, `benchmarks/`, `reports/`, `.screenshots/` and `memory/` (but `ROADMAP-100.md`) are ordinary.
  - `budget.py` runs the reader with the `node` on PATH, as the hands' own test commands do.
