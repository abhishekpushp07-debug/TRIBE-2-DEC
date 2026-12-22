# W0-tools · Crucial files stay with the head (pocket P001-A.CRUCIAL)
**Does:** the gate checks that no commit signed by the hands has changed a crucial file. It also checks that every task line written or changed since D-208 has exactly one builder tag, and that the tag agrees with the crucial list (D-208).
**Files and interface:**
- `scripts/crucial.mjs check` (R1 to R4, R6): reads `plan/crucial-paths.txt` and `plan/crucial-anchor.txt` from HEAD.
  - It judges every commit HEAD reaches and the anchor does not, except what a pin reaches.
  - It fails on a hands commit that touches a listed path, and on a task line whose tag disagrees with the list.
  - Each `warning: ` line is a warning and fails nothing.
  - A change not yet committed on a listed path is a warning too (X51): the check judges commits, so the gate runs again after the commit.
  - Git calls follow the hardened practice of P001-A.GP and D-211.
- D-233 adds the P007 A02 generator, its test, defects list, red logs and evidence to the list.
- `scripts/task-lines.mjs` (X5): the one task-line reader of R4 and R7.
- `scripts/gate.mjs` (R5): runs the check from the root and fails closed on a non-zero exit, a signal, a crash or a missing script. The check's warnings go under `crucial_warnings`.
- `scripts/budget.py` (R7): `share` counts `[head]` and `[head-band]` as the head's pockets and skips `[overview]`. `target` stops on a line without exactly one tag.
- `plan/crucial-paths.txt` (the list) and `plan/crucial-anchor.txt` (the pinned anchor, X1; X52 moved it to `9ce8179`, the branch's tip before the merge into tribe, past 30 problems from before the check reached tribe, and dropped both pins; P001-A.LINT T011 added its nine entries). `evidence/P001-A.CRUCIAL/list-derivation.txt` classes every tracked file. E's six entries (`specs/P001-A.E/plan.md`; `evidence/paused-2026-12-12/notes/E-proposals.md`, section 5) joined the list once tribe was merged in. P001-A.PROG T079b adds the R11 link and replacement checks and evidence.
- `plan/crucial-paths.txt` (the list) and `plan/crucial-anchor.txt` (the pinned anchor, X1; X52 moved it to `9ce8179`, the branch's tip before the merge into tribe, past 30 problems from before the check reached tribe, and dropped both pins; P001-A.LINT T011 added its nine entries). `evidence/P001-A.CRUCIAL/list-derivation.txt` classes every tracked file. E's six entries (`specs/P001-A.E/plan.md`; `evidence/paused-2026-12-12/notes/E-proposals.md`, section 5) joined the list once tribe was merged in.
- P003-A.J adds the single epoch migration defect list.
- P003 adds the local PostgreSQL launcher, report, tests, defects and evidence for A.D, A.S and A.U.
- P003-A.V adds the restore smoke checks and their defect list.
- P003 adds the local PostgreSQL launcher, migration command validation, report, tests, seeded rehearsal and account fixtures without a worker login, optional worker configuration, benchmark count tests, defects and evidence for A.C, A.D, A.S and A.U.
- P003-A.B, A.E, A.F, A.G, A.H and A.V cover role provisioning, commit confirmation, exact session fields, account isolation, connection reuse and restore smoke checks. P004-A.B through A.G cover command storage, replay and the audited P002-A.L sweep (0015). A.N and A.O cover signed events, projection and recovery. A.F and A.N enforce explicit command and supplier policies (0016). A.Q and A.R cover database time and India display. A.V gives the caller contract.
- P003-A.N, A.M, A.T, A.P, A.L and A.O add defect lists for composite indexes, timestamp precision, query plans, staged constraints, the policy inventory, append-only history and the 0009 history protection migration.
**Tests:**
- `scripts/test/crucial.test.mjs`, `scripts/test/gate.test.mjs` (R5's four tests: the three "crucial" tests and "a change on a crucial path") and `scripts/test/budget.test.mjs` (R7).
- Red logs P001-A.CRUCIAL.r1 to .r21: r1 for the check, r2 for the gate call, r3 for the band, r4 to r15 for the five fix passes, and r16 to r21 for X51 across the T007 review rounds (r16 the first build, r17 the fix check, r18 the git-status redesign, r19 and r20 the v3 review's cases and order, r21 the narrow check's cut and order). No red log for "crucial: every line reaches a reader that waits before it reads": it passes at the code it pins and fails with x51-exit-forced planted.
**Mutation evidence:**
- `evidence/P001-A.CRUCIAL.mut-crucial/mutations.json`: 331 planted defects on crucial.mjs, task-lines.mjs, the gate call, budget.py and their tests; 331 caught (`specs/P001-A.CRUCIAL/defects/crucial.json`), run in full at 4532ec1.
- `evidence/P001-A.GP.mut-gate/mutations.json`: the gate's own list (`specs/P001-A.GP-tools/defects/gate.json`), run again in full at 4532ec1 beside it: 247 of 247 caught. Other jobs loaded the machine from about 14:20 UTC; a timeout counts as survived, and none happened.
**Decisions:** D-208 (the crucial test and the four builder tags), D-211 (a shallow clone passes when it holds the anchor), D-213 (how the reviews ran) and D-226 (the levels and caps after this unit). Spec rulings X9 (Python entries stay listed) and X10 (agent files stay listed).
**Reviews:** the crucial review of Rule 70, run as D-213 sets it, on two lenses (correctness, and evasion in normal work).
- Five fix passes, each fixed test-first: X1 to X8, X11 to X27, X28 to X33, X34 to X39 and X43 to X50 (see the spec's "Changes after" sections).
- The narrow check of the fifth pass found no blocker or major (`evidence/P001-A.CRUCIAL/review.md`).
- T007, the gate call and X51: the review (2 majors, 6 minors), the fix check (1 blocker, 3 majors, 3 minors), a third review (1 blocker, 1 major, 4 minors) that led the head to re-make X51 on git status, a review of that design (2 majors, 5 minors) and a narrow check of its fixes (2 majors, 3 minors, no blocker). Every blocker and major is fixed test-first; the narrow check's majors are proven by machine (12 of 12 plants caught by hand, every find checked), so no further reviewer runs (`evidence/P001-A.CRUCIAL/review.md`).
- The mutation run at c2f5b61 caught 330 of 331: `x51-exit-forced` lived, since TC1's test read the pipe while the check wrote. The test "crucial: every line reaches a reader that waits before it reads" starts reading 3 s late and kills it (1,183 of 3,000 lines with the defect, 3,000 without); the list, run again in full at that test's commit (4532ec1), caught 331 of 331.
**Open:** follow-ups, all minor: C2 (the spawn-error branch has no test), C3 (a warning is pinned only at a line's start), C4 with V3E2 (the gate's call and X51's git status have no timeout), E2 (23 list entries match nothing, so a mistyped entry's warning is one line among 23), E4 (the gate's JSON line does not name the root it judged), and the gate itself ends by process.exit after its JSON line, so on a pipe a line longer than the pipe's buffer can be cut, the effect TC1 measured in the check (set the exit code instead, as the check now does). Known limit: git status names an untracked file outside the sparse patterns, which `git add -A` refuses, so X51 warns on it (a warning; it fails nothing).
**Cost:** see `plan/cost-ledger.csv`, unit W0-tools.
- P001-A.S4 registers the five-layer comparison, capture and revision selection.
- P001-A.S4 adds Git archive and build plumbing checks, their fixtures and evidence.
