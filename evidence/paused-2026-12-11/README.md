# Work paused by the owner's order of 11 Dec 2026, 02:45 IST ("stop until Sunday 2 pm IST")

Two builders were stopped mid-task. This folder keeps their work, so nothing is built twice. It is NOT reviewed and NOT
merged. On resume, put each back on its branch (`git apply --index`), check it, and finish it under God's Plan.

| Files | What it is | State when paused |
|---|---|---|
| `GPF-committed.patch`, `GPF-wip.patch` | P001-A.GP follow-ups F1 to F7 (branch `gp-fu`; spec R67 to R73, tasks T008 to T015) | spec committed (from 3ccb6fd); code, tests, red logs r64 to r68 and list changes uncommitted; the gate list's planted-defect run was stopped (its planted file was put back by `mutate.mjs` itself) |
| `CRUCIAL-committed.patch`, `CRUCIAL-wip.patch` | P001-A.CRUCIAL part 1 (branch `gp-crucial2`, from 553182d): T001, T002 (the anchor commit), T004, part of T005 | part 1 built and reviewed by C1 and A1 (1 blocker, 7 majors; the head's rulings X1 to X8); the fix pass was mid-way (red log r5 written, code and spec partly changed) |

Each `-committed.patch` is the branch's committed diff from its base on `tribe` (named above). Each `-wip.patch` is the
builder's uncommitted work on top of it; the builder was stopped mid-task, so check it before trusting it. The rulings
X1 to X8 and the reviewers' findings were in the session's scratch notes: X1 pins the anchor (judge `<anchor>..HEAD`,
fail when HEAD does not reach it), X2 judges a hands merge against the union of its parents' lists, X3 normalizes
paths (a folder entry matches its bare path too), X4 lists every file a tool reads by default (`makefile`,
`GNUmakefile`, `eslint.config.*`, `.npmrc`, the cron script, the roadmap), X5 shares one task-line reader between the
check and the budget, X6 adds a killing test for every surviving plant, X7 fails a hands merge with no merge base, X8
records it all in the spec. Note for resume: if the anchor commit changes when the branch is rebuilt, record the new id.
