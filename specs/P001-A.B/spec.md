# P001-A.B · Map the repository and baseline the inherited checks (version 3)

Phase P001-A (Build), pocket B. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md` pocket B ("Map the Emergent template").

Versions:
- Version 1 is on tribe: the map `plan/repo-map.md`, the runner `scripts/verify-steps.mjs`, and a baseline at dc64176. Its spec, plan and tasks are at d6ddeb4: `git show d6ddeb4:specs/P001-A.B/spec.md`.
- Version 2 was never merged (ruling X46).
- Version 3 was re-aimed on 11 Dec and cut on 12 Dec by the head's rulings B1 to B4 (D-219). What it keeps, moves and cuts, and why, is in `specs/P001-A.B/reaim-v3.md`.
- This file replaces version 1's spec. Check 3 of `scripts/progress.py` reads the first `## Tests` section, and version 1's tests are deleted.

## Restatement

Version 1 answered the guide's question in `plan/repo-map.md`: one row per top-level path, the six template questions, and the lightness list. That document stays as it is, untested, until P001-A.S4 deletes it (D-178). Its lightness list moves into one register entry at the fold.

Version 1's runner is retired (D-168), and `make -k -s verify` is the one command. Today, `make test` stops at the first failing layer, so a failure early in the chain hides every layer after it. Version 3 makes the recipe run every layer and fail if any failed. Proving a change by test name across every layer moves to P001-A.S4's re-aim (D-219).

**A person (the owner, the next pocket, a reviewer) can:**
- run `make -k -s verify` once and see every layer run, even when an earlier one failed;
- find no trace of the retired runner in anything the build runs.

## Requirements (the system must enforce)

Version 1's R1 to R3 (the map) stand as a document, with no test since 847e166. R4 is retired by R11, and R5 (the baseline at dc64176) stays as history in `evidence/P001-A.B/baseline/`. R6 is kept by "Nothing else broke" below. R7, R9, R10 and R12 of the first cut (15dec3b) moved to P001-A.S4 (D-219).

- **R8. `make test` runs every layer.**
  - The `test` recipe of `Makefile` runs the five layers in today's order: `test:harness`, `test:api-unit`, `test:mobile-unit`, `test:worker`, `test:api-integration`. It runs each one even after an earlier one failed.
  - The whole output still goes to `.run/test-output.log`, because the `suite` and `scans` targets read it.
  - The recipe exits non-zero when any layer failed, and 0 when all passed.
  - The `verify` line and the other targets do not change.
- **R11. verify-steps is retired, and v1's outputs that test deleted code go.**
  - `scripts/verify-steps.mjs` and `scripts/test/p001-verify-steps.test.mjs` are deleted, and their four names leave `scripts/test/test-names.json`.
  - `git grep -l verify-steps -- Makefile package.json gate.config.json scripts` prints nothing. Today `Makefile` does not call them. Records (the register, reports, specs, evidence and `plan/repo-map.md`) keep their history (D-170).
  - These files in `evidence/P001-A.B/` are deleted: `tests.txt`, `mutations.py`, `mutations.txt`, `simplify.txt` and `red-map.log`. `git show d6ddeb4:<path>` brings back each one. `baseline/`, `install-reason.log` and `suite-after-harness.log` stay as history (ruling B1).

## Nothing else broke (Rule 10)
- The harness layer: at the final code, `node scripts/suite.mjs` exits 0 with only its known-red items, and its output is saved in `evidence/P001-A.B/suite.txt`. SUITE judges every harness test by name. The diff of `scripts/test/test-names.json` from the base must be exactly the four removed names and R8's two new ones.
- The other four layers: `git diff --stat <base>..<final>` must touch no file they load, only `Makefile`.

## Out of scope
- The per-layer JUnit XML, its masking, `progress.py names` and a by-name baseline of every layer: these went to P001-A.S4's re-aim (D-219).
- The full-suite clause of check 3: cut (D-219).
- Moving folders and deleting `plan/repo-map.md` (P001-A.S4, D-178).
- A PostgreSQL server that `testdb` can start here (P001-A.E, D-201).
- Fixing inherited failures.
- The `&&` chain of `npm test` (`package.json:21`).
- CI: P001-A.LINT, and the Android CI build in P006-A.1S (D-195). This corrects version 1's line, which named P001-A.S.

## Tests

The test file is `scripts/test/p001-make-test.test.mjs` (new). It copies the real `Makefile` into a throwaway git repository whose stub `package.json` defines the five layers. Each stub layer prints its name, and a chosen one fails. The first test is red before `Makefile` changes, recorded with `node scripts/redlog.mjs record P001-A.B --covers Makefile -- <command>`; the second (exit 0 when every layer passes) was already true of the old recipe, and the planted defect `exit-nonzero-on-pass` is its red.

Known limit (review B3, finding 1; deliberate only, D-214): the log check reads each stub layer's standard-error line. A recipe that writes only standard error to `.run/test-output.log`, filters the log before `tee`, or appends with `tee -a` passes the tests; `make suite` fails loudly on a log with no test output.

- `R8 make test runs every layer after a failing one, keeps the whole output in .run/test-output.log and exits non-zero`
- `R8 make test exits 0 when every layer passes`

## Planted defects

The list is `specs/P001-A.B/defects/make.json` for `node scripts/mutate.mjs`. Its test command is `scripts/test/p001-make-test.test.mjs`, and its file is `Makefile`. It runs once at the final code (D-213), and again after a fix pass that changes `Makefile`. Every defect must be caught:
- the recipe stops at the first failing layer;
- the recipe exits 0 after a failing layer;
- a failing layer is not counted (the worker's failure is dropped from the exit code);
- the recipe exits non-zero although every layer passed;
- the output is not teed to `.run/test-output.log`;
- one layer is left out of the recipe;
- two layers run in the wrong order.

## Review (Rule 70 as D-213 amends it)

The pocket is crucial: `Makefile` is kind 11, and `scripts/test/test-names.json` guards Rule 10. One Opus reviewer reads the build with both pairs of lenses (ruling B5; D-213: the production diff is a few lines):
- correctness, with a spec and fact check;
- evasion in normal work, with break it and reproduce.

The reviewer gets the defect list and plants defects of its own. The findings are typed and graded (Rule 72) in `evidence/P001-A.B/review.md`, and the head rules on them. Then one fix pass follows. After it, one new Opus reviewer reads the fix diff and the code it touches: this is the fix check. A third reader runs only if the check finds a new blocker or major. Minors go to a follow-up pocket.

## Record and mark (after the merge, from the main checkout, as A, I and PROG did)
- `python3 scripts/progress.py record P001-A.B -- PATH=/opt/node24/bin:$PATH node --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit --test-reporter-destination=evidence/P001-A.B/tests/results.xml scripts/test/p001-make-test.test.mjs`. It writes `evidence/P001-A.B/tests/results.xml` and `run.txt`. Commit them.
- `python3 scripts/progress.py mark P001-A.B done`, then tick T010.

## How success is measured
- The first test is red before `Makefile` changes (red log `evidence/redlogs/P001-A.B.r2.log`) and the second is shown able to fail by the planted defect `exit-nonzero-on-pass`; then both are green.
- Every defect in the list is caught.
- R11's `git grep` prints nothing.
- "Nothing else broke" holds.
- At the final code, these all pass: `node scripts/gate.mjs check`, `node scripts/summaries.mjs stale`, `node scripts/summaries.mjs check` and `bash scripts/secret-scan.sh`.

## Assumptions
- `make` and `npm` are installed (P001-A.A facts).
- The new test runs in the harness layer, so its stub layers must start no real layer, and the test must need no build and no network.
