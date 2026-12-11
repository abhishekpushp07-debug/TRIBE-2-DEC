# P001-A.B · Review findings, typed (D-172, D-197): version 3

## The review of version 3 (at 83479f2, 12 Dec; Rule 70 as D-213 amends it, ruling B5: one Opus reviewer, both pairs of lenses): no blocker or major

The reviewer read the diff from d6ddeb4, re-ran the defect list (7 of 7 caught, the same blobs as `evidence/P001-A.B.mut-make/mutations.json`) and planted 11 defects of its own: 7 caught (`set -o pipefail` removed; only the last layer's status counted; `exit $$rc` as `exit $$?`; the harness run twice; make's `-` prefix; `mkdir -p .run` removed; `|| true` on the last layer), 3 passed (finding 1), and 1 is equivalent (`rc=0` removed: `exit` with an empty `$rc` returns the last command's status). With GNU Make 4.3, bash 5.2.21 and Node 24, the new test passes alone, under `npm run` and under `make -k -s -j2` with MAKEFILES and GIT_DIR set; a failing stub layer really fails, and the test reads the real root `Makefile`. R11's `git grep` is empty. The counts in the spec, plan, cards and evidence match.

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| 1: the log check reads only each layer's standard-error line; a recipe writing only standard error to the log, filtering it before `tee`, or appending with `tee -a` passes | minor, deliberate only | breaks R8's second bullet (Rule 40: the name claims more than the test checks) | Known limit, written in the spec's Tests section (D-214); `make suite` fails loudly on a log with no test output | the merge |
| 2: the spec said both tests were red first; r2 shows only the first; the plan and T012 said F6 of `suite.test.mjs` reads each layer, but it reads only `test:harness` | minor, normal work | breaks Rule 40 | The spec, plan and T012 corrected by the head | the merge |
| 3: CRUCIAL's list (branch gp-crucial2) still names the retired `scripts/verify-steps.mjs` and its test, and CRUCIAL's spec requires the test in the list | minor, normal work | new requirement (R11 reaches the list) | CRUCIAL's T003 removes both entries and the spec's line, beside adding B's new entries | CRUCIAL T003 |
