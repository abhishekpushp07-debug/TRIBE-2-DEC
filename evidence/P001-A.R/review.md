# P001-A.R · Review, typed and graded (Rule 72)

## T006: one Opus reviewer, both pairs of lenses (13 Dec 2026, on c83ca4d): 1 blocker, 4 majors, 4 minors

The reviewer re-ran the transcript in one shell (curl 8.5.0): byte-identical to `sources.txt` (lines 2 to 331). Every other
citation and count checked out (12 forced tables, 10 uuid keys, 23 pages, 139 facts, 9 not found, 8 matched, 6 not documented), as
did the head's standby grep; R1, R3, R5, R6 and R7 were met, R2 apart from line 2, R4 for Standard Edition only, R8 not (an unnamed
pocket). R-C4 holds two points, typed as two rows of one finding (nine findings in all). `sN` is line N of `evidence/P001-A.R/sources.txt` after T002's second run.

T002 ran again (made at c83ca4d): the same script with 13 added lines (9 facts, 8 found); 23 pages, 148 facts, 138 found, 10 not
found; two runs byte-identical; every old line unchanged but the first (the commit), and every `:n` of the spec re-mapped (difflib:
+2 after s115, +13 after s126, +22 after s170) and checked to hold its words.

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| R-C1: "superuser only for `_dodb`" was false: the same `\du` lists `postgres` as Superuser too | blocker | wrong fact | Both named, `_dodb` (s181) and `postgres` (s186), in R4 and row 2 | 9449805 (T002 again), T007 |
| R-C2: the `\du` output and the pg_read_all_stats grant are Standard Edition's, but were applied to Advanced too | major | missing condition | doadmin's attributes, the grant and rows 2 and 3 labelled Standard Edition (s188, s190); Advanced: not documented | 9449805 (T002 again), T007 |
| R-E1: the pricing page's data gives the terms ($13 node + 10 GiB minimum x $0.215 = $15.15; Advanced $130 + 50 GiB x $0.115 per node, standby included), so line 2 was $260 without storage, and it dropped the BLR1 caveat | major | wrong sum | Line 1: $15.15, the page's own figure, its terms cited (s122, s132, s139); line 2: about $271.50 [inferred: (130 + 50 x 0.115) x 2] (s136, s139, s92, s112), holding only if Bangalore offers Advanced, which is not documented | 9449805 (T002 again), T007 |
| R-C3: the CREATE ROLE is `scripts/pg-bootstrap.sh:120`, not :121 (`fi`) | major | wrong citation | `scripts/pg-bootstrap.sh:120` in R8 and the inheritors | T007 |
| R-E2: "the pocket that writes OA-08's steps" named no pocket | major | unnamed pocket | Inheritors named: P001-A.V takes the connection plan and TLS; P002-A.Q takes the role rows, rows 4, 5 and 9, the launch database's facts, the 4 GiB cap's bound and OA-08's steps (the head's ruling, `docs/CLAUDE-DETAIL.md:238-240`) | T007 |
| R-C4 (1): row 2's ":122" read as a `sources.txt` line | minor | wording | `scripts/pg-bootstrap.sh:122` | T007 |
| R-C4 (2): the `OWNER-ACTIONS.md:88` row is "not read", not a contradiction, and the fold does not change :88 | minor | wrong row | Out of R8's table (five rows now), into R8's text | T007 |
| R-E3: the clients pass only a connection string, so DigitalOcean's CA needs CA_CERT wired | minor | missing fact | R6: `apps/api/src/db.ts:6`, `db/migrate.mjs:50` [measured]; CA_CERT (s299) if node-postgres verifies the server [inferred], for P001-A.V | T007 |
| R-E4: a deploy overlaps the pools, 10 + 10 + 1 = 21 of 22; the 4 GiB cap (97 connections) bounds later sizing | minor | missing fact | The overlap in R3 and row 13, the cap's bound in R3 and the inheritors paragraph [inferred]; the cap's bound is P002-A.Q's, since no row of `plan/05-builders-all.csv` or the register gives the sizing to P084 | T007 |
| R-E5: "backups have no published price" overstated one pattern on one page; a Hinglish restatement R does not owe; R5 missed the PMM step | minor | overstated fact | Backups "not found on the two pricing pages read" (s96, s117); the restatement dropped from the proposals (D-195 :724); R5 quotes "CREATE EXTENSION IF NOT EXISTS pg_stat_statements", run by doadmin in each database on Standard (s190, s192) | 9449805 (T002 again), T007 |

The head's ruling: R is a doc pocket whose minors sit in the same reads and text as its majors, so all nine are fixed in this pass
rather than handed to a follow-up pocket; T002 ran again for the new facts (138 of 148 found).

## T008: the fix check, one new Opus reviewer on c83ca4d..11d4a6b (13 Dec 2026): no blocker or major, 1 minor

It found all nine answered in the spec's own text, every `sources.txt:N` the fix added or re-mapped holding its words, the
repository citations holding, sources.txt unchanged but line 1 and the 13 added lines, both cost sums right with each term's line,
the BLR1 caveat in both owner lines, both inheritors cited, "Forces a decision: none" still holding, and the report line at 156
characters. It re-ran the 13 added lines with their helpers: byte-identical.

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| R-FC1: R-E4's answer put the cap's bound in row 13, which holds only the overlap | minor | wording | The answer names where each point is | T008 |

No new blocker or major, so no third reader runs (D-213).
