# P001-A.CRUCIAL: crucial files stay with the head, checked by the gate (D-208)

Rules served: GODS-PLAN.md Rules 29 to 33 (who builds what; the band; trials), 50 (each task line names its file paths) and 60 (machines before models). Decision D-208 and `plan/crucial-test.md`. The whole unit is crucial (kind 8, the proof system), so the head builds all of it.

## What the orchestrator can do after this unit
1. Trust the gate, not memory, on one point: no commit signed by the hands has changed a crucial file.
2. Trust that every task line written or changed since D-208 carries one builder tag, and that the tag agrees with the crucial list.

## Requirements (each with the test that proves it, by name)
The check lives in `scripts/crucial.mjs`; its tests are in `scripts/test/crucial.test.mjs`. Each test builds its own temporary repository.

- **R1 The list.** `plan/crucial-paths.txt` holds one entry per line, read from HEAD (X20: the check judges HEAD; the working tree and the index change nothing). Each entry is normalized before it is matched (X3): `//` and `/./` collapse, a leading `./` goes, and `..` resolves inside the root. An entry is then one of three things:
  - an exact path;
  - a folder ending in `/`, which covers the bare path and everything under it: `a/` matches `a` (a file or a symlink of that name) and `a/x`, not `ab`;
  - a pattern. In a pattern:
    - `*` matches zero or more characters other than `/`;
    - `**/` matches zero or more whole segments, so `a/**/b` matches `a/b` and `a/x/y/b`, and `a/**/` matches every path below `a`;
    - a final `**` is `.*` after its folder, so `apps/**` matches `apps/x/y`, and `crit/**` matches `crit/` written with a slash.
  - Every entry matches in any letter case (X26): `CLAUDE.md` matches `claude.md`, and `crit/` matches `Crit/a.txt`. The case folding is Unicode's (X35): the long s (U+017F) matches `s` and the Kelvin sign (U+212A) matches `k`, as file systems that fold case may (APFS and NTFS fold the long s: inferred, not measured here).

  How the file is read:
  - A `\r` at the end of a line is dropped. `#` starts a comment line, and blank lines are ignored.
  - A line is refused, with its number named, if it starts with `/`, holds a backslash, has a space at either end (an indented `#` line too), holds a ` #` note after its entry (a tab before the `#` too, X19), leaves the repository once normalized (`../x`, `a/../..`), names the whole tree (`a/..`, `a/../`), or is `**` or `**/` alone.
  - An entry that matches no file in HEAD is printed as a warning, not a failure, because a plan may list a file before it exists.
  - If HEAD has no list, the check fails with "plan/crucial-paths.txt is missing"; if it has something else at that path (a folder, a symlink or a gitlink), with "plan/crucial-paths.txt is not a file" (X13). Either way it stops there, with exit 1 and `crucial_ok false`.
  - If HEAD names no commit (a repository with none yet), the check fails before it reads anything, with "HEAD names no commit (the repository has none yet)", exit 1 and `crucial_ok false`, not a stack trace (X32).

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
  - "crucial: * matches zero characters" (X6, C1 P1);
  - "crucial: a list, anchor or tasks path that is not a file fails, naming it" (X13, red log P001-A.CRUCIAL.r10);
  - "crucial: entries match in any letter case" (X26, r10);
  - "crucial: a tab before a # in an entry is refused like a blank" (X19, C2 CR-B);
  - "crucial: a repository with no commit fails with a message" (X32, red log P001-A.CRUCIAL.r12);
  - "crucial: entries match under Unicode case folding" (X35, red log P001-A.CRUCIAL.r13).
