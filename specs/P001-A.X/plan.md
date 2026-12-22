# P001-A.X · Plan

No tables, endpoints or screens: one transcript, the findings table in the spec, and the fold's texts.

| file | change |
|---|---|
| `specs/P001-A.X/spec.md`, `plan.md`, `tasks.md` | new (version 1); T003 adds `## Answers`: the X2 table and X4 to X6 |
| `evidence/P001-A.X/ids.txt` | new: T002's transcript (X3, X4, X5's search) |
| `evidence/P001-A.X/review.md` | new: the review's typed findings and their answers (Rule 72) |
| proposals in the scratch folder (not committed) | X's section, report line and row X; the `HANDOFF.md` line; each new home's words (Q3's ledger row, any corrected owner id); a register entry only if a finding forces one |

## The transcript (T002; kind "measured read")

`evidence/P001-A.X/ids.txt` is one transcript that one bash shell runs line by line, as R's `sources.txt` is: its first line
prints `git rev-parse HEAD`, its next lines define the helpers, and every check is one command whose output follows it.
- `owner <id>` prints the id's `plan/progress.csv` line or `missing: <id>`; `entry <D-n|C-n>` prints the heading line of the entry in
  `plan/02-decision-register.md` or the row in `plan/conflicts.md`, or `missing: <id>`.
- The ids come from one `grep -o -h -E` over the X1 sources (the pocket ids `P0nn-[AB]\.[A-Z0-9]+`, and `D-[0-9]+`, `C-[0-9]+`),
  sorted and de-duplicated in the transcript, so nobody types them by hand.
- X4's grep and X5's search run as single commands, with their output unedited.
Running the whole file twice must give byte-identical output. What the lines mean stays with the head (T003).

## Crucial test (D-208, `plan/crucial-test.md`)

X writes no code and builds nothing. The storage owner (X5, Q3) and any new home are decisions (Rule 29; row P001-A.X of
`plan/05-builders-all.csv`: "The head writes decisions"), so T003 is `[head]`. The transcript chooses nothing, so T002 is
`[head-band]`. The proposals, the review and the fold are `[overview]`. X adds no path to the crucial list.

## Review (Rule 70 as D-213 amends it, at L3 under D-226)

One Opus reviewer with both pairs of lenses: correctness (each row's words hold at its file:line; each home exists as cited; the
table misses no finding of the X1 sources, checked on a sample of at least 4 pockets read in full; the transcript re-runs
byte-identical) and evasion in normal work (a finding with no home; a reason line that is a home in disguise or a non-answer; a
hand-off to a pocket whose title cannot hold the work; a C-008 hit labelled history that still plans an issuer; a new row no
finding forces). Typed and graded findings go into `evidence/P001-A.X/review.md`; the head rules. One fix pass for blockers and
majors; a fix check by a new reviewer only after a fix pass. At most 2 versions. Minors go to a follow-up pocket.

## Cost estimate per task group (D-213; list prices, Opus at $4 in and $20 out per million tokens, D-226)

| Group | Tasks | Estimate |
|---|---|---|
| Aim | T001 | about $2.50 (this version) |
| Transcript | T002 | $1.50 |
| Table, homes and simplify | T003, T004 | $4 |
| Proposals | T005 | $0.50 |
| Review, fix, check | T006 to T008 (T007 and T008 $0 with no blocker or major) | $2.50 review, $1.50 fixes |
| Fold | T009, T010 | $1 |
| **Total** | **T001 to T010** | **about $13.50; $12 with no blocker or major** |

Cap: $14 for the whole pocket (`plan/05-builders-all.csv` row P001-A.X: low $6, high $14). At the cap the agent stops and commits
what it has, and the head narrows the pocket or records the overrun (D-226). T002 to T005 run as one slice, one agent.

Skills (rule 17, D-198): spec-kit (spec, plan, tasks first), lean-context (the transcript as command blocks).

## Risks

- A finding is worded so no marker finds it; X1 reads every section in full, not by grep, and the review samples 4 pockets.
- An owner id is right but its pocket's title cannot hold the work; Q2 leaves that to the review's evasion lens.
- W's fold adds findings after T002; T002 starts only after W merges.

## X8 · Plan 05 verification

Render from the same inputs for writing and checking in `plan/tools/builders-plan.py`.
Use only in-memory comparisons on the check branch. Load openpyxl only for
`--xlsx PATH`. Test in an isolated temporary plan tree. No new dependencies,
budget decisions, changes to plan 05 or updates to progress. The CLI is outside
the product gate and keeps its existing D-200 file classification.

The unchanged redlog record and output live under `evidence/P001-A.X/`.
The existing tool was added after the phase base, outside the production paths
in `gate.config.json`. Its first X8 failure proves the rewrite at the recorded
parent. It cannot establish the first production edit at the phase base.

## X9 · Refresh after matching IDs

Pin the counts on a small mixed-status ledger first. The generator and fixture
form one change. Regenerate the CSV, Markdown and workbook together in a
second commit after checking exact ordered IDs, statuses and historical inputs.

## X8 and X9 · Carry forward the original acceptance

The original fold at cf26e13 had document evidence. Commits b3206ad
and e469a93 also touched scripts and this pocket. D-167 now requires
code evidence. Record the five existing generator cases on a clean
checkout through progress.py record. After committing the receipt,
use progress.py mark to refresh the already accepted row. Verify that
only its proof reference changes. The original reviewed scope and the
number of accepted pockets stay the same. The follow-ups still need
their own integration review.
