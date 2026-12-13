# P001-A.X · Decision register check

Phase P001-A (Build), pocket X, re-aimed by D-195 (row X, `reports/P001-A.md:33`: "every finding of C to W has its entry or a
reason; C-008 fixed", after W, Q, R and V). Level L3 (D-226): a doc pocket, one agent, one Opus review. Version 1, 13 Dec 2026
(T001: the aim). Changes a screen: no. Changes a production path: no.

## Restatement

The pockets C to W each left findings: work for later, gaps, known limits, minors sent onward and hand-offs to named pockets.
Findings files were retired (D-177, C-014): report lines and register entries replaced them, and X checks the result
(`reports/P001-A.md:127`). X makes one table of every such finding with its home, and closes the five items sent to it by name.
X writes no code. It adds a register entry, a conflict row or a ledger row only where a finding has no home and needs one, as
D-195 lets R do (register :721).

## Sent to X by name (measured at fd5d0fb)

| # | where | what it asks | requirement |
|---|---|---|---|
| 1 | `reports/P001-A.md:127` (U, retired) | "P001-A.X checks every finding of C to W" | X1 to X3 |
| 2 | `plan/conflicts.md:22` (C-008) | the owner's PIN sign-in replaces the books' issuer; "P001-A.X checks this fix (D-195)" | X4 |
| 3 | `plan/02-decision-register.md:1253` (D-225) | no P010 pocket fits, "so P001-A.X records the owner" of the storage file and its controls (:1250-1253) | X5 |
| 4 | `specs/P001-A.F/spec.md:158-161`, `reports/P001-A.md:171` | Express 5.2.1 lags 5.3.0; F's reason line "goes to P001-A.X" | X6 |
| 5 | `reports/P001-A.md:156` (P) | the payments test double, designed not built; "P021-A.B builds it by default (a finding for P001-A.X)" | X6 |

## Requirements

- **X1. The sources.** For C, D, E, F, I, N, O, P, Q, R, S, V and W, the retired G, H, J, K, L, M, T and U, and COST: each one's
  section and row in `reports/P001-A.md`, its `evidence/<pocket>/review.md`, and its `specs/<pocket>/tasks.md` lines left open or
  sent onward; and the open follow-ups line of `HANDOFF.md`. A finding is a sentence that leaves later work, a defect, a gap, a
  known limit, a minor sent onward or a hand-off to a named pocket. A review finding answered "fixed" is not a finding.
- **X2. The table.** One row per finding, in this spec under `## Answers` (D-177: no findings file): an id (X-1, X-2 ...), the
  source file:line, the pocket that left it, its words (at most 20, quoted), and its home, which is exactly one of: a register
  entry (`D-n`, its heading line), a conflict (`C-n`, its row), a ledger pocket (its `plan/progress.csv` line), a follow-up in
  `HANDOFF.md`, or `reason:` one line on why no home is needed. No row is left without a home. A finding that needs a home and
  has none gets one in the fold's texts (T005), named in its row.
- **X3. Owners that exist.** One transcript, `evidence/P001-A.X/ids.txt` (kind "measured read", run twice byte-identical), prints
  for every pocket id that the X1 sources name as a later owner its `plan/progress.csv` line or `missing: <id>`, and for every
  `D-n` and `C-n` they cite its heading line or `missing: <id>`. Each missing id gets a row in the X2 table and a fix in the fold
  (the corrected words at their file:line) or a reason.
- **X4. C-008 holds.** One grep, in the same transcript, of P001's own outputs (`reports/`, `HANDOFF.md`, `OWNER-ACTIONS.md`,
  `plan/02-decision-register.md` from D-196 on, `plan/progress.csv`, `specs/P001-A.*/` and `evidence/P001-A.*/review.md`) for
  issuer, Keycloak, PKCE, OIDC, "Google sign" and age in the token. Each hit is history (it names C-008, D-196 or the old plan as
  past), a quote of the guide or the books, a ledger title kept from the guide (D-195 keeps titles), or a fix in the fold. The
  guide and the books are never edited: C-008 overrides them.
