# P001-A.X · Decision register check

Phase P001-A (Build), pocket X, re-aimed by D-195 (row X, `reports/P001-A.md:33`: "every finding of C to W has its entry or a
reason; C-008 fixed", after W, Q, R and V). Level L3 (D-226): a doc pocket, one agent, one Opus review. Version 1, 13 Dec 2026
(T001: the aim). Changes a screen: no. Changes a production path: no.

## Restatement

The pockets C to W each left findings: work for later, gaps, known limits, minors sent onward and hand-offs to named pockets.
Report lines and register entries replaced findings files (D-177, C-014). X makes one table of every such finding with its home,
and closes the five items sent to it by name.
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

The original X1 to X7 document review used a byte-identical transcript
(X3, X4) and checked the table against its sources. X8 and X9 add code.
Their checks in scripts/test/builders/plan.test.mjs are recorded under
evidence/P001-A.X/tests/ for D-167, checks 1 to 3.

- `X8 checks fresh text without touching it or requiring workbook support`
- `X8 names stale and absent text without repairing either`
- `X8 checks a workbook without saving and catches formula and sheet edits`
- `X8 rejects a missing or corrupt workbook and invalid arguments without writes`
- `X9 counts this ledger and dates the historical budget without changing its inputs`

## How success is measured

- Every finding in the X1 sources has one row; every row has one home (counted in code from the table at T003).
- `ids.txt` prints no `missing:` line that the table does not answer.
- Every C-008 hit is labelled; the storage owner is named; both reason lines have homes.

## Assumptions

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

## Answers (T003; the head ruled `### For the head` on 13 Dec)

Read in full at 2eb3786 (`evidence/P001-A.X/ids.txt:1`): the X1 sources of Q1's ruling. The reviews of COST, J, K and U leave
no open finding; COST has no report section, row or tasks file. "register" is
`plan/02-decision-register.md`, "ledger" `plan/progress.csv`, "conflicts" `plan/conflicts.md`. A home marked "(proposal)" is a
choice for the head, listed again under `### For the head`; its words are T005's.

### X2. The table

| id | source | by | words | home |
|---|---|---|---|---|
| X-1 | `reports/P001-A.md:102` | C | "later places are read by V, P002-A.Q, R, P002-A.U or P006-A.1O, E and S" | register: D-221, register :1169 (V, R, E and S are done) |
| X-2 | `evidence/P001-A.C/review.md:18` | C | "The CPU cgroup match assumes `cpu` and `cpuacct` are mounted apart" | reason: a known limit of C's one-off read (R-C8, :26); a later read is its own pocket's (D-221) |
| X-3 | `reports/P001-A.md:93` | D | "upgrade by 7 May 2030 [inferred]" | register: D-201, register :891 |
| X-4 | `reports/P001-A.md:95` | D | "P005-A.U will fix one (D-175)" | ledger: P005-A.U, ledger :147 |
| X-5 | `reports/P001-A.md:95` | D | "for the other five, not known yet" | reason: superseded: the harness has 2 known red now (`reports/P001-A.md:213`), each with its owner, P007-A02, in `scripts/test/known-red.json` |
| X-6 | `evidence/P001-A.D/review.md:242` | D | "the check's producers can still fail unseen" | reason: left as is by that answer: D's run is a one-off record, and E's `scripts/pg-install.sh` is the install path |
| X-7 | `specs/P001-A.D/tasks.md:7` | D | "independent review into `evidence/P001-A.D/review.md`; merge; `scripts/progress.py mark`" | reason: done, left unticked: four reviews in `evidence/P001-A.D/review.md`; ledger :5 done |
| X-8 | `evidence/P001-A.D/review.md:17` | D | "C-126 sets P001.md:35, V-20 and D-132 against D-201" | reason (`missing: D-132`): the first build's decision in the guide (GUIDE.md:563-567; C-126, conflicts :140); this register starts at D-154 |
| X-9 | `specs/P001-A.E/tasks.md:21` | E | "rewrite a password only when its login fails with SQLSTATE 28P01" | HANDOFF: `HANDOFF.md:16`, "E's follow-up T014" (N1, N2) |
| X-10 | `evidence/P001-A.E/review.md:18` | E | "A stale `postmaster.pid` naming a live postgres-owned process" | reason: deliberate only, a known limit in E's spec (R-E6, :31) |
| X-11 | `evidence/P001-A.E/review.md:88` | E | "every process's command line is world-readable" | reason: deliberate only, a known limit in E's spec (:97); the session's test database only (D-229 builds App Platform's connection from parts) |
| X-12 | `evidence/P001-A.E/review.md:89` | E | "Two `scripts/test-db.sh` runs at once fail one in up to 3 of 10" | reason: deliberate only and pre-existing, a known limit in E's spec (:97); `make testdb` is safe |
| X-13 | `reports/P001-A.md:135` | E | "`app_worker` and `db/testdb.mjs`'s default env path to P003-A.U" | ledger: P003-A.U, ledger :87 |
| X-14 | `reports/P001-A.md:135` | E | "`db/rehearse.mjs` to P003-A.D" | ledger: P003-A.D, ledger :70 |
| X-15 | `reports/P001-A.md:135` | E | "the slow-query script to P003-A.S" | ledger: P003-A.S, ledger :85 |
| X-16 | `reports/P001-A.md:135` | E | "the restore-smoke script to P003-A.V, the guide's backup and restore smoke" | ledger: P003-A.V, ledger :88 |
| X-17 | `specs/P001-A.E/tasks.md:18` | E | "the HANDOFF lines, with the ask for the first new container" | HANDOFF: `HANDOFF.md:16` (`evidence/P001-A.E/new-container.txt`, not yet written) |
| X-18 | `specs/P001-A.F/tasks.md:14` | F | "for NestJS 11 and TypeScript 5.9, and P001-A.X keeping the choice (ruling F1)" | ledger (proposal): P002-A.P, ledger :52, re-reads both support statements when it pins the API's versions |
| X-19 | `reports/P001-A.md:172` | F | "Express 5.2.1 lags 5.3.0, the only supported 5.x, and its reason line goes to P001-A.X" | ledger (proposal): P002-A.P, ledger :52 (X6) |
| X-20 | `evidence/P001-A.F/review.md:37` | F | "a file marked assume-unchanged passes the clean-tree check" | reason: deliberate only; the tool left in F's closing commit 094fd9e |
| X-21 | `specs/P001-A.F/tasks.md:20` | F | "Fold and merge: the entry, if ruled, into `plan/02-decision-register.md`" | reason: done, :20 and :21 left unticked; ledger :7 done |
| X-22 | `reports/P001-A.md:53` | I | "follow-up T093: R1's test runs the script copy from another working folder" | reason: done (`specs/P001-A.I/tasks.md:107`); its fix check found no blocker or major (`evidence/P001-A.I/review.md:340`) |
| X-23 | `evidence/P001-A.I/review.md:345` | I | "Known limits (D-214: only a deliberately wrong edit of the script makes them; not fixed)" | reason: deliberate only (D-214), the fix check's ruling |
| X-24 | `evidence/P001-A.I/review.md:259` | I | "a FIFO at a file it reads makes it wait instead: an open issue in the proposals" | reason (proposal): deliberate only (D-214): a FIFO in the SDK folder needs a deliberate act; the issue reached no register text |
| X-25 | `evidence/P001-A.N/review.md:50-51` | N | "so P001-A.X records the storage owner, which must land before P010-A.2D [inferred]" | ledger (proposal): P002-A.STORE, new (X5) |
| X-26 | `reports/P001-A.md:149` | N | "Not documented: keys per bulk delete, Spaces' longest SDK expiry, how long a purge takes, a presigned read after delete" | ledger (proposal): P002-A.STORE, the first pocket that deletes a stored object (`evidence/P001-A.N/review.md:17`) |
| X-27 | `evidence/P001-A.N/review.md:28` | N | "the account-deletion sweep is P080's (G12)" | ledger: P080-A.2A, ledger :3079, G12's first pocket (register :1252) |
| X-28 | `evidence/P001-A.O/review.md:59-60` | O | "P041 and P043 specify the exact protocol as crucial code and plant each gap as a defect" | register: D-228, register :1379 |
| X-29 | `evidence/P001-A.O/review.md:67` | O | "on Cloud, rules 2 and 4 count only after the sandbox test shows Cloud honours it" | register: D-228, register :1379 (rule 4) |
| X-30 | `evidence/P001-A.O/review.md:26` | O | "A known limit of the tool, deleted at T010" | reason: O-C5 and O-E1 to O-E3 (:24, :26-28); the tool left at 627c02a |
| X-31 | `specs/P001-A.O/tasks.md:23` | O | "After the merge, from the main checkout: `python3 scripts/progress.py mark P001-A.O done`" | reason: done, left unticked; ledger :16 done |
| X-32 | `reports/P001-A.md:157` | P | "P021-A.B builds it by default (a finding for P001-A.X)" | ledger: P021-A.B, ledger :686; its guide text builds it (X6) |
| X-33 | `evidence/P001-A.P/review.md:32` | P | "the adapter's pocket reads the other notification types" | register: D-227, register :1365 (Risks: what is not read) |
| X-34 | `evidence/P001-A.P/review.md:35` | P | "Live mode's cost unknown (not read)" | register: D-227, register :1365 (Risks) |
| X-35 | `reports/P001-A.md:156` | P | "a group live class is not documented and is treated as Play" | register: D-227, register :1365 (Choice, Risks) |
| X-36 | `specs/P001-A.P/tasks.md:10` | P | "Proposals in the scratch folder, not committed" | reason: done, left unticked: D-227 and P's section are folded; ledger :17 done |
| X-37 | `reports/P001-A.md:178` | Q | "P007-A.PIN re-runs at the instance size" | ledger (proposal): P007-A.PIN, new (X-76) |
| X-38 | `specs/P001-A.Q/tasks.md:13` | Q | "the engines finding's reason line for P001-A.X (decided by D-196 :747, owned by P007-A.PIN)" | ledger (proposal): P007-A.PIN, new (X-76) |
| X-39 | `evidence/P001-A.Q/review.md:17` | Q | "P007-A.PIN's re-run should print the change in steal at both ends of each series" | ledger (proposal): P007-A.PIN, new (X-76) |
| X-40 | `evidence/P001-A.Q/review.md:19` | Q | "run directly skips every guard in the parent" | reason: deliberate only; the tool left at ae22dae |
| X-41 | `specs/P001-A.Q/tasks.md:20` | Q | "After the merge, from the main checkout: `python3 scripts/progress.py mark P001-A.Q done`" | reason: done, left unticked; ledger :18 done |
| X-42 | `reports/P001-A.md:165` | R | "P001-A.V takes the connection plan and TLS" | register: D-229, register :1397 |
| X-43 | `reports/P001-A.md:165` | R | "P002-A.Q the role rows and OA-08's steps" | ledger: P002-A.Q, ledger :53 |
| X-44 | `reports/P001-A.md:165` | R | "if BLR1 offers Advanced, not documented" | ledger: P002-A.Q, ledger :53 ("the launch database's facts", `evidence/P001-A.R/review.md:20`) |
| X-45 | `reports/P001-A.md:164` | R | "pg_stat_statements is listed for 18, its preload not documented" | ledger: P003-A.S, ledger :85 (`specs/P001-A.R/spec.md:22`) |
| X-46 | `evidence/P001-A.R/review.md:24` | R | "the cap's bound is P002-A.Q's" | ledger: P002-A.Q, ledger :53 |
| X-47 | `specs/P001-A.R/tasks.md:10` | R | "Proposals in the scratch folder, not committed" | reason: done, left unticked: T009 pasted its text (:14) |
| X-48 | `reports/P001-A.md:206` | S | "P006-A.1B takes the release block and the metadata alignment (finding)" | ledger: P006-A.1B, ledger :158 |
| X-49 | `evidence/P001-A.S/review.md:58` | S | "the daemon's HOME stays P006-A.1B's finding" | ledger: P006-A.1B, ledger :158 (with `-XX:-UsePerfData`, :25) |
| X-50 | `evidence/P001-A.S/review.md:21` | S | "the runner's own limit is that pocket's to read" | register (proposal): D-221, register :1169: the first CI pocket reads it (P002-A.U or P006-A.1O, X-1) |
| X-51 | `evidence/P001-A.S/review.md:57` | S | "known limit of a tool T009 deletes" | reason: S-F1 and S-F2 (:57-58); the tool left at 42ec65b |
| X-52 | `reports/P001-A.md:191` | V | "What the reads do not document goes to the pocket that checks it (P002-A.Y live, P002-A.Q in its files)" | register: D-229, register :1397 ("Not documented") |
| X-53 | `reports/P001-A.md:191` | V | "P002-A.Y goes to L2 for its deletions" | ledger: P002-A.Y, ledger :61 (its level in D-229's Status) |
| X-54 | `evidence/P001-A.V/review.md:51` | V | "P002-A.Q's API refuses to start unless its database user is `app_user`, with a test" | register: D-229, register :1397 ("Rules, each tested by P002-A.Q") |
| X-55 | `evidence/P001-A.V/review.md:85` | V | "honours the test-only `x-probe-actor` header in every build" | HANDOFF: `HANDOFF.md:7`, "P002-A.Q refuses the `x-probe-actor` header unless the test mode is on" |
| X-56 | `plan/02-decision-register.md:55` | W | "`spike-project/settings.gradle.kts` lists `google()`, then the mirror, then `mavenCentral()`" | register (proposal): D-158, register :52, gains an "Amended by D-170" line after :61 |
| X-57 | `plan/02-decision-register.md:60` | W | "delete the mirror line from `settings.gradle.kts`" | reason: the app's own build file from P006 (D-158 "applies to the app from P006", :53), not the tree |
| X-58 | `plan/02-decision-register.md:61` | W | "on `evidence/P001-A.I/spike-project/gradle/verification-metadata.xml`" | register (proposal): D-158's line (X-56); the counts re-run from 4be918d (`specs/P001-A.W/spec.md:60-62`) |
| X-59 | `plan/02-decision-register.md:99` | W | "the spike is kept as a buildable tree" | register (proposal): D-162, register :97, gains an "Amended by D-170" line after :127 |
| X-60 | `plan/02-decision-register.md:100` | W | "read every version from the spike's `gradle/libs.versions.toml` and `gradle-wrapper.properties`" | reason: history, a past read; its tool's route is at :127 |
| X-61 | `plan/02-decision-register.md:126` | W | "change the version catalogue and regenerate `gradle/verification-metadata.xml` (D-158)" | reason: the app's catalogue from P006, not the tree |
| X-62 | `specs/P001-A.W/spec.md:197` | W | "`evidence/P001-A.A/mutations.py`, 210 lines" | HANDOFF (proposal): a clause on `HANDOFF.md:7`: deleted from an exact list (D-170, register :262; D-173's `scripts/mutate.mjs`) |
| X-63 | `specs/P001-A.W/spec.md:197` | W, I | "`evidence/P001-A.I/mutations.py`," | HANDOFF (proposal): X-62's clause; I kept it "until" D-173's runner (`evidence/P001-A.I/review.md:59`) |
| X-64 | `specs/P001-A.W/spec.md:198` | W | "`evidence/P001-A.PROG/mutations.py`, 605" | HANDOFF (proposal): X-62's clause, after PROG's T079, which edits it (`HANDOFF.md:7`) |
| X-65 | `specs/P001-A.W/spec.md:198` | W | "`evidence/paused-2026-12-08/workflows/`" | reason (proposal): `pocket-build.js`, a record of the paused work, not the tool of a kept output (`specs/P001-A.W/spec.md:130`) |
| X-66 | `specs/P001-A.W/spec.md:199` | W | "`pocket-build.js`, `pocket-review.js` and `signin-decision.js`" | reason (proposal): `pocket-review.js`, as X-65 |
| X-67 | `specs/P001-A.W/spec.md:199` | W | "`pocket-build.js`, `pocket-review.js` and `signin-decision.js`" | reason (proposal): `signin-decision.js`, as X-65 |
| X-68 | `specs/P001-A.W/spec.md:199` | W | "`evidence/paused-2026-12-12/notes/crucial-final-edits.py`" | reason (proposal): a note of the 12 Dec pause, as X-65 |
| X-69 | `specs/P001-A.W/spec.md:200` | W | "`crucial-final-edits-cru.py`" | reason (proposal): as X-68 |
| X-70 | `specs/P001-A.W/spec.md:200` | W | "`evidence/simplicity-audit/cut-product/branches.cjs`" | reason (proposal): the audit's record, kept as W's references keep it (:130) |
| X-71 | `specs/P001-A.W/spec.md:198` | W | "the audit's sketches under `evidence/simplicity-audit/cut-tooling/`" | reason (proposal): the audit's measured record; D-173 cites its sketch (`cut-tooling/notes.txt:35`, register :307) |
| X-72 | `reports/P001-A.md:108` | G | "The loop is P002-A.L's" | ledger: P002-A.L, ledger :48 |
| X-73 | `reports/P001-A.md:108` | G | "go to P004-A.J to P004-A.L, which move to the first remote call, the SMS, in P007-A.P" | ledger: P004-A.J to P004-A.L, ledger :106-108, run in P007-A.P, ledger :228 (D-181) |
| X-74 | `reports/P001-A.md:17` | G | "claim and re-read move to P002-A.L and P004-A.H-M with 3 named tests" | ledger (proposal): P004-A.J to P004-A.L, ledger :106-108, in P007-A.P, ledger :228; the corrected words at :17, "P004-A.J-L in P007-A.P", as :108 and G's R2 say |
| X-75 | `evidence/P001-A.G/review.md:26` | G | "leaves only the supplier's own key not verified until OA-09" | ledger (proposal): P100-A.SMS, new (X-76), which writes the supplier's sender after OA-09 (register :767) |
| X-76 | `evidence/P001-A.G/review.md:13` | G | "The ledger rows P007-A.OTP, P007-A.PIN and P100-A.SMS are added after PROG version 4 merges" | ledger (proposal): the three rows by `progress.py add`, as D-196 carries them (register :737); answers `missing: P007-A.OTP` and `missing: P007-A.PIN` |
| X-77 | `reports/P001-A.md:112` | H | "V records how /api reaches the API, prefix handling included [inferred]" | register: D-229, register :1397 |
| X-78 | `reports/P001-A.md:112` | H | "P002-A.Y checks it on the first deploy, once the owner has followed OA-08's steps" | ledger: P002-A.Y, ledger :61 |
| X-79 | `reports/P001-A.md:116` | J | "P002-A.I generates the client and V records the method" | ledger: P002-A.I, ledger :45 (V's method: D-229) |
| X-80 | `reports/P001-A.md:116` | J | "the first emulator call is P006-A.1O's, in CI" | ledger: P006-A.1O, ledger :171 |
| X-81 | `reports/P001-A.md:116` | J | "the first live check P002-A.Y's" | ledger: P002-A.Y, ledger :61 |
| X-82 | `reports/P001-A.md:116` | J | "the first real-phone call P006-B's" | ledger: P006-B.1, ledger :209 |
| X-83 | `reports/P001-A.md:120` | K | "P013-A.B's confirmation test measures resume over a real network" | ledger: P013-A.B, ledger :420 |
| X-84 | `reports/P001-A.md:120` | K | "P013-A.L runs the guide's test 5" | ledger: P013-A.L, ledger :430 |
| X-85 | `reports/P001-A.md:120` | K | "uploads carry an idempotency key" | ledger: P013-A.B, ledger :420, with the resume in K's R1 (`specs/P001-A.K/spec.md:9`) |
| X-86 | `reports/P001-A.md:120` | K | "the request-body limit is P002-A.O's" | ledger: P002-A.O, ledger :51 |
| X-87 | `reports/P001-A.md:124` | L | "P016-A.B records the packaging decision with Mux as the supplier (D-186)" | ledger: P016-A.B, ledger :510 |
| X-88 | `reports/P001-A.md:124` | L | "the spike's time and sizes become metrics 8 and 12, from real phones only [inferred]" | ledger: P013-B.1, ledger :445 (metric 8), and P016-B.1, ledger :535 (metric 12), the first benchmark runs in the phases `benchmarks/metrics.md:28` and :32 name; real phones only (L's R2) |
| X-89 | `reports/P001-A.md:140` | M | "An expired token goes to P017 (R2, tests M and O) and, for paid content, to P022 (test O)" | conflict: C-019, conflicts :33 (Tests: P017-A.M, P017-A.O, P022-A.O) |
| X-90 | `reports/P001-A.md:140` | M | "P017-A.N, P017-A.O and P022-A.O hold only after expiry [inferred]" | conflict: C-019, conflicts :33 (the gap) |
| X-91 | `reports/P001-A.md:140` | M | "P017 gains three tests by intended name" | conflict: C-019, conflicts :33 (the grant check, the explicit lifetime, the re-check on renewal) |
| X-92 | `reports/P001-A.md:140` | M | "DRM and FLAG_SECURE go to P022 [inferred]" | conflict: C-019, conflicts :33 (paid content adds DRM and FLAG_SECURE) |
| X-93 | `reports/P001-A.md:140` | M | "Mux's token facts are not, until P017-A.A reads them" | ledger: P017-A.A, ledger :539 |
| X-94 | `evidence/P001-A.M/review.md:9` | M | "the next conflict id stays C-128" | reason (`missing: C-128`): the next free id, not an entry (`HANDOFF.md:6`: "Next ids D-230, C-128") |
| X-95 | `reports/P001-A.md:144` | T | "P084 measures PostgreSQL's load on the managed database (D-201)" | register: D-201, register :891 |
| X-96 | `reports/P001-A.md:144` | T | "no pocket names PostgreSQL's own memory" | register (proposal): D-221, register :1169: the pocket that first sizes the managed database reads it, P002-A.Q (`evidence/P001-A.R/review.md:20`) |
| X-97 | `reports/P001-A.md:144` | T | "The phone's cold start and memory are metrics 1 and 10, from real phones, first in P006-B" | ledger: P006-B.1, ledger :209 |
| X-98 | `reports/P001-A.md:128` | U | "P005-A.U makes `make numbers` check the labels in reports/*.md (D-175)" | ledger: P005-A.U, ledger :147 |
| X-99 | `reports/P001-A.md:128` | U | "P001-A.X checks every finding of C to W" | reason: this pocket; this table is the check |
| X-100 | `HANDOFF.md:7` | PROG | "P001-A.PROG T077 to T079" | HANDOFF: `HANDOFF.md:7` |
| X-101 | `HANDOFF.md:7` | SUITE | "P001-A.SUITE's list in its card" | HANDOFF: `HANDOFF.md:7` |
| X-102 | `HANDOFF.md:7` | GP | "P001-A.GP's G1 to G7 in its card" | reason: GP is open at T002 (ledger :32) and folds its own (Out of scope) |
| X-103 | `HANDOFF.md:7` | SUITE | "P001-A.SUITE has no ledger row yet" | HANDOFF: `HANDOFF.md:7`, "add it once its spec's `## Tests` names every test exactly" (answers `missing: P001-A.SUITE`) |
| X-104 | `HANDOFF.md:7` | - | "it must refuse an unknown flag (a `scripts/` change, L2)" | HANDOFF: `HANDOFF.md:7` |
| X-105 | `evidence/P001-A.X/ids.txt:8` | X | "P0[0-9]{2}-[AB]" | reason: the ids regex misses P100-A.SMS (G's review :13), the one such id in the sources, answered by hand in X-76; T007 widens it if the review asks |
| X-106 | `evidence/P001-A.X/ids.txt:142` | X | "apps/api apps/issuer" | HANDOFF (proposal): a clause on `HANDOFF.md:7`: P007's A02 unit deletes `apps/issuer/` and `scripts/test/p007-issuer.test.mjs` and every reference to them (`package.json:18`, `apps/api/test/auth.test.ts:19` (the test that starts the double), `scripts/suite.mjs:16-17` and `scripts/test/suite.test.mjs:40`, the second entry of `scripts/test/known-red.json`, `scripts/test/test-names.json:267`, `gate.config.json:7`, `plan/repo-map.md:26`) (C-008: "V-07 needs no issuer double"; D-220 does not list them) |
| X-107 | `reports/P001-A.md:21` | L | "Mux converts; FFmpeg stays a fixture tool for P013 and P016" | reason: nothing to build: FFmpeg 6.1.1 is already in the container (D-157, register :41; `evidence/P001-A.A/facts.txt:97`) and Mux, not FFmpeg, converts (D-186, register :555) |
| X-108 | `reports/P001-A.md:149` | N | "R2's read rate per bucket" | reason: only R2 needs it, and D-225 has the head weigh (b) or (c) only when the spend alert fires (register :1251); read then |
| X-109 | `specs/P001-A.S/tasks.md:13` | S | "so no entry and a reason line for P001-A.X" | reason: no register entry: R6's test is not met, 62.6% of C's headroom under load and 53.9% quiet (`reports/P001-A.md:206`; D-221) |

Rows and homes, counted in code (a script over this table's rows, each quote checked at its line or lines): 109 rows, each with one
home: 17 register entries, 4 conflicts, 40 ledger pockets, 11 `HANDOFF.md` follow-ups and 37 reasons; 27 of them are proposals.
T007 added X-107 to X-109 and moved X-88 from a reason to the ledger (X6-6 to X6-9).

### X3. Owners that exist

`ids.txt` checks 107 ids from 1,947 source lines: 102 print their ledger line, heading or row, 5 print `missing:`, each answered:
C-128 (X-94), D-132 (X-8), P001-A.SUITE (X-103), P007-A.OTP and P007-A.PIN (X-76). By hand: P100-A.SMS is missing too (X-76,
X-105); the phase owners with no pocket id (P084, P041, P043, P017, P022, P006-B, P080) have their homes in X-28, X-82, X-89 to
X-92, X-95 and X-27.

### X4. C-008 holds

The grep (`ids.txt:126`, 26 hits) and C-008's row (`ids.txt:125`). Each is labelled; none plans an issuer.
- History, naming C-008, D-196 or the old plan as past (7): `OWNER-ACTIONS.md:80` ("This replaces D-185 (Google sign-in)"); register
  :753 (D-196's rejected option (b)), :771 (D-196's Undo: "the first build's OIDC path"); `specs/P001-A.Q/spec.md:12` ("so there
  is no issuer"); `specs/P001-A.X/plan.md:34`, `spec.md:20`, `spec.md:42` (C-008's check).
- A quote of the guide or the books (2): register :740 (D-196: "Books: A02 assumes one issuer with PKCE"); `specs/P001-A.Q/spec.md:11`
  ("The guide's Q spikes a local OIDC issuer double", then D-195's re-aim).
- A ledger title kept from the guide (1): ledger :18, "P001-A.Q,Identity issuer feasibility" (D-195 keeps titles).
- A fix in the fold (X-106) (16): live references to the first build's issuer double, still in the tree, which no pocket was
  named to delete: `specs/P001-A.CRUCIAL/spec.md:122`, :131; `specs/P001-A.SUITE/CARD.md:2`, :8, :16;
  `specs/P001-A.SUITE/defects/suite.json:60`, :61; `specs/P001-A.SUITE/plan.md:17`; `specs/P001-A.SUITE/spec.md:6`, :12, :19, :26,
  :49, :50; `specs/P001-A.SUITE/tasks.md:14`, :51. They plan no issuer: the test is known red with owner P007-A02
  (`scripts/test/known-red.json`). X-106 has P007's A02 unit delete the double and every reference to it.
- Counts: 7 history, 2 quotes, 1 kept title, 16 fixes in the fold.

### X5. The storage owner (D-225)

The search (`ids.txt:156-162`) gives T001's six phases: none before P010 builds a store, so Q3's new row holds. What the storage
file needs, read in the guide: the config registry for the buckets' names, endpoints and per-bucket keys, "Secrets come only from
the environment and the secret store" (P002-A.K, P002.md:32); log redaction, since a presigned link is a "media link" no log line
carries (P002-A.J, :31); the body limits that keep "media never through the API" (P002-A.O, :36); an approval file for its S3
client (P002-A.P, :37). Its counter and alert are its own (D-225, register :1250; `grep -c -i alert` gives 0 for P002 to P005).
Nothing in P003 or P004 is a need: it writes no table (the upload tables are B04's, P013.md:39), and P004-A.S's metrics are the
outbox's (P004.md:36), a retire candidate (`plan/04-builders-P001-P004.md:156`). What first needs it: A06's contracts, P010-A.2D
(register :1253 [inferred]), and B04's uploads in P013 (P013.md:26; "supplier adapter: uploads", `plan/crucial-units.csv:16`).
Proposal: `P002-A.STORE`, "The storage file: two Spaces buckets, presigned reads and writes, the mint counter and its alert
(D-225)", built after P002-A.P and before P002-A.Q, which writes `.do/app.yaml` (plan 04 :80), so the buckets' keys enter the app
spec with the rest of the API's config [inferred]. P002 is in W0, first in D-231's order (W0 to W3, then W8), and has not started
(ledger :37-62). It owns D-225's eight controls (register :1243-1250, where the public copy runs included) and N's facts not
documented (X-26). Plan 04 gains its row (crucial code, L1, Opus 5.5 with both lens pairs, $25-55: P002-A.F's band, plan 04 :69,
the widest of P002's code rows [guessed]), since `plan/tools/builders-plan.py` copies every open P001 to P004 row from plan 04
(:259).

The four new rows' places (X6-3): `progress.py add` appends (`scripts/progress.py:471-474`), so they land after P001-A.RIV (ledger
:3735), and order in the file changes nothing: in a throwaway clone of tribe the four rows appended, or inserted at their places,
give a byte-identical `plan/05-builders-all.md` (`evidence/P001-A.X/review.md`). The build order is plan 04's table for
P002-A.STORE, and for the other three the section, the HANDOFF line and D-196 (register :737): P007-A.OTP after P007-A.P, whose
outbox it sends through (`docs/design/sign-in.md:410-411`), and P007-A.PIN, both before P007-A.Y; P100-A.SMS before P100-A.J.
Those three are crucial code at L1, $4-10 each (item 2); P002-A.STORE is $25-55.

### X6. The two reason lines

- Express (`specs/P001-A.F/spec.md:159-161`): "the lockfile moves with the next API pocket that updates dependencies". Proposal:
  P002-A.P (ledger :52), the first pocket whose guide text pins the API's versions: "Dependency approval files for each new
  dependency: version pinned, licence, exit path" (P002.md:37); with it, NestJS 11 and TypeScript 5.9's support (X-18, X-19).
  P002-A.C (P002.md:24) comes earlier but builds the shared packages.
- The payments double: P021-A.B (ledger :686, "C04: Build or adopt"), whose guide text builds it: "A test double stands in for
  any paid provider." (P021.md:78). P's default holds (X-32).

### For the head

1. X5, X-25: add `P002-A.STORE` after P002-A.P, before P002-A.Q, with its plan 04 row (crucial code, L1, $25-55): it needs P002-A.J,
   K, O and P and nothing in P003 or P004, and P010-A.2D and P013 need it (register :1243-1253; P002.md:31-32, :36-37; P004.md:36;
   plan 04 :80, :156; P013.md:26, :39; `plan/crucial-units.csv:16`). Recommended: yes.
2. X-76: add `P007-A.OTP` (after P007-A.P) and `P007-A.PIN`, titled "A02: ..." so the plan tool files them under the crucial unit
   A02, both before P007-A.Y, and `P100-A.SMS` before P100-A.J with its own P100 rule in `plan/tools/builders-plan.py`, as D-196
   carries them (register :737; `docs/design/sign-in.md:410-412`, :418; G's review :13; `plan/crucial-units.csv:9`). The tool
   files all three as crucial code, L1, $4-10, Opus 5.5 with both lens pairs. Recommended: yes; the ledger grows from 3,734 to 3,738.
3. X-37 to X-39: Q's re-run, engines change and steal line to P007-A.PIN (`reports/P001-A.md:178`). Recommended: yes, with item 2.
4. X-75: the SMS supplier's own key to P100-A.SMS (G's review :26; register :767). Recommended: yes, with item 2.
5. X-18, X-19 (X6): Express and NestJS 11 and TypeScript 5.9's support to P002-A.P (`specs/P001-A.F/spec.md:159-161`; P002.md:37).
   Recommended: P002-A.P; the other choice is P002-A.C (P002.md:24).
6. X-26: N's facts not documented to P002-A.STORE (`reports/P001-A.md:149`; `evidence/P001-A.N/review.md:17`). Recommended: yes.
7. X-96: PostgreSQL's own memory under D-221, read by P002-A.Q when it sizes the managed database (`reports/P001-A.md:144`;
   `evidence/P001-A.R/review.md:20`; register :1169). Recommended: yes.
8. X-50: the CI runner's limit under D-221, read by the first CI pocket (`evidence/P001-A.S/review.md:21`; `reports/P001-A.md:102`).
   Recommended: yes.
9. X-24: I's FIFO wait is a reason, deliberate only under D-214 (`evidence/P001-A.I/review.md:259`, :285). Recommended: yes.
10. X-56, X-58, X-59: one "Amended by D-170" line after register :61 (D-158) and one after :127 (D-162), naming 50bf158 and
    4be918d; :60, :100 and :126 stay (X-57, X-60, X-61) (`specs/P001-A.W/spec.md:126`, :195-196). Recommended: yes.
11. X-62 to X-64: one clause on `HANDOFF.md:7`: delete A's and I's `mutations.py` from an exact list (D-170, register :262), PROG's
    after its T079 (`specs/P001-A.W/spec.md:197-198`; register :303-312). Recommended: yes.
12. X-65 to X-71: the paused folders' tools, `branches.cjs` and the audit's sketches stay as records (`specs/P001-A.W/spec.md:130`,
    :198-200; register :306-307). Recommended: yes.
13. X-106: one clause on `HANDOFF.md:7`: P007's A02 unit deletes the issuer double, its test and every reference to them (X-106's
    list, `apps/api/test/auth.test.ts:19` included; conflicts :22; register :1148-1166). Recommended: yes.
14. X-74: row G's "P004-A.H-M" becomes "P004-A.J-L in P007-A.P" at `reports/P001-A.md:17` (:108; `specs/P001-A.G/spec.md`, R2).
    Recommended: yes.

**The head's rulings (13 Dec 2026):** items 1 to 14 take their recommendations; each proposal row above stands as its home. Item 2 brings the ledger to 3,738 pockets at the fold (`progress.py add`, four rows with item 1). Each is within D-230: no item adds work outside a decision that already promised it.

**T007 (13 Dec 2026, the review's X6-1 to X6-3):** item 1 moves the storage pocket from P004-A.STORE to P002-A.STORE, read from
what it needs and what first needs it (X5); item 2's titles carry "A02: " and P100-A.SMS gets a rule, so the plan tool classes all
four rows as crucial code at L1; the fold appends the rows and the build order is stated (X5). Each answer is in
`evidence/P001-A.X/review.md`; T008 checks them.

## X8 · Follow-up from the fold, separate from the original document review

An operator can check the generated plan without rewriting it. Compare exact
CSV and Markdown bytes. With an explicit workbook path, also compare ordered
sheets and cell values and formulas. Ignore timestamps, cached formula results
and cosmetic workbook formatting. Missing, invalid or different outputs fail
and name each affected format. Unknown or incomplete options fail before writes.
Keep the existing generation commands and historical pricing inputs unchanged.

## X9 · Workbook summary and dated budget

Derive Summary B11 from the generated pocket rows on every run. Count only
status `done` as complete. Label the 12 Dec 2026 budget snapshot superseded
by D-230, including the Markdown balance. Keep its amounts and formulas.
Before committing generated files, match every ID and status to the ledger
exactly once in order, run the read-only check and preserve every source input.
