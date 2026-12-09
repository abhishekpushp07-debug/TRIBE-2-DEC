# P001-A.A · Tasks

Versions 1 to 3: T001 to T042, `git show 68c4767:specs/P001-A.A/tasks.md`. T042, the review of version 3, ran: it failed (4 lenses, 39 findings, typed in `evidence/P001-A.A/review.md`), which gives version 4 (decision D-169).

Version 4 (every code change starts from a failing test, recorded with `scripts/redlog.mjs`):
- [x] T043 [US1] Spec, plan and tasks version 4: `specs/P001-A.A/spec.md`, `plan.md`, `tasks.md`.
- [x] T044 [US1] Tests: the 9 tests of the spec in `scripts/test/p001-platform-facts.test.mjs`; red log `evidence/redlogs/P001-A.A.r7.{json,log}`, recorded while `scripts/p001/platform-facts.sh` does not exist.
- [x] T045 [US1] Script: `scripts/p001/platform-facts.sh`, the smallest code that passes; delete `scripts/p001/platform-facts.mjs`.
- [x] T046 [US1] Simplify pass (e51df7b): its before and after numbers in `evidence/P001-A.A/lint.txt`, measured again on formatted files in version 4c with what was tried (review 4's spec#4; version 4's report line was not merged, 4c's carries T059); no `simplify.txt` (D-177).
- [x] T047 [US1] Lint and type check: `evidence/P001-A.A/lint.txt` (shellcheck on the script; tsc and ESLint on the test file; mypy and ruff on `mutations.py`).
- [x] T048 [US1] Planted defects: `evidence/P001-A.A/mutations.py`, `evidence/P001-A.A/mutations.txt`.
- [x] T049 [US1] Evidence: `evidence/P001-A.A/facts.txt` (one real run with network), `facts.md` (by hand), `review.md` (39 findings typed); D-170 deletions in `evidence/P001-A.A/`; `maven-probe.txt` names its tool.
- [x] T050 [US1] Harness layer before (78acc99, where this rework starts) and after: `evidence/P001-A.A/suite-before-harness.log`, `suite-after-harness.log`.
- [x] T051 [US1] Records for the orchestrator: `<scratch>/scratchpad/rework-A4b/proposals.md` (not committed).
- [x] T052 [US1] Converge: the code against the spec, the plan, the rework's decisions and every finding.
- [x] T053 [US1] Independent review of version 4 (D-172): it ran (5 lenses, 41 findings, typed in `evidence/P001-A.A/review.md`), which gives version 4c.
- [x] T054 [US1] Test: `R10 the printed probe command follows redirects and asks for the first byte only` (renamed in version 4c, T057) in `scripts/test/p001-platform-facts.test.mjs` (the third review's surviving defects break#3 c and d still apply to version 4); `-L` and `-r 0-0` deleted from `scripts/p001/platform-facts.sh` so the test is red, red log `evidence/redlogs/P001-A.A.r8.{json,log}`.
- [x] T055 [US1] Script: `-L` and `-r 0-0` back in `scripts/p001/platform-facts.sh`; 10 of 10 pass.

Version 4c (the answer to review 4; every code change starts from a failing test, recorded with `scripts/redlog.mjs`):
- [x] T056 [US1] Spec, plan and tasks version 4c: `specs/P001-A.A/spec.md`, `plan.md`, `tasks.md`.
- [x] T057 [US1] Tests: the 9 tests of the spec in `scripts/test/p001-platform-facts.test.mjs` (R8's test cut; R10's renamed: a bare run with a fake curl and a fake timeout); red log `evidence/redlogs/P001-A.A.r9.{json,log}`, recorded against version 4's `scripts/p001/platform-facts.sh`.
- [x] T058 [US1] Script: `scripts/p001/platform-facts.sh`, the smallest change that passes.
- [x] T059 [US1] Simplify pass: before and after numbers in `evidence/P001-A.A/lint.txt` and the report line.
- [x] T060 [US1] Evidence: `evidence/P001-A.A/facts.txt` (one real run with network), `facts.md` (by hand), `review.md` (41 findings typed), `review-v3.json` (masked), `lint.txt`.
- [x] T061 [US1] Planted defects: `evidence/P001-A.A/mutations.py` (52), `evidence/P001-A.A/mutations.txt` (52 of 52 caught in both runs, at 7b68f49).
- [x] T062 [US1] Harness layer before (6534557) and after (24d962b): `evidence/P001-A.A/suite-before-harness.log` (86 tests, 7 fail), `suite-after-harness.log` (85 tests, the same 7 fail; this pocket's R8 test cut, its R2, R4, R5, R6, R7 and R10 tests renamed).
- [x] T063 [US1] Records for the orchestrator: `<scratch>/scratchpad/rework-A4c/proposals.md` (not committed).
- [x] T064 [US1] Converge: the code against the spec, the plan, the rulings and every finding. Found: a change to the network header's number alone passed all 9 tests at af68284; R10's test reads that number since 7b68f49, and the defect is the 52nd planted.
- [ ] T065 [US1] Independent review of version 4c (D-172); `tests.txt` recorded after the merge.
