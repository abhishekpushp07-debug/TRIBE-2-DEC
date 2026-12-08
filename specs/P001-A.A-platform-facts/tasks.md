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
- [ ] T013 [P] [US1] cgroup v1/v2 limits from the process's own paths, smallest up the tree, file named (`scripts/p001/platform-facts.mjs`).
- [ ] T014 [P] [US1] Versions from files for java, javac, gradle, maven, npm, yarn, pnpm, kotlinc, Android tools; `runs` and null versions; no raw output.
- [ ] T015 [P] [US1] Probes: download hosts, https archive, release-asset probe, statuses, answered count, true median, curl exit names, deadline, curl as a tool.
- [ ] T016 [P] [US1] Strict flags, `--from`, command and Node version in the JSON.
- [ ] T017 [P] [US1] Labels per row (`measured`, `documented`, `not measured`); documented facts only on their platform; the Part 4 table.
- [ ] T018 [US1] Run the tests green; record `evidence/P001-A.A/tests.txt` with `scripts/progress.py record`.
- [ ] T019 [US1] Simplify pass (D15, D16): lines and complexity before and after in `evidence/P001-A.A/simplify.txt`.
- [ ] T020 [US1] Capture `facts.json` with network, render `facts.md` with `--from`; re-run the Maven probe with its command in `maven-probe.txt`.
- [ ] T021 [US1] Correct D-157, D-158, D-159, C-004 and the report; add D-163; note `scripts/cpu-quota.mjs` for P001-A.C in `HANDOFF.md`.
- [ ] T022 [US1] Converge against spec and plan; harness before and after; independent review again.
