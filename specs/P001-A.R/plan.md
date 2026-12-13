# P001-A.R · Plan

No tables, endpoints or screens: one evidence file of quotes, the facts and mismatch table in the spec, and the fold's texts.

| file | change |
|---|---|
| `specs/P001-A.R/spec.md`, `plan.md`, `tasks.md` | new (version 1); T003 adds the facts of R1 to R7 and R8's mismatch table |
| `evidence/P001-A.R/sources.txt` | new: T002's reads, in the format of `evidence/P001-A.N/sources.txt` |
| `evidence/P001-A.R/review.md` | new: the review's typed findings and their answers (Rule 72) |
| proposals in the scratch folder (not committed) | the two cost lines for `OWNER-ACTIONS.md` (R2) with their Hinglish text; R's section, report line and row R for `reports/P001-A.md`; the `HANDOFF.md` line; a register entry only if a fact forces a decision (R8) |

## The reads (T002; kind "documented read with quote")

`evidence/P001-A.R/sources.txt` is one transcript that one bash shell runs line by line, as N's is (its first lines define the
helpers): `page <link>` fetches a page as plain text and `q '<fact>' '<pattern>'` prints the exact words of one fact, or
`not found: <fact>`. Each fact has its own grep and its own not-found line; each page's "Last verified" line is one more fact. No
login page, no control panel, no account, no key, no call to `api.digitalocean.com`. Running the whole file twice must give
byte-identical output. The kind stays with Opus (D-224).

Pages, as best known at T001 (no web read here; T002 confirms each link, a moved page under its new link), under
`https://docs.digitalocean.com/products/` unless a full link is given; `pg/` is `databases/postgresql/`:
- R1: `pg/details/limits/`, `pg/how-to/create/`, `databases/version-support-policy/`, `pg/how-to/upgrade-version/` (the four
  D-201 read on 9 Dec, :899), `platform/regional-availability/` (BLR1; the plan's `platform/availability-matrix/` gives 404). R2: `pg/details/pricing/`, `pg/how-to/add-standby-nodes/`,
  `pg/how-to/resize/`, `https://www.digitalocean.com/pricing/managed-databases`. R3: `pg/how-to/manage-connection-pools/`.
- R4: `pg/how-to/manage-users-and-databases/`, `app-platform/how-to/manage-databases/`, `app-platform/reference/app-spec/`, `pg/how-to/modify-user-privileges/`. R5:
  `pg/details/supported-extensions/`, `pg/how-to/reconfigure/` (advanced configuration). R6: `pg/how-to/connect/`, `pg/how-to/secure/` (trusted
  sources), `app-platform/how-to/use-environment-variables/`, `app-platform/how-to/enable-vpc/`. R7: `pg/how-to/restore-from-backups/`,
  `pg/how-to/fork-clusters/` (`pg/how-to/fork/` gives 404), `pg/how-to/schedule-updates/` (the maintenance window). What the quotes mean, and every mismatch, stays with the head (T003).

## Crucial test (D-208, `plan/crucial-test.md`)

R's facts decide how roles and row security are made on the host (kind 2), how data is backed up and restored (kind 3) and a
monthly cost (kind 1), so T003 and T004 are `[head]`, and the proposals, the review and the fold are `[overview]`. The reads change
no listed path and choose nothing, so T002 is `[head-band]` (D-224; `plan/05-builders-all.csv` row P001-A.R). R adds no path to
the crucial list. `sources.txt` has one builder, T002; a fix to it is T002 run again.

## Review (Rule 70 as D-213 amends it, at L3 under D-226)

One Opus reviewer with both pairs of lenses: correctness (each quote holds the words, each fact is BLR1's and 18's, every
assumption row is answered, every mismatch has both citations) and evasion in normal work (a claim with no source, a "not
documented" read as "allowed", a price not from DigitalOcean's page, a sum without its terms, a register entry no fact forces, an
owner act or cost left out). Typed and graded findings go into `evidence/P001-A.R/review.md`; the head rules. One fix pass for
blockers and majors; a fix check by a new reviewer only after a fix pass. At most 2 versions. Minors go to a follow-up pocket.

## Cost estimate per task group (D-213; list prices, Opus at $4 in and $20 out per million tokens, D-226)

| Group | Tasks | Estimate |
|---|---|---|
| Aim | T001 | about $5 (this version) |
| Reads | T002 | $4.50 |
| Facts, mismatches and simplify | T003, T004 | $3 |
| Proposals | T005 | $1 |
| Review, fix, check | T006 to T008 (T007 and T008 $0 with no blocker or major) | $3 review, $2.50 fixes |
| Fold | T009, T010 | $1.50 |
| **Total** | **T001 to T010** | **about $20.50; $18 with no blocker or major** |

Cap: $22 for the whole pocket (`plan/05-builders-all.csv` row P001-A.R: low $10, high $22). At the cap the agent stops and commits
what it has, and the head narrows the pocket or records the overrun (D-226).

Skills (rule 17, D-198): spec-kit (spec, plan, tasks first), lean-context (reads as command blocks), deep-research (the reads).

## Risks

- A page changes after the read date; the quote's command, re-run, shows it, and the newer read wins.
- The pricing page shows no prices as plain text; the read quotes the docs' pricing page instead, never a guess.
- A fact differs by edition or region; R quotes BLR1's, for the edition the owner's line names, and says which.
- A documented privilege differs from what the cluster allows; the pocket that first connects to the owner's cluster measures it.
