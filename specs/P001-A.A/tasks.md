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
- [x] T065 [US1] Independent review of version 4c (D-172): the convergence re-review ran at 138c0f2 (4 lenses, 15 findings, typed in `evidence/P001-A.A/review.md`), which gives version 4d.

Version 4d (the answer to the 4c re-review; a code change starts from a failing test, recorded with `scripts/redlog.mjs`; a test-only change has planted defects as its evidence, D-163):
- [x] T066 [US1] Spec, plan and tasks version 4d: `specs/P001-A.A/spec.md` (R3's proxy address, R10's 13 URLs, the second exception), `plan.md`, `tasks.md`.
- [x] T067 [US1] Tests in `scripts/test/p001-platform-facts.test.mjs`: R10 probes 13 URLs (red log `evidence/redlogs/P001-A.A.r10.{json,log}`, recorded against version 4c's `scripts/p001/platform-facts.sh`); test-only: R10's options after the URL, its two decision hosts and curl's standard error, R3's proxy canaries, R7's cgroup2 mount, R2's exit line.
- [x] T068 [US1] Script: the API root cut from `scripts/p001/platform-facts.sh`.
- [x] T069 [US1] Simplify pass at 3ca4490: nothing cut, about 1.0 times; the numbers in `evidence/P001-A.A/lint.txt` part 6, what was tried in part 7.
- [x] T070 [US1] Planted defects: `evidence/P001-A.A/mutations.py` (61: the re-review's nine survivors added), `evidence/P001-A.A/mutations.txt` (every plant against version 4c's tests, where the nine pass; then against 4d's, twice, the second with a space in TMPDIR's path: 61 of 61 caught in each).
- [x] T071 [US1] Evidence: `evidence/P001-A.A/facts.txt` (one real run with network), `facts.md`, `review.md` (15 findings typed; review 3's 18 cut rows retyped), `review-v3.json` (statuses masked), `lint.txt`.
- [x] T072 [US1] Harness layer before (138c0f2) and after (1aeb045): `evidence/P001-A.A/suite-before-harness.log`, `suite-after-harness.log`: 85 tests, 78 pass and the same 7 fail at both; this pocket's R10 test renamed (14 URLs to 13).
- [x] T073 [US1] Records for the orchestrator: `<scratch>/scratchpad/rework-A4d/proposals.md` (not committed).
- [x] T074 [US1] Converge: the code against the spec, the plan, the rulings and every finding. Found and fixed before their commits: the review.md row of reproduce#0 named the API root's measured status; no run had a space in TMPDIR's path, which review 4's break#3 row cites (run 3 added); two rows of plan.md's file table were inexact.
- [x] T075 [US1] Focused re-review of version 4d (D-172): it ran at 34c2c15 (spec conformance, break it and fact check; its reproduce lens did not run): 9 findings, typed in `evidence/P001-A.A/review.md`, which gives version 4e.

Version 4e (the answer to the 4d re-review, with the orchestrator's 4e rulings 1 to 8; test-only: a check that needs no code change has planted defects as its evidence, D-163, and R10's canaries also a red log, as ruling 1 asks):
- [x] T076 [US1] Spec, plan and tasks version 4e: `specs/P001-A.A/spec.md` (the Tests paragraph and the red logs), `plan.md`, `tasks.md`.
- [x] T077 [US1] Tests in `scripts/test/p001-platform-facts.test.mjs`: one canary set (R3, R10), one folder set and listing (R6, R10), one set of section fakes (R2, R3); R10's bare run plants the canaries and checks them, its folders and the printed network command; R2 reads each section's own exit code; R3's fakes write standard error in the machine, cgroup and tools sections. Red log `evidence/redlogs/P001-A.A.r11.{json,log}`: R10 against version 4d's `scripts/p001/platform-facts.sh` with a planted network command that prints every proxy-named variable (restored afterwards).
- [x] T078 [US1] Simplify pass on the test file after green: before and after numbers in `evidence/P001-A.A/lint.txt`.
- [x] T079 [head] [US1] Planted defects: `evidence/P001-A.A/mutations.py` (71: the 4d re-review's ten survivors added in 07a6af4, among them one for each of 4e rulings 1 to 3), `evidence/P001-A.A/mutations.txt` (made again after the merge of tribe, cc80185: every plant against version 4d's tests at 34c2c15, where the ten pass and 61 of 71 are caught; then against 4e's, twice, the second with a space in TMPDIR's path: 71 of 71 caught in each, so no test was added).
- [x] T080 [head] [US1] Evidence: `evidence/P001-A.A/facts.txt` (one real run with network, made again in bccf8cb), `evidence/P001-A.A/facts.md`, `evidence/P001-A.A/review.md` (the 9 findings typed: breaks 9; none cut, new or refuted), `evidence/P001-A.A/lint.txt` (made again at cc80185, the final code).
- [x] T081 [head] [US1] Harness layer before (34c2c15) and after (ca2b27c, after the merge of tribe): `evidence/P001-A.A/suite-before-harness.log` (85 tests, 78 pass, 7 fail), `evidence/P001-A.A/suite-after-harness.log` (343 tests, 331 pass, 12 fail, the same 12 by name as tribe's own run at 3349351, which the log also holds; this pocket's 9 pass). Not the same 7 as before: of those, 2 still fail, 3 pass and 2 are no longer in the suite, and tribe's merge brings 10 new failures.
- [x] T082 [overview] [US1] Records for the orchestrator: proposals.md in the scratch folder of rework-A4e (not committed): the fold text for `plan/02-decision-register.md` (D-159's last sentence names no web page, 4e ruling 5), the P001-A.A section and line for `reports/P001-A.md` (its first bullet names the 4c re-review's break#2 (b) as its one exception, 4e ruling 6), and the edits to `HANDOFF.md`.
- [x] T083 [head] [US1] Converge: the tests against `specs/P001-A.A/spec.md`, the plan, the rulings and every finding. Each of 4e rulings 1 to 3 has its check (R10's canaries, folders and printed network command; R2's exit codes; R3's three fakes) and its planted defect, which passes at 34c2c15 and is caught at 4e: no test gap, so no test changed. Found and fixed in the records, after the merge of tribe: the newest table of review.md cites the old CLAUDE.md's section 9 in its detail file (D-206), and the proposals' edits follow tribe's rewritten HANDOFF.md.
- [ ] T084 [overview] [US1] Re-review of version 4e (D-172, all four lenses); `tests.txt` recorded after the merge.
- [x] T085 [US1] Continuation after a container restart stopped this round's first builder after bccf8cb: its five commits checked against the rulings; in `scripts/test/p001-platform-facts.test.mjs`, R10's canary check and its printed-network-command check each get an assertion of their own (they shared one with older checks), and R3 checks that each of its three fakes ran; red log `evidence/redlogs/P001-A.A.r12.{json,log}`: the same plant as r11, now failing on the canary assertion alone.
