# P001-A.CRUCIAL · Reviews, typed and graded (Rule 72)

T007 sums up every review of the unit here. The file begins with the narrow check of the fifth fix pass.

## The narrow check of the fifth fix pass (78f79f7..cdccf9f, 12 Dec; one new Opus reviewer, both lenses): no blocker or major

The reviewer found all five rulings (X43 as amended, X44, X46 to X50) built as written. It ran the crucial and budget tests (129 and 35), the new tests against 78f79f7 as red log r15 says, the killing tests of the plants by hand, `mutate.mjs` on 14 plants on the changed lines (14 of 14 caught), trial merges of the real branches onto cdccf9f, and seven tiny repositories: no new wrong pass or fail.

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| N1: cdccf9f's message says tribe at 3f94b60 fails on "4 [head] lines … (T012 to T014)"; measured: 4 failures on 3 lines (`specs/P001-A.B/tasks.md:19` names two unlisted paths, then :20 and :21), the same at 4319fe9 and 78f79f7 | nit, normal work | breaks Rule 40 | The count is 4 failures on 3 lines of `specs/P001-A.B/tasks.md`. The message stays; this record corrects it. B's new entries in the list (the merge of tribe for T003, 830b790) clear all four: on that merge the check prints `crucial_ok true (95 commits judged, 51 task lines judged)` | 830b790, and this record |
| N2: under X49 a head commit counts as a hands commit when its message quotes a hands trailer indented (pasted `git log` output indents a body by four spaces) | nit, normal work, fails closed | new requirement (a known-limits line) | One known-limits line in `specs/P001-A.CRUCIAL/spec.md`: such a commit is judged as a hands commit; it fails closed, and 0 of the repository's 677 commits change class today | this record's commit |

The head's ruling on X46: its known limit stays as written.

## The T007 review of the gate call (371835d..447dbb3, 13 Dec; one Opus reviewer per lens): no blocker, 2 majors, 6 minors

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| C1: R5's `cwd: root` in `scripts/gate.mjs` has no test; a plant that drops it passes all gate tests | major, normal work | missing test | A gate run with `GATE_ROOT` from another folder in "a crucial-check failure fails the gate"; defect r5-cwd-dropped | 915120e, f81185b |
| E1: the check judges commits, so a hands change staged or untracked on a crucial path passes the gate run before the commit (built) | major, normal work | new requirement | X51: each change not committed on a listed or X2 path is a warning that fails nothing; CLAUDE.md says to run the gate again after the commit | 915120e, f81185b |
| E3: no end-to-end test of a hands commit on a crucial path through the gate | minor | missing test | "gate: a change on a crucial path is a warning until it is committed, and a hands commit of it fails the gate" | 915120e |
| C2, C3, C4: the spawn-error branch untested; warnings pinned only at a line's start; no timeout on the gate's call | minor | follow-up | In the card (C4 joined later by V3E2) | — |
| E2: the real list has 23 entries that match nothing, so a mistyped entry's warning is one line among 23 | minor | follow-up | In the card | — |
| E4: the gate trusts `GATE_ROOT`, and its JSON line does not name the root it judged (deliberate-only, predates R5) | minor | follow-up | In the card | — |

## The fix check of X51 (447dbb3..f81185b; one new Opus reviewer per lens): 1 blocker, 3 majors, 3 minors, all fixed (25c70bd)

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| FC1/FE1: a socket at a listed path made X51's read throw and the check crash | blocker | wrong code | Fixed; then X51 re-made on git status (below) | c25f2ed, 25c70bd |
| FC2/FE2: a change only the index holds was missed | major | wrong code | Index and working tree both read | c25f2ed, 25c70bd |
| FC3: the link branch had no test | major | missing test | Tested | c25f2ed |
| FE3: the spec claimed a "push rule" that does not exist | major | wrong fact | The spec cites Rules 54 and 58 | 25c70bd |
| FC4: skip-worktree entries warned as deleted; the spec said sparse checkout, eol rules and links change nothing | minor | wrong code, wrong fact | Not read; R6 and rows 12 and 14 name the false warnings that remain | 25c70bd |
| FC5: an unmerged path took stage 1, where `git add` takes stage 2 | minor | wrong code | Stage 2 | 25c70bd |
| FC6: a gitlink a staged file replaces gave no warning | minor | wrong code | A change | 25c70bd |