- **R2 The anchor (pinned, X1) and the pins (X11).**
  - `plan/crucial-anchor.txt`, read from HEAD (X20), holds on line 1 the full id of the commit that added the list, `15325384966d8e0b9a7e3fd3e2696a88f468892c` (T002). Each further line pins a branch from before D-208: `before-D-208 <full id>` (X11). The pins now are `40d23c44ff7bf53f470cfe57911f5708333dcb5f` (the tip of rework-I3b) and `a5a6540c904733b8802f56bddb0ca7fd324f433e` (the tip of rework-A4b). A line ends in LF or CRLF, and the last may end in neither; a lone CR is refused (X18). The file is itself listed, and crucial whatever the lists say (R3), so only the head adds a pin.
  - Every commit HEAD reaches and neither the anchor nor a pin reaches (`<anchor>..HEAD ^<pin>…`) is judged, commits on branches forked before the anchor included. The commit rules and the task lines read this one set: a line that blame gives to a pinned commit is exempt, and one a later commit ticked, changed or added is judged as now.
  - The check fails, naming the anchor, when the file is missing, not a file (X13) or does not hold one full id on line 1; when the id is not a commit here (in a shallow clone: not in the clone, with the fetch to run); when HEAD does not reach it (a rebase or an amend rewrote it, or HEAD is on another history); or when the anchor holds no list.
  - A pin line fails, named by its number, when it is not `before-D-208 <full id>` exactly, or when its id names an object that is not a commit. A pin that the anchor reaches, or that reaches the anchor (`merge-base --is-ancestor` either way; the anchor itself included), fails, named by its line, and is not applied: a pin is from before D-208, off the anchor's line (X30). A well-formed pin whose object is not in the repository is skipped: a commit that is absent cannot be in HEAD's history, and a shallow clone that lacks it still fails R6 or judges its commits.
  - The list in force for a commit is the one at its first parent; for a merge, the entries of the lists at all its parents together (X2). A parent without a list, or a root commit, takes the anchor's list. X34: a hands commit is also judged where a merge brings it into a line: against the list at each parent of a judged merge, whoever signed the merge, into whose line the merge brings it (R3).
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
    - "crucial: a hands commit that changes the anchor file fails" (X1);
    - "crucial: a pinned pre-D-208 branch is not judged, but a later change to its task line is" (X11, red log P001-A.CRUCIAL.r10);
    - "crucial: a pin that is malformed or names no commit fails, naming its line; one git does not have is skipped" (X11, r10);
    - "crucial: a hands commit that adds a pin fails, though the pin hides the commit before it" (X11, r10; X30 moved its pin off the anchor's line);
    - "crucial: a pin on the anchor's line fails, naming its line, and is not applied" (X30, red log P001-A.CRUCIAL.r12);
    - "crucial: two pins in one file are both applied" (X33, C3 plant M1).
- **R3 Hands commits.**
  - A hands commit is one whose message has a line that starts with `Co-Authored-By: Claude Sonnet` or `Co-Authored-By: Claude Haiku`, in any letter case, with spaces or tabs between its words or none after the colon (X14, X27), and after any spaces or tabs at the line's start (X49: `git merge --squash` indents the trailers of the commits it takes, and `git commit --no-edit` keeps them, so such a squash is the hands'). The message is the one git shows, re-encoded to UTF-8. The way of work stands as well: the head merges pockets with `--no-ff`, never with a squash.
  - X21: a judged commit whose `encoding` header names anything but UTF-8 (in any letter case, with or without the dash) fails, named: "the check reads only UTF-8 commit messages". Under such a header the trailer is also looked for in the commit's own bytes, since git may show the message empty (UTF-8 bytes under a UTF-16 header).
  - X28: a judged commit, the head's too, that adds a path holding a LF or CR against any of its parents fails, naming the path as git quotes it (`"docs/a\nb.md"`; core.quotePath on, so a non-ASCII byte is octal too). Renames are off, so a rename or a copy to such a path adds it; a merge that brings one in fails, whichever parent has it; a root commit adds every path it has. Such a path is ordinary input (a plain `git add`), not tampering, so D-211 does not cover it. Every other failure that names a path holding a control character quotes it the same way, so each failure stays on its own line.
  - **An ordinary commit:** every path it adds, changes or deletes against its first parent is judged, with renames off, so a rename shows both paths. It fails if a judged path matches the list in force.
  - **A merge:** for each path that the lists of its parents list (X2), in the merge or in any parent, take the parents' merge base. For every parent whose version of the path differs from the base, the merge's version must equal that parent's. With more than one merge base, any listed path that differs between the merge and any parent fails. With no merge base (unrelated histories), every listed path in the merge or its parents fails: the head merges unrelated histories (X7). X25: the merge's version (mode, type and id) must also equal that of a parent whose own list matches the path (for the list and the anchor file, any parent's); otherwise it fails, "a hands merge that does not keep the version of a parent that lists it".
  - `plan/crucial-paths.txt` and `plan/crucial-anchor.txt` are crucial paths for every hands commit, a merge included, whatever the lists say (X2: a merge's own change to the list is a change to a crucial path), in any letter case (X26).
  - **Where it enters a line (X34).** For each judged merge, whoever signed it, and each of its parents, every judged hands commit in the merge's history and not in that parent's (the merge itself excluded) is judged against the list at that parent (the anchor's where the parent has none), under the rules above: an ordinary commit fails on each path it changes that the list matches; a merge fails on each such path it does not keep as each side changed it, or on every such path when it has no merge base. The failure names the commit and the merge ("a hands commit, merged by <merge>"). The lists are those at the merge's parents, not HEAD's, so a path the head lists later changes no verdict already given (A3's proposal, HEAD's list for a parent without one, is not taken: it would fail the history for good the first time the head lists a path an old hands commit once touched). A path the commit's own lists already failed is not named again.
  - Each failure names the short commit id, the path and the entry that matched. All failures are reported; a failure line is printed once.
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
    - "crucial: a folder at the list's path in a parent holds no list, so the anchor's applies" (X6);
    - "crucial: a commit whose message is not UTF-8 fails, and its trailer is read from its bytes" (X21, red log P001-A.CRUCIAL.r10);
    - "crucial: a hands merge keeps a listed path only as a parent that lists it has it" (X25, r10);
    - "crucial: with two merge bases, a hands merge that keeps a crucial file one parent deleted fails" (X14, C2 CR-C);
    - "crucial: a trailer with a tab inside, none after the colon, or a line after it is the hands'" (X14, X27: C2 CR-G, A2 plants A and B);
    - "crucial: a hands octopus merge is judged by its third parent's list" (X27, A2 plant G);
    - "crucial: a commit that adds or renames to a path holding a LF or CR fails, naming it as git quotes it" (X28, red log P001-A.CRUCIAL.r12);
    - "crucial: a merge that brings in a LF path from a pinned branch fails, whichever parent comes first" (X28, r12);
    - "crucial: a judged root commit that adds a LF path fails, as does the merge that brings it in" (X28);
    - "crucial: a hands merge that keeps a mode change made before main listed the path fails on X25" (X29, C3 plant M4);
    - "crucial: a hands commit on a pinned branch that a head merge brings into main is judged against main's list" (X34, A3-1's repro, red log P001-A.CRUCIAL.r13);
    - "crucial: a hands branch forked from an older list fails when a head merge brings it in, whichever parent comes first" (X34, r13);
    - "crucial: a head merge of a hands branch that touches only ordinary paths passes, and listing them later changes nothing" (X34);
    - "crucial: a merge does not judge again a hands commit already in the line it enters" (X34; kills the plant that judges the parent's own history too);
    - "crucial: a hands merge that a head merge brings in is judged against the list where it enters" (X34, r13);
    - "crucial: a hands merge with no merge base that a head merge brings in fails on the paths listed where it enters" (X34);
    - "crucial: a bad line in the list where a hands commit enters fails it" (X34, r13);
    - "crucial: a commit that changes a LF path it did not add passes" (X39, A3 plant Q12);
    - "crucial: a failure quotes ESC and DEL in a path as git does" (X39, A3 plants Q13 and Q14);
    - "crucial: a hands commit entering a parent with no list is judged by the anchor's list, named as the anchor's" (X47, C4 plant P6);
    - "crucial: a squash of a hands branch committed with its message, or a trailer indented by a tab, is the hands'" (X49, A4-4's repro, red log P001-A.CRUCIAL.r15);
    - "crucial: a hands commit an octopus brings in is judged against the list of the parent it enters, in every parent order" (X50, A4-5; kills the plant that walks only one other parent).
- **R4 Task lines carry one builder tag that agrees with the list.**
  - The tasks files are the paths `specs/<folder>/tasks.md` in HEAD's tree (X20; not the working tree), read with `git blame` of HEAD. A path there that is not a regular file (a folder, a symlink or a gitlink) fails: "<path> is not a file" (X13). A tasks path that holds a LF is read whole: the check's cat-file questions are NUL-separated (X28). Every `specs/<name>` in HEAD is a folder, and so is `specs`: a symlink, a file or a gitlink there fails, "<path> is not a folder" (X36; a symlinked unit folder would hand `scripts/budget.py` tasks the check never reads).
  - A line ends at LF only. Any line of a tasks file that holds another line break that Python's `splitlines()` knows (a lone CR, one not right before its LF; VT, FF, FS, GS, RS, U+0085, U+2028 or U+2029) fails, named, whoever wrote it: some readers break a line there and would show other lines than these (X15, X31).
  - A task line is a line of a tasks file that matches `^[ \t]*- \[[ xX]\] T\d+[a-z]*` (X5): a box, then a space and a task id, `T`, digits, then lower-case letters (`T7a`; `T7A` is `T7` followed by the word `A`, so it has no tags, X19). Two blanks after the dash make no task line (X19).
  - Its tags are the bracket words right after the id, up to the first word that is not all bracket groups; any white space separates words, a tab included (X19). One reader, `scripts/task-lines.mjs`, finds the task lines and their tags for this check and for `scripts/budget.py` (R7).
  - The line must carry exactly one of `[head]`, `[head-band]`, `[hands]` and `[overview]`.
  - A path is a backticked text with no whitespace (a space, a tab or a line end) that holds a `/`, names a file in HEAD, or matches a list entry in one of its forms (X24, X48; Rule 50: a task line names its files). Paths match the list in any letter case (X26). It is normalized as list entries are (X3) and matched in three forms (X48): as written; without every trailing `:<line>`, `:<line>-<line>`, `#L<line>` or `#L<line>-L<line>` group, in any order and number (X3, X38: `CLAUDE.md:10:5`, `scripts/gate.mjs#L10`); and cut at the first `#` or `:` after its last `/`, with every trailing `/` and `.` dropped before and after the cut (`scripts/gate.mjs#L10C5`, `scripts/gate.mjs:L10`, `CLAUDE.md#rules`, `scripts/gate.mjs/`, `scripts/gate.mjs.`). A `[hands]` or `[head-band]` line fails if any form matches an entry, and a `[head]` line's path counts as listed if any form does; the failure names the entry the first matching form meets. A listed name that really ends in `:1` is matched as written (C4-F3), so X45's known limit is withdrawn. The second form is the one that must not leave the repository (`../x`, `/etc/x` fail), that the `evidence/` and `specs/` exemption reads, and that names a file in HEAD.
  - A builder line (any tag but `[overview]`):
    - names at least one path;
    - has no word outside backticks that holds a `/`.
  - The paths must agree with the tag:
    - every path on a `[head]` line matches the list, except paths under `evidence/` and `specs/` (the slash included: `evidence.txt` is not exempt), which hold the pocket's proofs and documents;
    - no path on a `[hands]` or `[head-band]` line matches the list.
  - The rule applies to every line whose last change (by `git blame --no-follow` of HEAD) is in a judged commit (R2), and to every line of a tasks file that a judged commit created: added, or renamed or copied to that path (X23). Ticking a box is a change. An uncommitted line is not judged until it is committed (X20).
  - X43 (C4-F1, A4-1, A4-2; it replaces X37's origin rule): blame follows no rename, so a line belongs to the commit that put it at its path. Old lines that a judged commit moves into a tasks file, by a rename, by a copy that keeps its source, or as a merge whose other side lacks the path, are that commit's and are judged, whatever paths they had before (once or twice renamed before the anchor: X44). A rename before the anchor keeps its lines with its own commit, which is exempt, so a merge of a branch forked before the rename that still holds the old path, pinned or not, with `-s ours` or as a real merge, judges none of them (the 42 lines of C4-F1). The commits of such a branch that the anchor and the pins do not reach are judged as R2 says, and so are the lines they wrote.
  - A failure names the file, the line number and the reason.
  - Tests:
    - "crucial: an untagged new task line fails";
    - "crucial: a task line with two builder tags fails";
    - "crucial: an old untagged task line is exempt";
    - "crucial: an old untagged line fails once its box is ticked";
    - "crucial: an untagged line from a branch forked before the anchor fails";
    - "crucial: a [head] task naming an unlisted path fails, except under evidence/ and specs/";
    - "crucial: a [hands] task naming a crucial path fails";
    - "crucial: a builder line with no path fails";
    - "crucial: a path outside backticks fails";
    - "crucial: a backticked command is not a path";
    - "crucial: task-line paths are normalized before matching" (X3, red log P001-A.CRUCIAL.r7);
    - "crucial: the evidence and specs exemption needs the slash" (X3, r7);
    - "crucial: a tab inside backticks is not a path" (X3, C1 P6);
    - "crucial: an absolute path on a task line leaves the repository" (X3);
    - "crucial: task paths are judged against HEAD's list" (X6, A1 plant E; X20);
    - "crucial: SUITE's T7a to T7e task lines pass" (X5, red log P001-A.CRUCIAL.r8);
    - "crucial: task-lines.mjs refuses no file, and a file it cannot read" (X5);
    - "crucial: a tasks file moved into place after the anchor is judged whole" (X23, red log P001-A.CRUCIAL.r10);
    - "crucial: a name that an entry matches is a path, though no file has it" (X24, r10);
    - "crucial: a tasks-file line with a lone CR, U+2028 or U+2029 fails" (X15, r10);
    - "crucial: T7A has no tags, a tab separates tags, and two blanks after the dash make no task line" (X19, C2 TL-A to TL-C);
    - "crucial: a path that holds a slash only before it is normalized is a path" (X27, A2 plant F);
    - "crucial: a tasks path with a LF shifts no cat-file answer, and the commit that adds it fails" (X28, C3-1, red log P001-A.CRUCIAL.r12);
    - "crucial: a tasks-file line with VT, FF, FS, GS, RS or U+0085 fails, as Python's splitlines() breaks there" (X31, r12);
    - "crucial: a tasks file older than a side branch's fork is not created by the branch or its merge" (X33, C3 plant M17);
    - "crucial: a name staged but not committed is no path" (X33, C3 plant M18);
    - "crucial: a specs entry that is not a folder fails, naming it" (X36, red log P001-A.CRUCIAL.r13);
    - "crucial: old lines that a hands merge moves into an old tasks file by a rename are judged" (X37, A3-4's repro, r13; X43 keeps it failing);
    - "crucial: old lines a hands merge moves into a tasks file on both sides of a line of its own are judged" (X37's test of red log P001-A.CRUCIAL.r14, "a line's origin path holds in a blame group that does not repeat it", renamed by X43: blame no longer names a line's old path);
    - "crucial: lines a rename before the anchor brought into a tasks file stay exempt" (X37);
    - "crucial: an old file moved where a folder stood at a tasks path before the anchor is judged" (X37, A3's Q11b scenario);
    - "crucial: a path with #L or several :<n> groups after it is matched without them" (X38, r13);
    - "crucial: a tasks file a judged commit adds where its parent has a folder is created" (X39, A3 plant Q11; the folder is before the anchor, so no judged commit "creates" the path by adding the folder);
    - "crucial: a head merge of a branch forked before a tasks file's rename passes, with -s ours and as a real merge" (X43, C4's P-J and origin/s4's shape, red log P001-A.CRUCIAL.r15);
    - "crucial: a head merge of a pinned branch forked before a tasks file's rename passes" (X43, A4-2, r15);
    - "crucial: old lines a hands merge moves into a tasks file are judged, after one or two renames before the anchor, or copied with their file kept" (X43, X44: A4-1, C4-F2 and A4's copy, r15);
    - "crucial: a task-line path is matched as written, without its suffix groups, and cut at a # or : after its last slash" (X48: A4-3's forms and C4-F3's name, r15);
    - "crucial: a listed name that holds a # keeps it when its suffix groups are dropped" (X48 with X38; kills X3's and X38's suffix plants, which the cut let live);
    - "crucial: a LF in a new tasks path shifts no answer of X23's question, so an old tasks file is not created" (X28 with X43; kills `x28-batch-newline`, which X43 let live).
- **R5 The gate runs the check and fails closed.**
  - `node scripts/gate.mjs check` runs `node scripts/crucial.mjs check` from the root, as it runs the card check.
  - A non-zero exit, a signal, a crash or a missing script fails the gate, and the gate shows the check's message. [T003, 12 Dec: each line the check wrote to stderr, but a warning line, is a problem of its own, `scripts/crucial.mjs check failed (exit <code or signal>): <line>`, chosen over one problem naming the first line and the count, so that the gate shows every failure and a crash's whole report; a check that wrote no such line is one problem with the spawn error, or "no message".]
  - Warnings are shown but do not fail: each `warning: ` line, as the check wrote it, goes under the gate's own key `crucial_warnings`, last in its JSON line, whatever the exit.
  - The gate's test fixtures hold a valid list and anchor (the first commit holds `plan/crucial-paths.txt`, whose entries match the fixture's own files, and the next pins it in `plan/crucial-anchor.txt`), so the check passes in every other gate test. Two assertions change with the call: the shape `gate()` checks gains `crucial_warnings`, and in "gate: a base the clone does not hold fails the gate" the clone of depth 3 lacks the anchor, so the check fails there, naming the fetch (R6).
  - Tests (red log P001-A.CRUCIAL.r2, against the gate without the call):
    - "gate: a crucial-check failure fails the gate" (a warning passes and is shown; two failures are two problems, and the warning stays a warning);
    - "gate: a crucial-check crash fails the gate" (the check's import fails; a throw after a warning; an exit of 7; SIGKILL);
    - "gate: a missing crucial script fails the gate".
- **R6 Git cannot be fooled (amended 11 Dec by the head: the hardened practice of P001-A.GP and D-211).**
  - Every git call goes through `scripts/hardened-git.mjs` (P001-A.GP R60, R65): the caller's `GIT_` variables are dropped; `GIT_NO_REPLACE_OBJECTS=1`, `GIT_GRAFT_FILE=/dev/null`, `GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL=/dev/null` and `GIT_ATTR_NOSYSTEM=1` are set; every call carries its `-c` settings (hooks, fsmonitor, attributes file, commit-graph, signatures, the graft advice). The check adds `-c blame.ignoreRevsFile=` to blame, `--no-ext-diff --no-renames` to every diff, and `-z` wherever paths are read. [Builder, T005, measured on git 2.43: the `-c` value alone clears nothing, so blame also takes `--ignore-revs-file=`; row 10.]
  - X20: the check judges HEAD. It reads the list, the anchor file and the tasks files from HEAD's tree, and blames HEAD, so an uncommitted edit, a sparse checkout, a clean filter, an eol rule and a CRLF working tree change nothing; the byte check that guarded a blame of the working tree is gone with it.
  - A shallow clone is normal work (a cloud session clones 50 commits by default). The check needs the history from the anchor to HEAD: it passes in a shallow clone when the pinned anchor is in the clone and no boundary commit (listed in the file `rev-parse --git-path shallow` names, which a linked worktree shares with its clone) is the anchor or comes after it; otherwise it fails, naming the fetch to run (`git fetch --unshallow`).
  - The spec lists every git call of the check with its inputs outside HEAD and their guards, as P001-A.GP's table does (R65). Deliberate tampering with git's internals is a known limit (D-211).
  - Tests:
    - "crucial: user diff settings do not hide a path";
    - "crucial: repo settings and replace refs do not hide a change";
    - "crucial: a graft file does not hide a commit";
    - "crucial: a shallow clone that holds the anchor's history passes, and one that does not fails, naming the fetch";
    - "crucial: blame.ignoreRevsFile does not give a changed line to an older commit" (T005, red log P001-A.CRUCIAL.r4);
    - "crucial: the caller's GIT_ variables reach neither a merge nor the shallow check" (T005);
    - "crucial: a linked worktree of a shallow clone reads the clone's shallow file" (X6, A1 plant A);
    - "crucial: an uncommitted edit of the anchor, the list or a tasks file changes nothing" (X20, red log P001-A.CRUCIAL.r10);
    - "crucial: a sparse checkout without plan/ and specs/ changes nothing" (X20, r10);
    - "crucial: a CRLF working tree and a clean filter change nothing" (X20, X14: C2 CR-E, A2 plant C; r10);
    - "crucial: GIT_COMMON_DIR, GIT_INDEX_FILE and the caller's other GIT_ variables do not reach the check's git" (X27, A2 plant I).
- **R7 The band reads the tags.**
  - `scripts/budget.py` reads task lines through `scripts/task-lines.mjs`, the reader of R4 (X5), which it runs with `node`; a reader error stops it (exit 2), and so does a `node` missing from PATH, with a message, not a traceback (X17). A task line that holds a lone CR, U+2028 or U+2029 is one task line to the reader, so `share` and `target` count it (X15); R4 fails it.
  - `budget.py share` counts the ticked task lines with exactly one builder tag: `[head]` and `[head-band]` as the head's pockets, `[hands]` as the hands'. It skips `[overview]`.
  - `budget.py target` stops on a task line without exactly one builder tag, prices `[head-band]` lines at the head's rate, and skips `[overview]`, because Rule 22 already counts the card and the reviews.
  - Tests:
    - "budget: share skips overview lines and counts head-band as head";
    - "budget: target skips overview lines";
    - "budget: target prices head-band at the head's rate";
    - "budget: share counts only task lines whose tags follow the id" (X5, A1-5, red log P001-A.CRUCIAL.r8);
    - "budget: target reads task lines as the crucial check does" (X5, C1-5, r8);
    - "budget: target without a tasks file stops, and share with none counts nothing" (X5);
    - "budget: share and target count a task line that holds a lone CR, U+2028 or U+2029" (X15, red log P001-A.CRUCIAL.r11);
    - "budget: without node on PATH, target and share stop with exit 2" (X17, r11).

## Git calls and their inputs (R6)
Every git call of `scripts/crucial.mjs check`, all through `scripts/hardened-git.mjs`; what of its output the check reads; every input outside HEAD that could change that output, and its guard. The guards are those of P001-A.GP's table: a flag, plumbing with `-z` or a fixed format, a byte check in Node, a refusal, or "cannot change" with the reason. "Measured" means tried on git 2.43 while T001 was built. The check reads one file in Node, the shallow file (row 5); since the second review (X20) it reads the list, the anchor file and the tasks files from HEAD with git (rows 1, 4 and 10), not from the working tree. `scripts/task-lines.mjs` makes no git call. Changed after the crucial review (X8): row 2, the first-parent chain, is gone with the anchor rule it served; rows 2a and 3 read the pinned anchor; row 8 fails a merge with no base. Changed after the second review: row 1 lists HEAD's tree in place of the index (X20); row 3 also asks for the pins (X11) and for the tasks files of each judged commit and its parents (X23); row 4 reads the list and the anchor file at HEAD; row 6 reads the encoding header and leaves out what a pin reaches (X11, X21); row 6a is new (X21); row 10 blames HEAD. Changed after the third review: row 3 is NUL-separated and asks for HEAD first (X28, X32); rows 2b (X30) and 6b (X28) are new. Changed after the fourth review: row 3 also asks for the list at each parent a hands commit enters through (X34); X34 makes no other call: it walks the parents row 6 gives and reuses the paths and trees of rows 7 to 9. Changed in the fifth pass: row 10 blames with `--no-follow` and reads no `filename` (X43), so row 3 no longer asks for the origin paths X37 read.

| # | Call | Output read | Inputs outside HEAD that could change it, each with its guard |
|---|---|---|---|
| 0 | Every call: the runner's `-c` settings (fsmonitor, hooks, attributes file, commit-graph, signatures) and its five variables | (each row below) | As P001-A.GP's row 0: the caller's `GIT_` variables are dropped (GIT_DIR, GIT_WORK_TREE, GIT_INDEX_FILE, GIT_CONFIG_COUNT and its keys, GIT_CONFIG_PARAMETERS, GIT_GRAFT_FILE and every other); replace refs, grafts, system and global config are off; a `-c` setting outranks the same key from a file. Tests: "user diff settings do not hide a path" (GIT_DIR and the others name a clean repository; the user's config and GIT_CONFIG_* set diff settings), "repo settings and replace refs do not hide a change", "a graft file does not hide a commit" (`.git/info/grafts`, and GIT_GRAFT_FILE naming it), "GIT_COMMON_DIR, GIT_INDEX_FILE and the caller's other GIT_ variables do not reach the check's git" (X27). |
| 1 | `ls-tree -r -z HEAD` (X20) | HEAD's paths with their mode, type and id: the list, the anchor file and the tasks files are found there, and each must be a regular file (X13); an entry that matches none warns (R1); a backticked name with no `/` is a path when HEAD has it (R4) | The index and the working tree: not read (tests: "an uncommitted edit of the anchor, the list or a tasks file changes nothing", "a sparse checkout without plan/ and specs/ changes nothing"). Replace refs, grafts: variables; the commit-graph: flag. `core.quotePath`: `-z`; a path is what follows the first tab, which git writes after the id, so a tab inside a path is kept. |
| 2a | `merge-base --is-ancestor <anchor> HEAD` (X1) | whether HEAD reaches the pinned anchor (exit 1: no, and the check fails naming it) | Replace refs, grafts: the variables (a graft that hid the anchor's descendants would make the answer no, so the check fails closed). The commit-graph: flag. A shallow clone: the anchor must be in it (row 3, row 5). An exit other than 0 or 1 stops the check. |
| 2b | `merge-base --is-ancestor <anchor> <pin>`, then `merge-base --is-ancestor <pin> <anchor>`, for each pin that is a commit (X30) | whether the pin is on the anchor's line (exit 0 to either: the pin line fails and the pin is not applied) | As row 2a. |
| 3 | `cat-file --batch-check -Z` (X28), input `HEAD` (X32: no commit there stops the check), the anchor's id (its type); each pin's id (X11: a commit is used, another object fails, none is skipped); `<anchor>:plan/crucial-paths.txt`; `<parent>:plan/crucial-paths.txt` for each parent of each hands commit (every parent of a merge, X2); and `<commit>:<tasks file>` for each judged commit and each of its parents (X23: a judged commit that has a blob there and no parent with one created it); `<parent>:plan/crucial-paths.txt` for each parent of a judged merge that a hands commit enters through (X34) | an object's id and type, or none: the anchor and the pins must be commits, a list a blob | The ids in `plan/crucial-anchor.txt` are read from HEAD (row 4) and parsed in Node: line 1 one full id of 40 or 64 hex digits, each further line `before-D-208` and one, each line ended by LF or CRLF, else the check fails. The object store: a rewritten object is a known limit (D-211). Replace refs: variable. The output format is the default, which no setting changes. Questions and answers are NUL-separated (`-Z`, X28), so a path that holds a LF or CR is one question, and no path holds a NUL (C3-1: a LF in a tasks path split its question in two and shifted every later answer). |
| 4 | `cat-file blob <id>` | the list and the anchor file at HEAD (X20), and the list in force at a commit | Raw bytes: no filter or textconv applies to `cat-file blob`. The object store: known limit. |
| 5 | `rev-parse --git-path shallow`, then the file it names, read in Node; `merge-base --is-ancestor <boundary> <anchor>` | the boundary commits; whether the anchor reaches each | GIT_DIR, GIT_COMMON_DIR: dropped. The shallow file is git's own record of the clone's boundary; a forged one is tampering (known limit). Replace refs, grafts: variables; the commit-graph: flag. A boundary that is the anchor, or that the anchor does not reach, fails the check (test: "a shallow clone that holds the anchor's history passes, and one that does not fails, naming the fetch"). |
| 6 | `rev-list --no-commit-header --encoding=UTF-8 --format=%x00%H %P%x00%e%x00%B <anchor>..HEAD ^<pin>…` | each judged commit's id, parents, encoding header and message | `i18n.logOutputEncoding`: flag `--encoding=UTF-8` (measured: UTF-16 output otherwise, which hid the trailer); a commit's own `encoding` header: `%e` reads it, and a judged commit whose header is not UTF-8 fails (X21; measured: with a UTF-16 header over UTF-8 bytes `%B` is empty, and an IBM037 message is re-encoded). `format.pretty`, `pretty.*`, `log.*`, notes, mailmap: cannot change, the format is explicit and `%B` is the message. Replace refs: variable (a replaced commit loses its trailer in the test); grafts: variables (a graft hides a commit in the test); the commit-graph: flag. NUL in a message: `git commit` refuses one, and `hash-object` writes one only with `--literally`, which git's fsck refuses; git shows a message only up to its first NUL (measured), so a trailer after it is hidden from the check as from `git log` (known limit, D-211). |
| 6a | `cat-file commit <id>`, for a judged commit with an encoding header (X21) | the commit's bytes, where the trailer is looked for | Raw bytes: no conversion applies to `cat-file commit`. Replace refs: variable. The object store: known limit. |
| 6b | `diff-tree --stdin -r -z --root --no-renames --no-ext-diff --ignore-submodules=none --name-status --diff-filter=A`, input `<commit> <parent>` for each judged commit and each of its parents, `<commit>` for a root (X28) | the paths each judged commit adds against each parent: a commit id, then a status and a path for each | `ignore = all` in `.gitmodules`, `diff.ignoreSubmodules`: flag `--ignore-submodules=none` (measured: `.gitmodules` alone hid an added gitlink; test). `diff.renames`: diff-tree reads none, so a rename or a copy shows as an add; `--no-renames` is kept. `diff.external`: `--name-status` runs no driver. `core.quotePath`: `-z`, so a path is read whole and the check quotes it itself, as git does. Replace refs: variable. |
| 7 | `diff-tree -r -z --root --no-commit-id --name-only --no-renames --no-ext-diff --ignore-submodules=none <commit>` | every path an ordinary hands commit adds, changes or deletes against its first parent (a root commit against nothing) | `ignore = all` in `.gitmodules`, `submodule.<name>.ignore`, `diff.ignoreSubmodules`: flag `--ignore-submodules=none` (measured: `.gitmodules` alone hid a gitlink). `diff.renames`: diff-tree reads none (measured); `--no-renames` is kept as R6 asks. `diff.external`, GIT_EXTERNAL_DIFF: `--name-only` runs no driver; `--no-ext-diff` is kept as R6 asks. `diff.relative`: the check runs from the root, and plumbing reads none. `diff.orderFile`: order only. `core.quotePath`: `-z` (test: a path with a space and a non-ASCII letter). |
| 8 | `merge-base --all --octopus <parents>` | the merge bases of a hands merge (exit 1: none, and every listed path fails, X7) | As row 5. |
| 9 | `ls-tree -r -z <commit>` | mode, type, id and path of every file of a hands merge, its parents and its one base | As P001-A.GP's row 3. |
| 10 | `-c blame.ignoreRevsFile= blame --ignore-revs-file= --porcelain --no-follow --no-textconv HEAD -- <tasks file>` (HEAD since X20; `--no-follow` since X43) | each line's last commit and its text | Renames: `--no-follow` (X43): blame looks for no whole-file rename, so a line stays with the commit that put it at this path (tests: "old lines a hands merge moves into a tasks file are judged, after one or two renames before the anchor, or copied with their file kept", "a head merge of a branch forked before a tasks file's rename passes, with -s ours and as a real merge"). Line moves and copies inside commits (`-M`, `-C`) are off unless the command line asks; `diff.renames=copies` and `log.follow=true` in the repository's config left the A4-1 shape failing (measured). `blame.ignoreRevsFile`: flag `--ignore-revs-file=` (test). Measured: `-c blame.ignoreRevsFile=` alone clears nothing, since git reads the values in sorted order and the empty one comes first; the empty command-line value comes after them all and clears the list. A file named in the config that does not exist stops blame (exit 128), so the check fails closed. Textconv (`diff.<driver>.textconv` with a `diff=` attribute): `--no-textconv` (measured: blame applies textconv by default). Clean filters, eol conversion (`core.autocrlf`, `text` and `eol` attributes in `.gitattributes` or `.git/info/attributes`), `core.worktree`, a sparse checkout and the index: cannot change it, blame of a commit reads the blob (X20; tests: "a CRLF working tree and a clean filter change nothing", "repo settings and replace refs do not hide a change"); the byte check of part 1 is gone with the working-tree blame. `diff.indentHeuristic`: blame reads it, but it can only move a line among lines of the same text: a new or changed line has text that no parent version has, so it stays with its commit. `diff.algorithm`: blame does not read it (measured: a bogus value passes). `i18n.logOutputEncoding`: porcelain prints its summaries unconverted (measured). `core.abbrev`, `blame.date`, `blame.showEmail`, `blame.blankBoundary`, `blame.showRoot`, `blame.coloring`, `blame.mark*`, `color.*`: cannot change, the porcelain bytes were the same with each set (measured). In a shallow clone, a boundary commit takes the lines older than it; row 5 makes every boundary older than the anchor, so those lines are exempt either way. |

Known limits (D-211: deliberate tampering): a loose object rewritten under its own id, a forged shallow file, and a commit message with a NUL byte before its trailer (written with `hash-object --literally`). A path that holds a LF or CR is not one of them: it is ordinary input, and X28 fails the commit that adds it. Not matched either (inferred, not measured): a name a file system takes for a listed one by a rule other than Unicode case folding (X35), such as NTFS upper-casing the dotless ı to I or HFS+ ignoring zero-width characters.

Known limit, latent (X46, C4-F4): X34 judges a hands commit that enters the line of a parent with no list (a branch forked before the anchor) against the anchor's list, and that fallback stands. So a hands commit to a path the head listed at the anchor and unlisted after it, which passed where it was made, fails when a merge brings it into such a no-list branch: a false failure, which fails closed. The way of work, as ruled: a branch forked before the anchor is never continued by merging tribe into it; its work goes on in a new branch from tribe that takes the old branch in by merge. [Measured in the fifth pass: that merge fails the same way, since X34 judges the line of every parent, the old branch's included, whichever comes first (a fixture with `docs/p.md` listed at the anchor, unlisted, then changed by a hands commit: both ways of merging fail on it, naming the merge). No such path exists today: the three entries the anchor's list had and HEAD's lacks (`.gitignore`, `eslint.config.mjs`, `apps/shim/server.py`) are each matched by a wider entry now (`**/.gitignore`, `eslint.config.*`, `apps/shim/`). The head to rule whether the way of work or the check changes.]

Known limit (N2, the narrow check of the fifth pass): a head commit whose message quotes a hands trailer indented (pasted `git log` output, which indents a body by four spaces) is judged as a hands commit (X49). It fails closed, and 0 of the repository's 677 commits change class today.

## Defect list (T005; extended in each fix pass)
- `specs/P001-A.CRUCIAL/defects/crucial.json`: 282 defects, 244 on `scripts/crucial.mjs` (every rule and branch of R1 to R4 and R6, the result line and the usage), 23 on `scripts/task-lines.mjs` (X5), 14 on `scripts/budget.py` (R7) and 1 on `scripts/hardened-git.mjs` (A2 plant I); its test is `scripts/test/crucial.test.mjs` with `scripts/test/budget.test.mjs`, and it binds `scripts/hardened-git.mjs`. Evidence: `evidence/P001-A.CRUCIAL.mut-crucial/mutations.json`. The gate call (R5) joins the list with T003.
- T003 and T005 (12 Dec): 12 defects on the gate call in `scripts/gate.mjs` (R5): the call dropped; a non-zero exit ignored (only a signal fails); a crash ignored (only a run that printed `crucial_ok false` fails); a missing script ignored (the call skipped when the file is not there); a signal ignored; warnings that fail the gate, and warning lines among the problems; the warnings key emptied; only the first failure line kept; a silent end with no problem; the end not named; stdout read in place of stderr. Their killing tests are R5's three, so the list's test also runs `scripts/test/gate.test.mjs` with its other tests skipped by name (`--test-skip-pattern`; `specs/P001-A.GP-tools/defects/gate.json` runs them all): the crucial and budget tests are never skipped, since none is named like a gate test. 294 defects in all: 244 on `scripts/crucial.mjs`, 23 on `scripts/task-lines.mjs`, 14 on `scripts/budget.py`, 1 on `scripts/hardened-git.mjs` and 12 on `scripts/gate.mjs`.
- The fix pass rewrote the finds for the new code, planted each new rule of X1 to X7, the three defects that left `specs/P001-A.GP-tools/defects/budget.json` with X5 (on the reader and on budget.py), and every reviewer plant, adapted to the new code: C1 P1 to P8 and A1 A to E and G (X6). Each plant that lived had a killing test first:
  - the tests named under R1 to R4 and R6 with "X6" or a reviewer's plant;
  - "crucial: a folder at the list's path in a parent holds no list, so the anchor's applies" (a list is a file);
  - "crucial: an anchor id that names a tree or a file, not a commit, fails" (red log P001-A.CRUCIAL.r9: the message said "not in this repository" for an object that is there; it now says "not a commit in this repository");
  - and cases added to tests already named: `c#d.txt` (a `#` inside a name is part of the entry), `x/../..` (an entry that is `..` once normalized), a task line indented by a tab, and a `[head]` line naming `/etc/hosts` (a path that leaves the root fails once, for that reason).
- The second fix pass (X11 to X27) moved the finds to the new code; dropped the plants whose code is gone (the byte check, the uncommitted line, the untracked tasks file, `ls-files -z`, the `specs/` folder read in Node); planted each new rule of X11, X13, X15, X17, X18, X20, X21, X23, X24, X25 and X26; and planted C2's CR-C, CR-G, TL-A, TL-B, TL-C and CR-B (X14, X19) and A2's plants A, B, E, F, G and I (X27). A2's plant C (the byte check) went with its code (X20). Each has a killing test, named under R1 to R4, R6 and R7 with its X. The ruling's plants "pin applied to commit rules only" and "pin applied to task lines only" are planted as `judged` (read by R4 alone) built without the pins, and as the rev-list of the commit rules without them.
- The third fix pass (X28 to X33) moved the finds to the new code (the NUL-separated cat-file, the quoted path names, the pins checked against the anchor, the wider break test); planted each new rule of X28, X30, X31 and X32, the git quoting the X28 failure uses included; and planted C3's four plants that lived, M4 (X29), M1, M17 and M18 (X33). Each has a killing test, named under R1 to R4 with its X.
- The fourth fix pass (X34 to X39) moved the finds to the new code (the folded list and anchor file, the dropped suffixes, the origin-aware line rule) and planted each new rule of X34 to X38, A3's proposal (HEAD's list) among them, and A3's four plants that lived, Q11 to Q14 (X39). Each has a killing test, named under R1, R3 and R4 with its X.
- The fifth fix pass (X43 to X50) dropped X37's eight plants with their code (the origin rule, its unquoting and its group carry), moved eight finds to the new code (the trailer, the line rule, and the task-line path's forms), and planted 11: X43 and X44 (blame follows renames again, so a moved line keeps its old commit: C4's P18 kind); X47's other two kinds of mistake in the new line rule, as C4's P10 and P21 were in the old (a line a judged commit copies from a file it keeps, given to its old commit by `-C`; a line a merge's other side holds at its own path, given to the merge by `--first-parent`), with every line judged already planted as `r4-old-lines-judged`, and C4's P6 (a bad anchor-list line named at the parent); X48's forms (as written, the cut, the cut at `:`, the trailing `/` and `.` before and after the cut); X49 (no indented trailer); X50 (an octopus walks one other parent only). A pre-run of the plants on the changed lines found four that lived: X3's and X38's suffix plants, since the cut of X48 also drops a suffix after the last `/`. Their killing test, "crucial: a listed name that holds a # keeps it when its suffix groups are dropped", names `c#d.txt` with a suffix, which only the second form matches; it failed under each of the four plants before the run that counts. The first full run of the list at that code caught 281 of 282: `x28-batch-newline` (the cat-file batch split at LF) lived, because its killing test, "a tasks path with a LF shifts no cat-file answer, and the commit that adds it fails", moves an old file into a tasks path with `git mv`, and since X43 blame gives those lines to the move whatever X23's shifted answers say. Its new killing test, "crucial: a LF in a new tasks path shifts no answer of X23's question, so an old tasks file is not created", failed under the plant (the shifted answers made a judged commit look like it created HEAD's old tasks file, so an old untagged line was judged) and passes on the code; the list was then run again, whole, and that run is the evidence.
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
  - A2's plant J, `taskLine(row.trimEnd())` (X27): once X15 has failed every line that holds a lone CR, U+2028 or U+2029, `trimEnd` takes only blanks, tabs and other white space from a line's end, and no reading of a task line depends on them (the tags and the words split on any white space, a path is inside backticks). Its killing test, the U+2028 line, kills the X15 plants instead.
  - Two plants of the earlier passes that the second pass made equivalent, so their code is gone with them: `.slice(0, specs.length)` on the answers of `cat-file --batch-check` (the empty answer after the last newline is never read: each caller indexes only its own questions, since X20 took away the one loop over every answer), and dropping a `\r` at a task line's end in `scripts/task-lines.mjs` (since X15 the line's text runs to its end, and a `\r` there separates words like any white space; R4 fails a CR anywhere else). Found by the rerun at the final code; the rerun that counts was made after their removal.
  - Row 6b's `--no-renames` and `--no-ext-diff` (X28), as for row 7: diff-tree finds no rename without `-M`, and `--name-status` makes no diff text. And setting the commit id on the empty token after the last NUL of its output: no path follows it.
  - The merge itself among the commits X34 judges where it enters: its own judgement already reads the list at every parent (X2), so a path that list matches fails there first and is not named again.
  - C4's P10 in its own form (a path counted as deleted though the commit keeps it): the code is gone with X37, so the plant is moot (X43 amended); its kind is planted as `-C` above.
  - Reading the commit's bytes for every judged commit, not only under an encoding header (X21): without the header `%B` is the message's bytes, so the two differ only after a NUL byte (a known limit, row 6). The guard saves one git call per commit.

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
  - **What Claude Code reads in every session, the head's included (kind 9):** `.claude/`, `.mcp.json`, `**/CLAUDE.md`, and `**/CLAUDE.local.md` and `**/AGENTS.md` (X22: the installed Claude Code names both in its own text).
  - **Security (X12):** `scripts/p001/platform-facts.sh` (kind 9), with `scripts/p001/android-sdk.sh`: P001-A.A R3 promises that no value of a secret-bearing variable, a proxy address included, reaches its output.
  - **Proof and scan scripts:**
    - `scripts/redlog.mjs`, `scripts/mutate.mjs`, `scripts/planted.mjs`, `scripts/summaries.mjs`, `scripts/crucial.mjs`, `scripts/task-lines.mjs` (X5);
    - `scripts/suite.mjs`, `scripts/suite-events.mjs`, `scripts/suite-check.mjs`;
    - `scripts/scan-logs.mjs`, `scripts/secret-scan.sh`, `scripts/scan-allowlist.json`, `scripts/numbers-lint.mjs`, `scripts/doubles.mjs`, `scripts/briefing-check.mjs`, `scripts/mobile-lint.mjs`;
    - `scripts/pg-bootstrap.sh`, `scripts/test-db.sh`, `packages/contracts/scripts/check.mjs`.
  - **Budget code:** `scripts/budget.py`, `scripts/cost-report.py`, `plan/cost-ledger.csv`.
  - **Their tests:**
    - `scripts/test/gate.test.mjs`, `mutate.test.mjs`, `planted.test.mjs`, `evidence.test.mjs`, `tools.test.mjs`, `summaries.test.mjs`, `suite.test.mjs`, `mobile-lint.test.mjs`, `budget.test.mjs`, `cost-report.test.mjs`, `crucial.test.mjs`, `p007-contract.test.mjs` and `p007-issuer.test.mjs`, each under `scripts/test/`;
    - `scripts/test/known-red.json`, and `scripts/test/test-names.json` (ruling B2 of 12 Dec, which takes it out of "Out of scope": it guards Rule 10, since a hands pocket could otherwise delete a test and its name together; the head writes it at every merge, so the hands lose nothing);
    - `scripts/test/p001-platform-facts.test.mjs` (X12) and `scripts/test/p001-progress.test.mjs` (X16: it runs `scripts/progress.py`, listed by X9).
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
- **At the merge of tribe for T003 (12 Dec):** P001-A.B version 3 deleted `scripts/verify-steps.mjs` and `scripts/test/p001-verify-steps.test.mjs` (D-219), so the test is no longer required above (review B3, finding 3). Their two entries stay in the list until the head rules, each a warning: B's T013, a `[head]` line written after the anchor, names both paths, and without the entries R4 fails it twice (measured on the merge). B's version 3 entries joined the list, as SUITE's are listed: `scripts/test/p001-make-test.test.mjs` (a test of the Makefile's test recipe), `specs/P001-A.B/defects/` and `evidence/P001-A.B.mut-*/`. `evidence/P001-A.CRUCIAL/list-derivation.txt` follows tribe's tree at the merge.

## Out of scope
- A hands commit that leaves out its trailer. The check trusts the trailer, and every hands brief requires it.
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

## Changes after the second crucial review (X11 to X27)
The second crucial review (C2 for correctness and A2 for evasion, at a882343) found four majors and nine minors; seven of C2's plants and eight of A2's ten lived. The head ruled X11 to X27. Each change was driven by a test that failed first (red logs P001-A.CRUCIAL.r10 for `scripts/crucial.mjs` and r11 for `scripts/budget.py` and `scripts/task-lines.mjs`), or, where the code already held, by a killing test for a plant that lived.
- **X11, branches from before D-208 are pinned, not retagged.** rework-I3b and rework-A4b are Opus-signed and older than D-208; after a merge the check judged them and failed on their untagged lines, and rewriting those lines would falsify the record. `plan/crucial-anchor.txt` may hold `before-D-208 <full id>` lines after the anchor; the check judges `<anchor>..HEAD` less every commit a pin reaches, for the commit rules and the task lines alike (R2). A malformed pin line, or a pin that names an object that is not a commit, fails, naming the line; a pin git does not have is skipped. Pins: 40d23c4 and a5a6540.
- **X12, `scripts/p001/platform-facts.sh` is kind 9 and its test kind 8**, like android-sdk.sh: both keep secret-bearing variables out of their output. Listed; the derivation's lines are corrected.
- **X13, a path the check reads that is not a regular file fails, naming it** ("is not a file"), with exit 1 and `crucial_ok false`, not a crash: the list, the anchor file and, by the stricter reading, a tasks path (R1, R2, R4).
- **X14 (C2-1), killing tests for C2's plants CR-C, CR-G and CR-E**: two merge bases where one parent deleted a listed file that a hands merge keeps; `Claude<TAB>Sonnet`; and a CRLF working tree, which X20 made a test of reading HEAD.
- **X15 (C2-2, A2-4), a lone CR, U+2028 or U+2029.** The reader read a line only up to such a character, so a line that hid a `[hands]` path or an untagged task after one passed. `scripts/task-lines.mjs` now ends a line at LF only (`([^]*)$`), so budget.py's `share` and `target` count such a task line (R7), and R4 fails any tasks-file line that holds one, named.
- **X16, `scripts/test/p001-progress.test.mjs` is listed** (kind 8): it runs `scripts/progress.py`, which X9 lists.
- **X17 (C2-4), budget.py without `node` on PATH stops with exit 2 and a message**, not a traceback (R7).
- **X18 (C2-5), an anchor line ended by a lone CR is refused**: a line ends in LF or CRLF (R2).
- **X19, readings pinned by tests (C2's TL-A, TL-B, TL-C, CR-B)**: `T7A` has no tags; a tab separates tags; `-  [ ] T1` is not a task line; a tab before `#` in an entry is refused like a blank.
- **X20 (A2-1, major), the check judges HEAD (D-211).** It read the list, the anchor file and the tasks files from the working tree, so an uncommitted edit of the anchor or the list, a sparse checkout without `specs/`, a clean filter or a CRLF working tree changed its verdict. It now reads them from HEAD's tree (`ls-tree`, `cat-file`) and blames HEAD; the byte check that guarded a blame of the working tree is gone, and uncommitted lines are judged once committed (R1, R2, R4, R6; rows 1, 4 and 10).
- **X21 (A2-2, major), only UTF-8 commit messages.** A commit with `i18n.commitEncoding=UTF-16` and UTF-8 bytes showed git an empty message, so its trailer was lost. A judged commit whose encoding header is not UTF-8 fails, named, and under such a header the trailer is also looked for in the commit's bytes (R3; rows 6 and 6a).
- **X22 (A2-3, major), `**/CLAUDE.local.md` and `**/AGENTS.md` are listed** (kind 8 as X10), with derivation lines.
- **X23 (A2-5), a tasks file a judged commit creates is judged whole**, whatever blame's origin: a `git mv` of an old file into a new tasks path kept its lines' old commits (R4; row 3).
- **X24 (A2-6), a backticked word is a path when it holds a `/`, names a file in HEAD, or matches an entry**, so an untracked `.mcp.json` on a `[hands]` line fails (R4).
- **X25 (A2-7), a hands merge keeps each listed path as a parent whose own list matches it has it.** A hands edit made before main listed its folder came in through a hands merge of main, which the base rule passed. Both rules now apply (R3).
- **X26 (A2-8), entries match in any letter case**, on task lines too, and the list and the anchor file are crucial in any case (R1, R3, R4).
- **X27, killing tests for A2's plants that lived**: A (no blank after the colon), B (a trailer followed by `Claude-Session:`), E (a mode-only change, with X25), F (`./GNUmakefile` on a task line), G (an octopus whose third parent alone lists the path), I (GIT_COMMON_DIR, GIT_INDEX_FILE and GIT_OBJECT_DIRECTORY passed to the check); C went with X20 and J is equivalent once X15 holds ("Defect list").

- **Head rulings on the second fix pass's questions (11 Dec).**
  - The NUL limit stays a known limit (D-211): a message with a NUL before its trailer needs `hash-object --literally`, and `git fsck` refuses the object.
  - X25 stands as written: a hands merge cannot keep a path that one parent no longer lists and changed while the other parent's older list matches it. Unlisting is the head's act, so the head does such merges.
  - The pins stay at the tips the branches had before D-208 (40d23c4, a5a6540). Commits made on those branches after that, the head's finishing commits included, are judged like any other.

## Changes after the third crucial review (X28 to X33)
The third crucial review (C3, correctness, on a882343..b834206) found every X11 to X27 done, one major and four minors; four of its 35 plants lived. The head ruled X28 to X33. Each behaviour change was driven by a test that failed first (red log P001-A.CRUCIAL.r12, for `scripts/crucial.mjs`); each plant that lived has a killing test. `scripts/budget.py` and `scripts/task-lines.mjs` did not change.
- **X28 (C3-1, major), a LF in a path.** A tasks path that held a LF split its cat-file question in two and shifted every later answer, so a tasks file a judged commit created could pass as old. Every cat-file batch is now NUL-separated (`-Z`; row 3). And a path that holds a LF or CR is ordinary input, not tampering: a judged commit that adds one fails, naming it as git quotes it (R3, row 6b). "A folder name that holds a newline" is gone from the known limits.
- **X29 (C3-2), X25 compares the mode.** A hands chmod made before main listed the folder, then a hands merge of main, fails on X25, not on the base rule (R3; C3 plant M4).
- **X30 (C3-3), a pin is off the anchor's line.** A pin that the anchor reaches, or that reaches the anchor, fails, naming its line, and is not applied (R2, row 2b). The real pins pass: neither reaches the anchor 1532538, nor does it reach them.
- **X31 (C3-4), every line break Python's `splitlines()` knows.** X15 widens to VT, FF, FS, GS, RS and U+0085 (R4).
- **X32 (C3-5), no commit at HEAD.** The check fails with a message and `crucial_ok false`, not a stack trace (R1; row 3 asks for HEAD first).
- **X33 (C3 plants M1, M17, M18), killing tests**: two pins in one file are both applied (R2); a tasks file older than a side branch's fork is not created by the branch or its merge, since "created" needs the commit's own blob (R4, X23); a name staged but not committed is no path, since tracked names come from HEAD's tree (R4, X20).

## Changes after the fourth crucial review (X34 to X39)
The fourth crucial review (A3, evasion, on a882343..5135aa2; also the fix check of pass 3) found one major and five minors; four of its 30 plants lived. The head ruled X34 to X39. Each behaviour change was driven by a test that failed first (red logs P001-A.CRUCIAL.r13 and r14, for `scripts/crucial.mjs`); each plant that lived has a killing test. `scripts/budget.py` and `scripts/task-lines.mjs` did not change.
- **X34 (A3-1, major), a hands commit is judged where it enters a line.** A Sonnet commit on the pinned 40d23c4 that added `.mcp.json`, `scripts/json.py` and `.claude/settings.json` passed when the head merged it into 5135aa2: it was judged only against its parent's list, the anchor's. Each judged merge now judges every judged hands commit it brings into a parent's line against the list at that parent (R2, R3). A3's repro fails, naming the commit and the merge; the trial merges of rework-I3b and rework-A4b still pass.
- **X35 (A3-2), Unicode case folding.** Entries compile with `iu`: `AGENTſ.md`, `.mcp.jſon` and `MaKefile` by the hands fail, and so does `Makefile` with the Kelvin sign; the list and the anchor file fold too (R1, R3).
- **X36 (A3-3), specs entries are folders.** A symlinked unit folder showed `scripts/budget.py` a tasks file the check never read; any `specs/<name>` that is not a folder fails, naming it (R4).
- **X37 (A3-4), a line's origin path.** A hands merge whose second parent lacked an old tasks file moved another old file's lines into it, and blame gave them to the old file's commit. A line whose origin is another path that a judged commit deleted is judged (R4, rows 3 and 10). Found while building it: blame names a commit's path only in its first line group, so a group that comes back to the same commit keeps that path (red log P001-A.CRUCIAL.r14).
- **X38 (A3-5), path suffixes.** A task-line path drops every trailing `#L<n>`, `#L<n>-L<m>`, `:<n>` and `:<n>-<m>` group before it is matched (R4).
- **X39 (A3 plants Q11 to Q14), killing tests**: X23 counts only a blob; X28 judges added paths only, a change to a LF path it did not add passing; a failure quotes ESC and DEL as git does.

## Changes after the fifth crucial review (X43 to X50)
The fifth crucial review (C4 for correctness and A4 for evasion, on 5135aa2..78f79f7) found one major that normal work causes, and minors; C4 caught 22 of its 26 plants and A4 21 of its 23. The head ruled X43 to X50 (X45 withdrawn by X48). Each behaviour change was driven by a test that failed first (red log P001-A.CRUCIAL.r15, for `scripts/crucial.mjs`); each plant that lived has a killing test. `scripts/budget.py` and `scripts/task-lines.mjs` did not change.
- **X43 (C4-F1, major; amended with A4-1 and A4-2), blame follows no rename.** X37 judged a line whose blame origin was a path a judged commit deleted, so a head merge of a branch forked before the tasks rename 68c4767 that still held the old paths (`-s ours` or real) failed on 42 lines no judged commit touched, and a pinned branch's merge did too (A4-2); an origin renamed before the anchor escaped it (A4-1, C4-F2). A4's fix, tried first as ruled, holds on every listed case, each a test: C4's P-J and the shape of origin/s4 (`-s ours` and a real merge) pass; A4-2's pinned merge passes; A3-4's repro, A4-1's once-renamed origin, C4-F2's twice-renamed one (X44) and a copy that keeps its source fail. So blame runs with `--no-follow` and X37's origin rule is gone (R4, rows 3 and 10); C4's boundary rule was not needed.
- **X44 (C4-F2)**: closed by X43, tested with A4-1's shape.
- **X46 (C4-F4)**: the anchor-list fallback stands; the known limits name the case and the way of work, with what the fifth pass measured.
- **X47 (C4 plants P6, P10, P18, P21)**: a killing test for P6 (a bad line of the anchor's list, taken where a parent has none, is named at the anchor), and the kinds of P10, P18 and P21 planted in the new line rule ("Defect list").
- **X48 (A4-3, C4-F3), three forms of a task-line path**: as written, without the suffix groups, and cut at the first `#` or `:` after the last `/` with trailing `/` and `.` dropped; X45's known limit is withdrawn (R4).
- **X49 (A4-4), an indented trailer**: a hands trailer counts after spaces or tabs, so a squash of a hands branch committed with its message is the hands' (R3).
- **X50 (A4-5)**: a killing test for an octopus in all three parent orders (R3).

## Assumptions
- [inferred] Task lines from before D-208 keep the tag they have, or none, until they are changed. They record who really built them. Their branches are pinned in `plan/crucial-anchor.txt` (X11), not retagged.
- [chosen by the builder, 11 Dec; the stricter readings where the rules above are open]
  - (Withdrawn by X1: the anchor is pinned, so a missing anchor fails the check.)
  - A boundary commit "comes after" the anchor when the anchor does not reach it, a boundary on another branch included. The fetch named is `git fetch --unshallow`.
  - A hands merge: where no parent changed a listed path from the single merge base, the merge keeps the base's version. Where parents changed it differently, it cannot keep both, so it fails. An octopus merge takes the octopus merge base.
  - A list in force (at a first parent, or at any parent of a merge) that holds a bad line fails each hands commit judged against it; its good entries still apply.
  - A trailer may have spaces or tabs between `Co-Authored-By:`, `Claude` and the model's name, or none after the colon (X27).
  - A task line may start with spaces or tabs, as `scripts/budget.py` reads them, and its id need not end its word: `T3:` is a task line whose first word after the id is `:`, so it has no tags.
  - Tags are case-sensitive, and a word that is not all bracket groups (`[head]x`) ends the tags.
  - The paths on a task line are checked against HEAD's list; "a tracked file" is a path in HEAD (X20: it was the working tree's list and the index).
  - A list line that is only spaces, or that has a tab at either end, is refused as "has a space at either end".
  - (Withdrawn by X20: blame reads HEAD, so no filter, attribute or work tree changes what it reads, and the byte check is gone.)
- [chosen by the builder in the fix pass, 11 Dec; the stricter readings where X1 to X8 are open]
  - The list and the anchor file are crucial for every hands commit, not only for merges (X2 names the merge's change; a plain commit that adds or changes them is the same change).
  - X7: a hands merge with no merge base fails on every listed path in the merge or in any parent, the paths the sides agree on included.
  - The anchor must hold the list, and the anchor file is read from HEAD, as the list is (X20); each line ends in LF or CRLF, and the last may end in neither (X18).
  - A ` # note` after an entry is refused, not read as a comment (X6), and an indented `#` line is refused as "has a space at either end".
  - A task-line path that starts with `/` leaves the repository and fails, as `../x` does.
  - `**/` alone is refused with `**`: once normalized it would name every path, as `**` would.
  - The Python entries (`scripts/*.py` and the rest) make `scripts/progress.py` crucial, though D-210 makes tool scripts `[head-band]`: a module beside budget.py is what its imports load. Ruled by the head as X9. Its test is listed, since it runs the script (X16); its evidence stays ordinary.
  - `.claude/`, `.mcp.json` and `**/CLAUDE.md` are listed (kind 9) though no gate tool reads them: Claude Code reads them by default in every session, the head's included, and settings and hooks there run commands. Ruled by the head as X10.
  - `legacy/` is ordinary (only `legacy/mobile/.gitignore` is crucial, through `**/.gitignore`): no check, build, test or lint reads it. Of `.emergent/`, the crons, `crons.yml`, the settings, the markers and the stripped names are listed; the browser timings are not. `tests/`, `e1_test_reports/`, `benchmarks/`, `reports/`, `.screenshots/` and `memory/` (but `ROADMAP-100.md`) are ordinary.
  - `budget.py` runs the reader with the `node` on PATH, as the hands' own test commands do; without one it stops (X17).
- [chosen by the builder in the second fix pass, 11 Dec; the stricter readings where X11 to X27 are open]
  - X15: a lone CR, U+2028 or U+2029 fails on any line of a tasks file in HEAD, old lines and lines that are not task lines included (the ruling names no age). A CR at the end of the file's last line, with no LF after it, reads as a CRLF line end: blame shows the two alike.
  - X25: the base rule of X2 and the parent-list rule both apply, and a merge must meet both. So where one parent's older list matches a path that the other parent, which no longer lists it, changed, a hands merge cannot keep either version, and the head merges it.
  - X26: the `evidence/` and `specs/` exemption of a `[head]` line keeps its letter case (`Evidence/x` is not exempt), and the tasks files are `specs/<folder>/tasks.md` as written.
  - X13: a tasks path that is a folder, a symlink or a gitlink fails too.
  - X11: an empty line after the anchor is a malformed pin line. Pins do not relax R6: every boundary of a shallow clone must still be older than the anchor.
  - X21: any judged commit with an encoding header that is not UTF-8 fails, a head commit included; `UTF-8`, `utf8` and `Utf-8` pass.
  - X23: a judged commit creates a tasks file when its tree has a blob at the path and none of its parents' does (a root commit too); a merge creates none that one of its parents has.
  - X20: an uncommitted task line is no longer judged; the gate judges it once it is committed. Where the work tree and HEAD differ, HEAD's verdict is the one given.
- [chosen by the builder in the third fix pass, 11 Dec; the stricter readings where X28 to X33 are open]
  - X28: "adds" is against any parent, so a merge that brings such a path in fails whichever parent has it (a pinned branch's path included), and a root commit adds every path it has; a head commit fails as a hands commit does. A commit that only changes or deletes such a path adds nothing. Every failure that names a path holding a control character quotes it as git does, not only X28's, so no failure spans two lines.
  - X30: the anchor itself, given as a pin, is on its own line and fails; a pin that fails is not applied, so the commits it would hide are judged.
  - X31: the breaks are those of Python's `str.splitlines()`; US (0x1F) is not one, and the reader, `scripts/task-lines.mjs`, still ends a line at LF only.
- [chosen by the builder in the fourth fix pass, 11 Dec; where X34 to X39 are open, the stricter reading, except the first, which keeps X11; the head confirmed it as X40]
  - X34: only judged hands commits are judged where they enter: a commit the anchor or a pin reaches stays exempt (X11), as it is everywhere else in the check, so a merge that brings a pinned branch in judges only the commits after the pin. On the real history no commit the pins reach carries a hands trailer (measured), so the reading changes no verdict there. A hands merge brought in is judged by the base rule and the no-base rule against the entering list; X25 reads the merge's own parents' lists and is not applied to it. A bad line in the entering list fails the commit, as under R3.
  - X35: the list and the anchor file fold as entries do (`plan/crucial-pathſ.txt` by the hands fails), and such a failure names the entry (`plan/crucial-anchor.txt`), not the path written.
  - X36: a `specs` that is not a folder fails too.
  - X37: a commit deletes a path when it has no blob there and one of its parents has one; blame's `filename` is read in both of git's forms, quoted or not.
  - X38: the groups drop in any order and number (`x.md#L1:2` is `x.md`).
- [chosen by the builder in the fifth fix pass, 12 Dec; the stricter readings where X43 to X50 are open]
  - X43: A4's `--no-follow` stands, as the amended ruling asks, because every case it lists holds, each a test named under R4 (the trial merges of the real branches are in the fifth pass's commit message); C4's boundary rule was not built.
  - X43: a real merge that brings a change made at a tasks file's old path into its renamed path gives the changed lines to the merge, which is judged; on the real history the pinned branches (rework-I3b, rework-A4b) already hold the rename, so no pinned change reaches a renamed path that way. A real merge of a branch forked before the anchor still judges that branch's own commits and the lines they wrote (R2): the trial merge of s4 fails on its own tasks file's 11 untagged lines and on none of the 42 old lines.
  - X48: every trailing `/` and `.` goes, before the cut and after it (`CLAUDE.md#rules/` and `CLAUDE.md.#rules` name `CLAUDE.md`); each form is read after the path is normalized, so `apps/api/..` is cut from `apps`; where forms match different entries the failure names the first form's entry (as written, then without the suffix groups, then cut).
  - X49: only spaces and tabs may come before the trailer, as the ruling says; another blank (a no-break space, a form feed) does not make a line a trailer.