- **X5. The storage owner (D-225).** Name the pocket that builds the storage file, the mint counter and its alert, and the other
  controls of D-225 (:1250-1253), before P010-A.2D and before any pocket that uploads to the buckets. T001's search found no guide
  phase before P010 that builds an object store: `grep -l -i -E 'presign|object stor|bucket|signed url'` over
  `memory/product/TRIBE-BUILD-GUIDE/phases/P0*.md` gives P001, P024, P032, P062, P063 and P071 (P024's hit is money buckets).
  T003 re-runs the search in the transcript and applies Q3.
- **X6. The two reason lines.** Express: F's line (`specs/P001-A.F/spec.md:159-161`) goes into the X2 table with its home, the
  first ledger pocket that updates the API's dependencies (T003 names it from `plan/progress.csv`, or a reason). The payments
  double: P021-A.B's ledger line, and whether its guide text builds the double; if not, the pocket that does, or a reason.
- **X7. The fold's texts** (T005, in the scratch folder): X's section of at most 5 lines with its report line of at most 160
  characters and row X; one `HANDOFF.md` line; each new home's words; a register entry only if a finding forces a decision.

## Out of scope and must not

- No code, no test, no change to `scripts/`, `apps/`, `db/` or any production path; no edit to the guide, the books or `try/`.
- No new finding hunt in code: X reads what the pockets wrote. A defect X happens to see goes in the table as a finding of X.
- The tag pockets still open at T002 (LINT, RIV, GP, S4) carry their own findings into their own folds; Z checks them.
- No web read: every source is in the repository.

## Tests

None: a doc pocket. The transcript runs twice byte-identical (X3, X4), and the review checks the table against the sources.

## How success is measured

- Every finding in the X1 sources has one row; every row has one home (counted in code from the table at T003).
- `ids.txt` prints no `missing:` line that the table does not answer.
- Every C-008 hit is labelled; the storage owner is named; both reason lines have homes.

## Assumptions

- [inferred] W adds few findings (it deletes code); T002 starts only after W merges, so W's are read too.
- [assumed] The sources are as committed at T002's commit, which `ids.txt` prints on its first line.

## Open questions (each with a default, Rule 14)

- **Q1. Scope.** A: the letters C to W as the row says, plus COST and the HANDOFF follow-ups line (default). B: every done P001-A
  pocket, A, B, I and PROG too. A is the row's words; A, B and PROG were closed by their own folds, and their open follow-ups
  are on the HANDOFF line, which A reads.
- **Q2. A finding with a home already named in its own text** ("goes to P003-A.V"). A: the row quotes it and `ids.txt` checks
  the id (default). B: re-judge every hand-off's fit. A keeps X a check; a wrong fit is a reviewer's finding.
- **Q3. The storage owner.** A: a new ledger row `<phase>-A.STORE` ("The storage file: two Spaces buckets, presigned reads and
  writes, the mint counter and its alert (D-225)"), placed after the last pocket it needs (the config registry P002-A.K; for the
  counter, the metrics pocket P004-A.S) and before P006, added at the fold with `progress.py add`, so the total grows by one
  (default). B: widen an existing pocket's scope (P002-A.K, the config registry). C: leave it to P010's change plan. A gives
  D-225's controls an owner before any upload and keeps P010 as the guide wrote it; B hides a build in a config pocket; C is
  what D-225 ruled out.

## The head's rulings (13 Dec 2026)

Q1 to Q3 take their defaults. Q1: the row's words, C to W, plus COST and the HANDOFF follow-ups line. Q2: a hand-off's fit is the
review's to question, not T003's. Q3: a new row; T003 sets its phase from what the storage file needs, read in the guide's P002
and P004 texts, and states the reason in the row's words. The slice T002 to T005 starts only after W merges.
