# P001-A.C · Review and fix pass

The review (T005): one Opus reviewer, both pairs of lenses, on the pocket at b99e5d6; its own run of the block is
`<scratch>/review/C/resources-review.txt` (not committed). The findings, grades and types are the reviewer's own
(its words are kept, not committed, at `<scratch>/review/C/findings.md`); F8's type is the head's, as the reviewer gave none.

## Findings

| id | finding | type | grade | normal work or deliberate only |
|---|---|---|---|---|
| F1 | The block's awk printed `memory.stat` in file order, so the "rss" column held total_cache and the "cache" column total_rss; the spec's memory figures and the "outside this shell's view" guess rested on the swapped columns | breaks R3 and Rule 40 | major | normal work |
| F2 | D-194's "stateless" is at register :693, not :694 | breaks R4 | minor | normal work |
| F3 | Three table cells carried no label; the report's "cannot be written" was not labelled inferred | breaks R4 | minor | normal work |
| F4 | The Gradle build's peak memory was handed to P006-A.1B, but P001-A.S runs the first release build (report row S depends on I and C) | breaks R4 | minor | normal work |
| F5 | D-221 changes D-195's row C without saying so | breaks a rule (the register's amend convention) | minor | normal work |
| F6 | R2 said the sizes "do not vary for one commit"; the git directory varies with worktrees and loose objects | breaks R2 | minor | normal work |
| F7 | The plan's hygiene grep read only `evidence/P001-A.C/` | breaks R6 | minor | normal work |
| F8 | The CPU cgroup match assumes `cpu` and `cpuacct` are mounted apart | new requirement (a known limit) | minor | normal work |

## The head's rulings (11 Dec 2026)

- R-C1, F1: fix. Each field prints by name (rss, cache, inactive_file, usage); run the block again with T002's procedure; the
  headroom is the limit minus the working set (usage minus total_inactive_file), labelled measured; rss and cache by name; correct
  every place the old figures went; delete the "outside the shell's view" sentence, which the review refuted.
- R-C2 to R-C8, F2 to F8: fix each as stated (F4: to P001-A.S, whose spec must carry it; F5: D-221's Status says it amends
  D-195's row C, with an "Amended by D-221" line after D-195's Undo, as D-219 did for D-168; F8: one known-limit line).
- D-221's status date is 2026-12-12.

## Fixes

- F1: the block reads usage, total_rss, total_cache and total_inactive_file by name and prints the working set (b3b1fea); it ran
  again at b3b1fea with T002's procedure, replacing `evidence/P001-A.C/resources.txt`. By name, total_rss is 61004 to 74568 KiB
  and total_cache 5800324 to 5800592 KiB, so most of the usage is page cache [measured]; the working set's median is 4699324 KiB
  and the headroom 9303008 KiB (8.87 GiB), not the 6.00 GiB of limit minus the median usage (14002332 - 7709076 = 6293256 KiB). The spec's measured section and table, the
  plan's T003 section, D-221's evidence, the report section and the report line carry the new figures; the guess is deleted.
- F2: the table cites register :693. F3: every factual cell is labelled; the report says "cannot be written [inferred]".
- F4: the spec's owners, retired list and out-of-scope line name P001-A.S, whose spec must carry the Gradle build's peak.
- F5: D-221's Status and the "Amended by D-221" line for D-195 are in the head's proposals (not committed).
- F6: R2 says what is fixed by the commit and what varies. F7: the hygiene grep reads `specs/P001-A.C/` too, with patterns that
  do not match their own text. F8: the spec's "Known limit" section.

No fix check runs unless the head asks (T007: a new reviewer on the fix diff).

## The fix check (T007)
One new Opus reviewer on the fix diff b99e5d6..ddf4fe5 and the head's fold proposals; it ran the block again at ddf4fe5 (5.6 s, exit 0): the headroom came out at 8.86 GiB against 8.87, total_cache and total_inactive_file within 0.01%, and every fixed figure matched `evidence/P001-A.C/resources.txt`. Verdict: no blocker or major.

| id | finding | type | grade | normal work or deliberate only |
|---|---|---|---|---|
| K1 | The "Amended by D-221" line moves every later register line down by one, so D-196's PIN-runs line is :734 and D-220's lines are :1152-1154 after the fold | breaks R4 (a wrong citation) | minor | normal work |
| K2 | This file kept one old-run figure, 5.98 GiB, in F1's fix | breaks Rule 40 | minor | normal work |
| K3 | The report line's "8.87 over working set" had no unit | breaks Rule 40 | minor | normal work |

The head fixed all three in the fold commit: the spec and D-221 cite :734 and :1152-1154; F1's fix gives 6.00 GiB with its arithmetic; the report line reads "8.87 GiB". No third reader (D-213).
