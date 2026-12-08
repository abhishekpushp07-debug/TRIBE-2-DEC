# P001-A.A · Tasks

Version 1 (T001–T009, done before the review; kept for the record):
- [x] T001 [US1] Write `scripts/test/p001-platform-facts.test.mjs` (R1–R7) and run it red (the script was missing).
- [x] T002 [US1] Write `scripts/p001/platform-facts.mjs` and run the tests green.
- [x] T003 [US1] Extend the probe to 13 hosts with 3 attempts after Maven Central answered 429. The new probe code was written before the extended test was run red; the red run was made by restoring the old code. Disclosed in `reports/P001-A.md`.
- [x] T004 [US1] Capture `facts.json`, `facts.md` and `maven-probe.txt`; harness before and after.
- [x] T005 [US1] Independent review (3 lenses): failed. Findings below.

Version 2, from the review (every task starts from a failing test):
- [x] T010 [US1] Adopt the tests-first gate for P001-A in `gate.config.json` (D-163).
- [x] T011 [US1] Rewrite `scripts/test/p001-platform-facts.test.mjs` with the 14 tests of the spec.
- [x] T012 [US1] Run them against version 1 with `node scripts/redlog.mjs record P001-A.A.r2 --covers scripts/p001/platform-facts.mjs -- …` and keep the red log.
- [x] T013 [P] [US1] cgroup v1/v2 limits from the process's own paths, smallest up the tree, file named (`scripts/p001/platform-facts.mjs`).
- [x] T014 [P] [US1] Versions from files for java, javac, gradle, maven, npm, yarn, pnpm, kotlinc, Android tools; `runs` and null versions; no raw output.
- [x] T015 [P] [US1] Probes: download hosts, https archive, release-asset probe, statuses, answered count, true median, curl exit names, deadline, curl as a tool.
- [x] T016 [P] [US1] Strict flags, `--from`, command and Node version in the JSON.
- [x] T017 [P] [US1] Labels per row (`measured`, `documented`, `not measured`); documented facts only on their platform; the Part 4 table.
- [x] T018 [US1] Run the tests green; record `evidence/P001-A.A/tests.txt` with `scripts/progress.py record`.
- [x] T019 [US1] Simplify pass (D15, D16): lines and complexity before and after in `evidence/P001-A.A/simplify.txt`.
- [x] T020 [US1] Capture `facts.json` with network, render `facts.md` with `--from`; re-run the Maven probe with its command in `maven-probe.txt`.
- [x] T021 [US1] Correct D-157, D-158, D-159, C-004 and the report; add D-163; note `scripts/cpu-quota.mjs` for P001-A.C in `HANDOFF.md`.
- [x] T022 [US1] Converge against spec and plan; harness before and after; independent review again: failed (3 lenses, 49 findings in all). Version 3 below.

