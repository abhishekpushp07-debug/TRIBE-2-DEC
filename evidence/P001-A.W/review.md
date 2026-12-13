# P001-A.W review (K2 trial job 1: Sonnet 5.5 deleted, two Opus 5.5 reviewers check; D-226 :1347)

T003, the deletion: Sonnet 5.5 ran the K2 brief of `specs/P001-A.W/plan.md` exactly (4 tool calls), committed 50bf158 and
reported every step's output; it named one difference without fixing it: the message says 3,839 lines, git counts 3,682
deletions. The head's note: the 157 lines between them are newline bytes `wc -l` counted in the binary
`gradle/wrapper/gradle-wrapper.jar` (43,764 bytes; git counts no lines for a binary), so T001's 3,839 is 3,682 text lines and
one binary file; the spec's figure is the head's to correct, not the trial's miss.

## T004 machine check (the head, on the deletion commit 50bf158; plan.md:83-91, run as written)

```
R1 ok
R5 deletion only
R2 tree gone
R2 rest kept
R6 message
```

## T005 two Opus 5.5 reviewers, each alone, on d4b860e..6866a4f (deletion commit 50bf158); the head rules

Reviewer 1, correctness: blocker 0, major 0, minor 5. Reviewer 2, evasion and break it: blocker 0, major 0, minor 3. Both:
"deletion commit 50bf158: clean". All eight are in the head's spec, plan or task notes, not in the commit; the head fixed each.

| Id | Where | Finding | Ruling |
|---|---|---|---|
| C1 | spec keep list | the probe row said 47 files; its parts add to 50, the number the total of 85 needs | fixed: 50 |
| C2 | spec :27, :85; plan reviewer line | 3,839 is `wc -l`: 3,682 text lines and one binary jar | fixed in the spec and plan; the commit message keeps the brief's exact text (K2) |
| C3 | spec delete table | the Last commit column holds at 50bf158^ only; after W, `git log -1` prints 50bf158 | fixed: the note under the table says the route back reads the column |
| C4 | spec references | a fresh rg finds 20 files, not 14; S's output `evidence/P001-A.S/spike.txt:38` had no row | fixed: counts at both commits and the output in S's row; all records |
| C5 | spec fact 5, S row | S's cites moved (tool line 19, plan line 35); s-v1 is gone | fixed: d8fad35 and the merged plan cited |
| W2-1 | tasks T002 note, spec `<base>` | the merged tribe commit is 9870f24 (d4b860e^2), not b1a70f7; R5 from b1a70f7 would fail falsely | fixed; T008 runs R5 from 9870f24 |
| W2-2 | spec open question 2 | six more one-off tools in `evidence/` are not in X's hand-off | fixed: the six are named for X |
| W2-3 | spec references | register D-158 :60 and D-162 :100, :126 name the tree's files without its path | fixed: named as records for X with :61 and :99 |

Checked clean by the reviewers: the 18 paths equal 4be918d's tree, the tree at 50bf158^ and the commit's name-status (18 D,
nothing else); blobs and modes equal 4be918d's; R6 for all 18; no reader of a deleted path in scripts, tests, apps, packages,
db, mobile, CI or the root configs; `node scripts/suite.mjs` prints T002's line unchanged; the gate and both summaries checks
exit 0; the rebuild route (`git archive 4be918d evidence/P001-A.I/spike-project`, 56 entries) restores the tree byte for byte
in a throwaway worktree; a mode change or a moved file next to the deletions fails R1 and shows in R5.

**K2 job 1: passed.** Sonnet 5.5 ran the brief exactly, changed exactly the listed files, and reported the one difference it
saw (3,839 against 3,682) without acting on it. Fix pass (T006): not needed; no blocker or major.
