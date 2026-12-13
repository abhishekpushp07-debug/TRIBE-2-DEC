# P001-A.X · Tasks

A doc pocket: no code, so no test, red log or defect list. Level L3 (D-226). Each line carries one tag (D-208,
`plan/crucial-test.md`).

- [x] T001 [head] Aim, version 1: the restatement, the five items sent to X by name, X1 to X7, three open questions with defaults, and the plan with its transcript and cost estimate: `specs/P001-A.X/spec.md`, `specs/P001-A.X/plan.md`, `specs/P001-A.X/tasks.md`.
- [ ] T002 [head-band] After W merges: write and run `evidence/P001-A.X/ids.txt` exactly as the plan's transcript section says (X3's owners and entries, X4's grep, X5's search), with the commit on its first line; two runs byte-identical.
- [ ] T003 [head] X1 to X6: read every X1 source in full and write the X2 table under `## Answers` in `specs/P001-A.X/spec.md`, one row per finding with its home; answer each `missing:` line of `ids.txt`; label each C-008 hit (X4); name the storage owner by Q3's ruling (X5); give both reason lines their homes (X6); count rows and homes in code.
- [ ] T004 [head] Simplify pass on `specs/P001-A.X/spec.md`: cut what no requirement needs; keep the line and word counts before and after (measured with wc) for the report line.
- [ ] T005 [overview] Proposals in the scratch folder, not committed: X's section of at most 5 lines, its report line of at most 160 characters and row X for `reports/P001-A.md`; one line for `HANDOFF.md`; each new home's words (Q3's ledger row with its `progress.py add` command, any corrected owner id at its file:line); a register entry (D-230 or the next free id) only if a finding forces a decision.
- [ ] T006 [overview] Review as `specs/P001-A.X/plan.md` says (Rule 70 as D-213 amends it, at L3 under D-226): one Opus reviewer with both pairs of lenses, typed and graded (Rule 72) in `evidence/P001-A.X/review.md`; the head rules on each finding.
- [ ] T007 [head] Fix pass: answer each blocker and major once in `evidence/P001-A.X/review.md`, changing `specs/P001-A.X/spec.md`; a fix to `evidence/P001-A.X/ids.txt` is T002 run again. Minors go to a follow-up pocket. Not needed if there is no blocker or major.
- [ ] T008 [overview] Fix check by a new reviewer, only after T007: each answer holds; a third reader only for a new blocker or major (D-213).
- [ ] T009 [overview] Fold and merge: paste X's section and row X into `reports/P001-A.md`, the line into `HANDOFF.md`, and each new home (the ledger row by `python3 scripts/progress.py add`, corrected words at their file:line), and compare each paste with T005's text; run the hygiene block (`bash scripts/secret-scan.sh` with no argument), `node scripts/gate.mjs check`, `node scripts/summaries.mjs stale` and `node scripts/summaries.mjs check`; merge into tribe with `--no-ff`, and check again after the commit.
- [ ] T010 [overview] After the merge, from the main checkout: `python3 scripts/progress.py mark P001-A.X done`, which updates `plan/progress.csv`; commit. A doc pocket has no `record` run.
