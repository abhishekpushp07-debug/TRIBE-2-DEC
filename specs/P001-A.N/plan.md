# P001-A.N · Plan

No tables, endpoints or screens: one evidence file of quotes, one table in the spec, and the texts the fold pastes.

| file | change |
|---|---|
| `specs/P001-A.N/spec.md`, `plan.md`, `tasks.md` | new (version 1); T003 adds the capability table (R1) |
| `evidence/P001-A.N/sources.txt` | new: the aim's six reads; T002 runs every read again, the six included, and adds the rest |
| `evidence/P001-A.N/review.md` | new: the review's typed findings and their answers (Rule 72) |
| proposals in the scratch folder (not committed) | the entry for `plan/02-decision-register.md` (R8), the `OWNER-ACTIONS.md` text if needed, N's section, report line and row N for `reports/P001-A.md`, the Hinglish restatement and the `HANDOFF.md` line (R9) |

## The reads (T002; kind "documented read with quote")

One command block per page, as in `sources.txt`: `curl -sSL <link>`, the tags stripped with `sed`, then `grep -o -E` for the exact
words that answer a requirement, plus the page's "Last verified" or "Last updated" line. No login page, no account, no key. A page
the build cannot reach is written "not reached" with the curl exit code, and its cell stays "not documented".

- Spaces (docs.digitalocean.com): the four pages of the aim again; presigned URLs (expiry range); the S3 operations list (ListParts,
  DeleteObjects and its keys per call, checksums, conditional writes, POST form upload); CORS; lifecycle rules; versioning; the CDN
  and private files; bandwidth billing.
- Cloudflare R2 (developers.cloudflare.com): the two pages of the aim again; S3 API compatibility (the same operations); limits
  (object and part sizes, request rate); data location (location hints, jurisdictions); lifecycles; CORS; WAF HMAC validation; the
  price of the Pro plan it needs (cloudflare.com plans page).
- About 18 pages in all. Head ruling N1: these reads are the first of the three Rule 33 trial jobs of the kind "documented read with quote", done by
  Sonnet 5.5 and checked by two independent Opus reviewers (T005's, and one who reads `sources.txt` alone and re-runs every block).
  The pages and the questions are fixed here, and choosing what the quotes mean stays with the head (T003).

## Crucial test (D-208, `plan/crucial-test.md`)

The choice of store sets how private images are read and deleted (kinds 2, 3 and 9) and is written into a listed file, so T003 and
T006 are `[head]`, and the entry, the review and the fold are `[overview]`. The reads change no listed path and choose nothing, so
T002 is `[hands]` as a Rule 33 trial job (ruling N1). N's paths stay off `plan/crucial-paths.txt`: a `[head]` line may name paths
under `specs/` and `evidence/`, and listing `evidence/P001-A.N/` would bar the reads from a later `[hands]` line. `sources.txt`
has one builder, T002; a fix to it is T002 run again.

## Review (Rule 70 as D-213 amends it)

One Opus reviewer with both pairs of lenses: correctness (each quote holds the words, each value is read right, the table is
complete) and evasion in normal work (a claim with no source, a number converted without saying so, a choice the facts do not
force, an owner cost left out). Typed and graded findings go into `evidence/P001-A.N/review.md`; the head rules. One fix pass for
blockers and majors; then one fix check by a new reviewer, only after a fix pass. A third reader only for a new blocker or major.
Minors go to a follow-up pocket.

## Cost estimate per task group (D-213; list prices; Opus unless marked)

| Group | Tasks | Estimate | Stop at 2× |
|---|---|---|---|
| Aim | T001 | about $7 (this version) | $14 |
| Reads | T002 (`[hands]`, Sonnet 5.5, Rule 33 trial job 1), plus the trial's second Opus reviewer (about $3) | about $1.50 Sonnet + $3 Opus | $9 |
| Table and proposals | T003, T004 | $7 | $14 |
| Review, fix, check | T005 to T007 (T006 and T007 $0 with no blocker or major) | $10 | $20 |
| Fold | T008 to T010 | $3 | $6 |
| **Remaining** | **T002 to T010** | **about $24.50 ($1.50 of it Sonnet)** | **$49** |

When a group reaches its stop, the head stops it, finds out why and re-plans before spending more. With no blocker or major the
remaining cost is about $19.50.

Skills (rule 17, D-198): spec-kit (spec, plan and tasks first), lean-context (reads as command blocks, quotes kept short),
deep-research (the reads and their sources).

## Risks

- A page changes after the read date; the quote's command, re-run, shows it, and the newer read wins.
- A documented limit differs from what the store does; the first pocket that stores an object measures it (out of scope here).
- R2's storage price changes on 1 January 2027 (sources.txt:41-42); R6 uses the price that holds when the store is created.