## The third review (on 25c70bd; one new Opus reviewer): 1 blocker, 1 major, 4 minors; the head's ruling: X51 re-made on git status (266c7d5)

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| TC1: 40,000 untracked files gave 4.3 MB of warnings (ENOBUFS in the gate), and `process.exit` dropped queued stderr on a pipe (measured: 255 of 40,000 lines arrived) | blocker | wrong code | At most 50 lines and a count line; `process.exitCode` instead of `process.exit` | 1d575b9, 266c7d5 |
| TC2: a nested repository was missed | major | wrong code | git status names it | 266c7d5 |
| TC3: a submodule at another commit gave no warning | minor | wrong code | Closed by the design (`--ignore-submodules=none`) | 266c7d5 |
| TC4: false warnings for an assume-unchanged entry and for an untracked file outside the sparse patterns | minor | wrong code | The first closed by the design; the second stays, row 11's known limit (git status names the file, `git add -A` refuses it; checked again by the head, 13 Dec) | 266c7d5 |
| TC5: a leading folder replaced by a link to an identical copy gave no warning | minor | wrong code | Closed by the design | 266c7d5 |
| TC6: a link replaced by a file under core.fileMode off gave no warning | minor | wrong code | Closed by the design | 266c7d5 |
| Ruling: X51 was emulating git's view of a commit; it now asks git (`status --porcelain=v1 -z`, with the user's excludes file) | — | design | 23 defects replace the 29 of 25c70bd | 266c7d5 |

## The review of the git-status design (on 266c7d5; one new Opus reviewer per lens): 2 majors, 5 minors, fixed (555e50c)

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| V3C1: a user config git cannot read made `excludesFile` throw | major | wrong code | One warning | 4dc248d, 555e50c |
| V3E1: quoted names over 1 MiB in 25 lines (a deliberate route with a blocker's effect) | major | wrong code | Each name cut at 1,000 characters | 4dc248d, 555e50c |
| V3C2: one 1.1 MB index-only path did the same | minor | wrong code | The same cut | 555e50c |
| V3E3: the cap in path order could hide a staged anchor | minor | wrong code | X2's paths first, then staged ones | e9e4c30, 555e50c |
| V3C3, V3C4: exactly 50 untested; git's error read as latin1 | minor | missing test, wrong code | Tested; read as UTF-8, its `fatal:` line taken | 4dc248d, 555e50c |
| V3E2: a FIFO named `.gitattributes` hangs git status (deliberate-only) | minor | follow-up | Joins C4 (timeouts) | — |

## The narrow check of those fixes (266c7d5..555e50c; one new Opus reviewer, both lenses): no blocker, 2 majors, 3 minors, fixed (c2f5b61)

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| N1: the cut tested only on a plain name; cut-before-quote and a 1,500 threshold survive | major | missing test | A 1,001-character name and a control-byte name tested; both mutants listed | 6635672, c2f5b61 |
| N2: three finds no longer occurred exactly once, so `mutate.mjs` would refuse the list | major | broken evidence | Re-anchored, with three more the fixes moved; every find checked | c2f5b61 |
| N3: 50 untracked case variants of the anchor could hide a staged one (deliberate-only) | minor | wrong code | Staged or unmerged first inside each group | 6635672, c2f5b61 |
| N4: unmerged rank, an X2 path the list names, status after the config failure untested | minor | missing test | Tested; three defects listed | 6635672, c2f5b61 |
| N5: the config warning named the excludes file | minor | wording | Names the user's git config | c2f5b61 |

The head's ruling on the narrow check: no further reviewer. No blocker was found, and both majors are proven by machine: the reviewer's surviving mutants are listed defects, each caught by hand (12 of 12), and the mutation run reads every find.

## The mutation run at c2f5b61 (13 Dec, 09:34 to 12:22 UTC; 1e7a5ba): 330 of 331 caught

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| M1: `x51-exit-forced` lived: `process.exit` in place of setting the exit code passes, since TC1's test reads the pipe while the check writes, so the pipe never fills | major | missing test | A test whose reader starts 3 s late: 1,183 of 3,000 lines arrive with the defect (3 of 3 runs), 3,000 without (2 of 2); the list is run again in full at the test's commit | 4532ec1, 90a00a1 |

The head's ruling on M1: no further reviewer. The gap was one missing test, and the machine proves the new one: the hand plant, then the whole list run again.

The runs at 4532ec1 (13 Dec, from 13:24 UTC; recorded in 90a00a1) shared the machine with other jobs from about 14:20 UTC; a timeout would have counted as survived, and none happened: 331 of 331, and the gate's list 247 of 247.
