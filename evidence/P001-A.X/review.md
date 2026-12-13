# P001-A.X · Review, typed and graded (Rule 72)

## T006: one Opus 5.5 reviewer, both pairs of lenses (13 Dec 2026, on 2eb3786..4195a4e, with the fold's proposals): no blocker, 2 majors, 10 minors

The reviewer read in full the samples COST, G (retired), N and Q, the reviews of L, M and T, and the heads of J, K, U and H. It
re-ran the transcript three times in a throwaway clone at 2eb3786, each output `cmp`-equal to `ids.txt` (22,120 bytes); recounted
the table (106 rows, the five homes, 27 proposals, every quote at most 20 words); and checked every cited home at its line. Its 17
"No finding" lines stand; none asks for a change.

The head's brief for T007 (13 Dec) takes all 12 findings and has the minors fixed in this pass too, not sent to a follow-up. The
fixes are in `specs/P001-A.X/spec.md` and `specs/P001-A.X/tasks.md` ("T007": the one commit after 4195a4e on x-v1, which adds this
file) and in the scratch proposals (v2, `<scratch>/X-T005-proposals.md`), which T009 pastes. `ids.txt` is unchanged.

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| X6-1: X5, item 1, the section and the HANDOFF line put the storage pocket in P004 for "a metric for the mint counter" (P004.md:36). But :36 holds the outbox's metrics, P004-A.S is a retire candidate (plan 04 :156), and D-225 has the pocket build its own counter (register :1250). Plan 04 has no A.STORE row, so after the fold's `progress.py add` the plan tool stops with `KeyError: 'P004-A.STORE'` (:259) | major | wrong basis; breaks the plan tool | X5 is restated from what the storage file needs: P002-A.J, K, O and P (P002.md:31-32, :36-37), and its own counter and alert (register :1250). It is also restated from what first needs it: P010-A.2D (register :1253) and P013's uploads (P013.md:26; `plan/crucial-units.csv:16`). Nothing in P003 or P004 is a need: no table (P013.md:39), and P004.md:36 with plan 04 :156. The pocket is now P002-A.STORE, after P002-A.P and before P002-A.Q (`.do/app.yaml`, plan 04 :80). It sits in W0, first in D-231's order, and P002 has not started. "The metrics P004-A.S" is gone from X5, item 1, the section and the HANDOFF line. The fold adds plan 04's row and the P002, all-rows and grand sums, as RIV's fold did (403b2d5). The row: crucial code, L1, Opus 5.5 with both lens pairs, $25-55 (P002-A.F's band, plan 04 :69 [guessed]). With it the tool exits 0 (the run below), and T009 runs `python3 plan/tools/builders-plan.py` | T007; proposals v2 |
| X6-2: the proposed titles of P007-A.OTP and P007-A.PIN drop the "A02: " prefix. So the plan tool (:249-252) files them under unit P007 as ordinary code, L2, built by Sonnet 5.5, and P100-A.SMS falls to P100-A.S's rule (:280), a mechanical edit at L3. Yet A02 is crucial (`plan/crucial-units.csv:9`) | major | wrong classing | The titles are now "A02: The code pipeline: ..." and "A02: The PIN: ...", the rest unchanged. The fold adds a P100 rule "SMS" (crucial code, L1, head, $4-10, kinds 2 and 9) to `plan/tools/builders-plan.py`. It also looks up a P100 slot by its whole name first (:280), so the workbook prices the row from its own Cost rules line. The tool then files P007-A.OTP and P007-A.PIN under A02 as crucial code, L1, F-RULE-C, $4-10. It files P100-A.SMS as crucial code, L1, L-SMS, $4-10. Each gets Opus 5.5 with both lens pairs (the run below). X5, item 2 and the section state the four rows' level and cap | T007; proposals v2 |
| X6-3: the ruled positions are prose only. `progress.py add` appends (:472), so the rows land at :3736 to :3739. By id, P007-A.OTP sorts before P007-A.P, whose outbox it sends through, and P100-A.SMS sorts after P100-A.J | minor | order not kept | The fold appends, and order in the file changes nothing. `progress.py` never sorts (:244-270), the plan tool sums by phase (:304-314), and `summaries.mjs` groups rows by id (:42-46). The four rows inserted at their places give a byte-identical `plan/05-builders-all.md` (the run below). X5, the section and the HANDOFF line state each place: P002-A.STORE after P002-A.P (also plan 04's table); P007-A.OTP after P007-A.P, and P007-A.PIN, both before P007-A.Y; P100-A.SMS before P100-A.J | T007; proposals v2 |
| X6-4: X-106's clause names only `apps/issuer/` and `scripts/test/p007-issuer.test.mjs`. But `package.json:18`, `scripts/suite.mjs:17` and its test, `known-red.json`'s second entry and `gate.config.json:7` name them too, so deleting only those two paths breaks `npm run build` | minor | incomplete clause | X-106, item 13 and the proposals' item 4 add "and every reference to them": `package.json:18`, `scripts/suite.mjs:16-17` and `scripts/test/suite.test.mjs:40`, the second entry of `scripts/test/known-red.json`, `scripts/test/test-names.json:267`, `gate.config.json:7`, `plan/repo-map.md:26`. Source: `git grep` at 2eb3786 outside legacy, evidence, specs, docs and memory; the last two go beyond the review's list | T007; proposals v2 |
| X6-5: X4 labels the 16 SUITE and CRUCIAL hits "History", but they are live references to a double still in the tree | minor | wrong label | They are now labelled "a fix in the fold (X-106)". X4 counts 7 history, 2 quotes, 1 kept title and 16 fixes, and the section says the same | T007; proposals v2 |
| X6-6: row L's "FFmpeg stays a fixture tool for P013 and P016" has no row | minor | missing row | Added X-107 (`reports/P001-A.md:21`). Its reason: nothing to build. FFmpeg 6.1.1 is already in the container (D-157, register :41; `evidence/P001-A.A/facts.txt:97`), and Mux converts (D-186, register :555). The review cited row L at :24, but it is :21 at 2eb3786 | T007 |
| X6-7: N's "R2's read rate per bucket" (`reports/P001-A.md:149`) has no home | minor | missing row | Added X-108. Its reason: only R2 needs it, and D-225 has the head weigh (b) or (c) only when the spend alert fires (register :1251) | T007 |
| X6-8: S's T005 reason line for P001-A.X (`specs/P001-A.S/tasks.md:13`) has no row, though Q's line got X-38 | minor | missing row | Added X-109. Its reason: no register entry, because R6's test is not met (`reports/P001-A.md:206`; D-221) | T007 |
| X6-9: X-88's reason names an owner (`benchmarks/metrics.md:28`, :32), so it is a home in disguise | minor | home in disguise | X-88's home is now the ledger: P013-B.1 (ledger :445, metric 8) and P016-B.1 (:535, metric 12). These are the first benchmark runs in the phases that metrics.md :28 and :32 name. Counts: 40 ledger, 37 reasons | T007 |
| X6-10: X-74's ledger home gives no `plan/progress.csv` line | minor | missing citation | X-74 now cites P004-A.J to P004-A.L, ledger :106-108, in P007-A.P, ledger :228, beside the corrected words | T007 |
| X6-11: the section's "Express and NestJS's support go to P002-A.P" differs from X-18, X-19 and item 5 | minor | wording | The section now reads "Express and the support of NestJS 11 and TypeScript 5.9 go to P002-A.P" | proposals v2 |
| X6-12: X-25 and X-28 quote across two lines but cite one | minor | wrong citation | X-28 cites O's review :59-60, as asked. X-25 cites N's review :50-51, not :49-50: at 2eb3786 the quote starts at the end of :50 ("so P001-A.X records the") and ends on :51. The counting script now joins a cited range: all 109 quotes are found, none over 20 words | T007 |

## The plan tool's run (T007; X6-1 to X6-3)

Run in a throwaway clone of tribe at e608390 (D-231), removed after the run. Each command ran from the clone's root:
- Before the rows: `python3 plan/tools/builders-plan.py` exits 0: "pockets 3734 open 3708; low $11,219 practical $19,530 max $30,612".
- Next came the fold's plan 04 row and sums and the P100 rule (the proposals' items 1b and 1c), then item 1a's four `python3
  scripts/progress.py add` commands exactly. Each exits 0, the rows land at ledger :3736 to :3739, and the total is 3,738 pockets.
- After the rows: `python3 plan/tools/builders-plan.py` exits 0: "pockets 3738 open 3712; low $11,256 practical $19,591 max
  $30,697; ... Opus share of build pockets 31.7%". Practical cost moves: W0 $1,884 to $1,924, W1 $2,104 to $2,118, Launch $148 to $155.
- The four rows in `plan/05-builders-all.csv` (unit, unit crucial, kind, level, tag, builder, reviewer, code, low, high):
  - P002-A.STORE: P002, yes, crucial code, L1, head, Opus 5.5 (xhigh), Opus 5.5 with both lens pairs, plan 04, 25, 55.
  - P007-A.OTP: A02, yes, crucial code, L1, head, Opus 5.5 (xhigh), Opus 5.5 with both lens pairs, F-RULE-C, 4, 10.
  - P007-A.PIN: A02, yes, crucial code, L1, head, Opus 5.5 (xhigh), Opus 5.5 with both lens pairs, F-RULE-C, 4, 10.
  - P100-A.SMS: P100, no, crucial code, L1, head, Opus 5.5 (xhigh), Opus 5.5 with both lens pairs, L-SMS, 4, 10.
  - Beside them: P007-A.P (A02, crucial code, L1, F-RULE-C, 4, 10) and P100-A.J (P100, crucial code, L1, L-J, 4, 10).
- Without the plan 04 row, the same run stops with `KeyError: 'P002-A.STORE'` at :259, as X6-1 found for P004-A.STORE.
- Order: the four rows were then moved by hand to their places (ledger :53 after P002-A.P, :230 and :231 after P007-A.P, :3717
  before P100-A.J). `python3 scripts/progress.py status` exits 0. The tool's `plan/05-builders-all.md` is byte-identical (`cmp`) to
  the appended run's, and its CSV has the same rows in another order (`sort` then `cmp`).
- With the rows added, `node scripts/summaries.mjs stale` and `node scripts/summaries.mjs check` both exit 0.
- `--xlsx`: the workbook's Cost rules sheet has an L-SMS line (4, 10), so its formulas price the row.
- The usage line lists `--check` (:8), but `main()` (:576-592) reads only `--xlsx` and always writes plan 05. So T009 runs the tool
  with no flag and commits what it writes, as RIV's fold did.

## T008: fix check by one new Opus 5.5 reviewer, alone (13 Dec 2026, on 11aaee9): 0 blockers, 0 majors, 3 minors

The reviewer re-ran T007's tool run in a throwaway clone of tribe at e608390 and got the same lines, rows and totals. It checked the
rule changes no other row, and found all 109 quotes at their lines or joined ranges at 11aaee9. Both majors' answers hold, and so do
the ten minors', apart from a gap in X6-4's list (X8-1). Its "No finding" lines stand, and no third reader is needed (D-213). The
head's brief for T009 (13 Dec) has the three minors fixed in the fold: in `specs/P001-A.X/spec.md`, in the scratch proposals (v3,
`<scratch>/X-T005-proposals.md`, which T009 pastes) and in the closing commit's message.

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| X8-1: X-106's "every reference to them" (spec :213, item 13, the proposals' item 4, X6-4's answer) leaves out `apps/api/test/auth.test.ts:19`. That line starts the double from a path built in parts (`join(__dirname, "..", "..", "..", "issuer", ...)`), so a literal `apps/issuer` grep misses it. `npm test` runs it (`package.json:21`, :26), so deleting only the listed paths breaks that run | minor | incomplete clause | `apps/api/test/auth.test.ts:19` (the test that starts the double) joins X-106's list after `package.json:18`: in X-106 (spec :213), in item 13 ("`apps/api/test/auth.test.ts:19` included") and in the proposals' item 4, so in the clause pasted on `HANDOFF.md:7`. The shim's references stay out, because P002-A.Y deletes the shim before P007 (D-229). The review's optional `apps/api/src/auth.ts` is left out: it names no path of the double, and A02's D-196 sign-in replaces it | T009; proposals v3 |
| X8-2: X6-2's answer says "X5, item 2 and the section state the four rows' level and cap", and X6-3's says "X5, the section and the HANDOFF line state each place". The section gave all four rows' level but no cap, and only P002-A.STORE's place; X5 gave only STORE's cap | minor | claim not met | The section now gives each of the four rows its place and cap, still in 5 lines. Its first body line reads "P007-A.OTP (after P007-A.P) and P007-A.PIN, both before P007-A.Y, and P100-A.SMS before P100-A.J". The second keeps P002-A.STORE "after P002-A.P and before P002-A.Q". The third reads "crucial code at L1 ($25-55 for P002-A.STORE, $4-10 for the other three)". X5's places paragraph gains "Those three are crucial code at L1, $4-10 each (item 2); P002-A.STORE is $25-55." So both answers hold as written | T009; proposals v3 |
| X8-3: T007's "W0 $1,884 to $1,924" is measured from the tool's rerun, not from the committed plan 05. P001-A.RIV, S and W were marked done after 403b2d5, so a rerun with no X rows already rewrites 3 CSV rows to done. It also moves the totals from $11,248 / $19,577 / $30,678 to $11,219 / $19,530 / $30,612, and W0 practical from $1,931 to $1,884. The fold's diff then shows W0 at $1,931 to $1,924 | minor | figure from the wrong base | The closing commit's message names all three figures for W0 practical and the totals [measured in the worktree after the merge of e608390]. Committed plan 05 (403b2d5): $1,931; $11,248 / $19,577 / $30,678. Rerun with no X rows: $1,884; $11,219 / $19,530 / $30,612. Rerun with X's four rows, as committed: $1,924; $11,256 / $19,591 / $30,697. It also says the 3 done rows in plan 05's diff are RIV's, S's and W's, not X's | T009 (the closing commit's message) |

## The fold's run (T009)

In the worktree, after the merge of tribe e608390, with the pastes of items 1b and 1c and item 1a's four `progress.py add` commands
(each exits 0; ledger :3736 to :3739; 3,738 pockets):
- `python3 plan/tools/builders-plan.py` with no flag exits 0: "pockets 3738 open 3712; low $11,256 practical $19,591 max $30,697;
  left $8,997; Opus share of build pockets 31.7%". It rewrites `plan/05-builders-all.csv` and `.md`, and the fold commits both. The
  workbook is written only with `--xlsx`, so `plan/05-builders-all.xlsx` is unchanged (as in RIV's fold, 403b2d5).
- The four rows in the CSV are as T007's run gave them: P002-A.STORE (P002, crucial code, L1, plan 04, 25, 55); P007-A.OTP and
  P007-A.PIN (A02, crucial code, L1, F-RULE-C, 4, 10); P100-A.SMS (P100, crucial code, L1, L-SMS, 4, 10); each built by Opus 5.5
  (xhigh) and reviewed by Opus 5.5 with both lens pairs.
- `--check` is still ignored by `main()`, so it is now a follow-up on `HANDOFF.md:7`.