Version 3, from the second review (every code change starts from a failing test, recorded with `scripts/redlog.mjs`):
- [x] T023 [US1] Spec, plan and tasks version 3: `specs/P001-A.A-platform-facts/spec.md`, `plan.md`, `tasks.md`.
- [x] T024 [US1] Tests: the `FACTS_HOSTS` file holds the deadline and the hosts (`scripts/test/p001-platform-facts.test.mjs`); red log `evidence/redlogs/P001-A.A.r3.{json,log}` against version 2.
- [x] T025 [US1] Read the deadline from the `FACTS_HOSTS` file and remove `FACTS_DEADLINE_SECONDS` (`scripts/p001/platform-facts.mjs`).
- [x] T026 [US1] Tests: every other new or changed test of spec version 3, one temporary root removed in `after()` (`scripts/test/p001-platform-facts.test.mjs`); red log `evidence/redlogs/P001-A.A.r4.{json,log}` against version 2 with the new seam. Result: 18 of 21 red, each on an assertion of its own. Two of them, `R2 no cgroup files` and `R4 a missing curl`, keep their version 2 requirement, so their red is the new value shape alone (D16); their behavioural evidence is the planted defects. Three pass: `R1 JSON by default` and `R2 machine facts` (requirements unchanged) and `R2 a cgroup outside its mount's root` (red log r5, T033).
- [x] T027 [US1] R1: `--json` removed, an empty `--from` refused, a saved file without `facts` and `part4` lists refused (`scripts/p001/platform-facts.mjs`).
- [x] T028 [US1] R2: limits named by file base name and level; CPUs from `Cpus_allowed_list`; a cgroup walk that ends and skips malformed lines; the disk assumption written down (`scripts/p001/platform-facts.mjs`).
- [x] T029 [US1] R3: tools as data rows with five value kinds; the Docker daemon by its socket or `dockerd`; Chromium in Playwright's default folder; versions from standard output only (`scripts/p001/platform-facts.mjs`).
- [x] T030 [US1] R4: `curl -q` first; curl's documented exit-code meanings and "other error"; probes skipped by the deadline labelled not measured (`scripts/p001/platform-facts.mjs`).
- [x] T031 [US1] R5 and R7: env rows say only whether a variable is set; no documented network row; the persistence row cites the public documentation; Part 4 from the typed values, with "present, version unknown" (`scripts/p001/platform-facts.mjs`).
- [x] T032 [US1] D15 and D16: `// @ts-check` and JSDoc types, the value union with one exhaustive switch, one GiB formatter and one limit formatter (`scripts/p001/platform-facts.mjs`, `scripts/test/p001-platform-facts.test.mjs`).
- [x] T033 [US1] The guard for a cgroup outside its mount, test-first: version 3 written without it, red log `evidence/redlogs/P001-A.A.r5.{json,log}`, then the guard (`scripts/p001/platform-facts.mjs`).
- [x] T034 [US1] Simplify pass: `evidence/P001-A.A/simplify.txt`, with `simplify-before-v2.mjs` (version 2 as committed); version 2's numbers corrected. Result: five further cuts tried on version 3 and measured, none kept (two broke the complexity limit; three added lines or functions, or saved nothing; simplify.txt). Three conditions no input can reach were removed afterwards, found while writing the planted defects (93f5fae, T036), so the final script is blob c41684f, measured in simplify.txt. The test file was typed with the script's own types in place of `any`.
- [x] T035 [US1] Lint and type check: `evidence/P001-A.A/lint.txt` (ESLint with complexity 10 and max-depth 3; `tsc --strict --checkJs`). Result: both files pass, also with `--noUncheckedIndexedAccess --exactOptionalPropertyTypes` and typescript-eslint's switch-exhaustiveness-check; a copy without one case fails both checks.
- [x] T036 [US1] Planted defects: `evidence/P001-A.A/mutations.py` extended (every old defect, every reviewed survivor, one or more per new or changed requirement); `evidence/P001-A.A/mutations.txt`. Result: 79 defects, 79 caught, at a719dd7 in a throwaway worktree. The first run (93f5fae, 77 defects) caught 74; its three survivors had no test, so they were redone test-first (T041, red log r6), and two defects were added.
- [x] T037 [US1] Evidence: `evidence/P001-A.A/facts.json` (one run with network) and `facts.md` (`--from`); `maven-probe.sh` with `curl -q` and a new `maven-probe.txt`; no `<scratch>` path or cgroup identifier left in this pocket's evidence. Result (c5b3dae): one run at 2026-12-08T11:40Z with the default PATH (Node 22.23.5), by the final script (blob c41684f, the same blob again from 7e6c4f2); `version-1/` and older logs masked; `git grep` finds no `<scratch>` path, UUID or cgroup identifier in this pocket's files.
- [x] T038 [US1] Harness layer before (75c1b25) and after: `evidence/P001-A.A/suite-before-harness.log`, `suite-after-harness.log`. Result: before 83 tests, 76 pass, 7 fail; after (50d88ff) 90 tests, 83 pass, the same 7 failures (none of them this pocket's). The 7 more tests are this pocket's: 14 tests in version 2, 21 in version 3 (6 names kept, 8 renamed, 7 new).
- [x] T039 [US1] Records for the orchestrator to merge (`<scratch>/scratchpad/rework-A3/proposals.md`, not committed): D-157, D-158 and D-159 corrected, D-NEW-1 (test seams), D-NEW-2 (lint thresholds), the report section, HANDOFF and NOTES lines, lines for other pockets, and the disclosures.
- [x] T040 [US1] Converge against spec, plan and every review finding. Result: every requirement is held by a test that a planted defect breaks; each of the 49 findings is fixed (a test named for it, or a record corrected and disclosed in proposals.md); the deviations are disclosed (two r4 reds on the value shape only; r5's recorded command without quotes; `tests.txt` not recorded again).
- [x] T041 [US1] Test-first redo of three behaviours the planted defects showed untested (T036): `--from` refused without `--md` and with `--no-network`; `mountinfo`'s escapes decoded; an absent tool shown as "absent" in the Part 4 table. Code removed (commit 026b96a), tests red `evidence/redlogs/P001-A.A.r6.{json,log}`, then the code again (`scripts/p001/platform-facts.mjs`, `scripts/test/p001-platform-facts.test.mjs`). The walk test is renamed for its new case.
- [ ] T042 [US1] Independent review of version 3; then `tests.txt` recorded again from the merged commit, and the pocket marked done. The committed `tests.txt` is still version 2's run, and its header's "at 839bc28" is wrong: that green run was of uncommitted code, committed as 83d19c7 (review of version 2). Recording it is not part of this rework (`scripts/progress.py record` was not allowed); version 3's green run is saved outside the repository with its command and commit.
