# P001-A.CRUCIAL · Reviews, typed and graded (Rule 72)

T007 sums up every review of the unit here. The file begins with the narrow check of the fifth fix pass.

## The narrow check of the fifth fix pass (78f79f7..cdccf9f, 12 Dec; one new Opus reviewer, both lenses): no blocker or major

The reviewer found all five rulings (X43 as amended, X44, X46 to X50) built as written. It ran the crucial and budget tests (129 and 35), the new tests against 78f79f7 as red log r15 says, the killing tests of the plants by hand, `mutate.mjs` on 14 plants on the changed lines (14 of 14 caught), trial merges of the real branches onto cdccf9f, and seven tiny repositories: no new wrong pass or fail.

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| N1: cdccf9f's message says tribe at 3f94b60 fails on "4 [head] lines … (T012 to T014)"; measured: 4 failures on 3 lines (`specs/P001-A.B/tasks.md:19` names two unlisted paths, then :20 and :21), the same at 4319fe9 and 78f79f7 | nit, normal work | breaks Rule 40 | The count is 4 failures on 3 lines of `specs/P001-A.B/tasks.md`. The message stays; this record corrects it. B's new entries in the list (the merge of tribe for T003, 830b790) clear all four: on that merge the check prints `crucial_ok true (95 commits judged, 51 task lines judged)` | 830b790, and this record |
| N2: under X49 a head commit counts as a hands commit when its message quotes a hands trailer indented (pasted `git log` output indents a body by four spaces) | nit, normal work, fails closed | new requirement (a known-limits line) | One known-limits line in `specs/P001-A.CRUCIAL/spec.md`: such a commit is judged as a hands commit; it fails closed, and 0 of the repository's 677 commits change class today | this record's commit |

The head's ruling on X46: its known limit stays as written.
