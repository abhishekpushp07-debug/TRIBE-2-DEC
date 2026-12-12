# P001-A.N · Plan

No tables, endpoints or screens: one evidence file of quotes, one table in the spec, and the texts the fold pastes.

| file | change |
|---|---|
| `specs/P001-A.N/spec.md`, `plan.md`, `tasks.md` | new (version 1); T003 adds the capability table (R1) |
| `evidence/P001-A.N/sources.txt` | new: the aim's six reads; T002 runs every read again, the six included, and adds the rest |
| `evidence/P001-A.N/review.md` | new: the review's typed findings and their answers (Rule 72) |
| proposals in the scratch folder (not committed) | the entry for `plan/02-decision-register.md` (R8), the `OWNER-ACTIONS.md` text if needed, N's section, report line and row N for `reports/P001-A.md`, the Hinglish restatement and the `HANDOFF.md` line (R9) |

## The reads (T002; kind "documented read with quote")

`evidence/P001-A.N/sources.txt` is one transcript that one bash shell runs line by line: `page <link>` fetches a page into `P` as
plain text (tags stripped, five HTML entities decoded, white space squeezed), and `q '<fact>' '<pattern>'` prints the exact words
of one fact, or `not found: <fact>`. Each fact has its own grep and its own not-found line; there is no shared catch-all. Each
page's "Last verified" or "Last updated" line is one more fact. No login page, no account, no key. Running the whole file twice
must give byte-identical output.

- Spaces (docs.digitalocean.com): limits; regional availability; pricing; S3 compatibility; the Spaces API reference (ListParts,
  DeleteObjects, PostObject, the PutObject and UploadPart headers); file permissions (presigned expiry); CORS; lifecycle rules;
  versioning; the CDN; set file listing permissions; manage the CDN cache (TTL and purge); spend alerts (billing).
- Cloudflare R2 (developers.cloudflare.com): pricing; presigned URLs; S3 API compatibility; limits; upload objects (part sizes);
  data location; object lifecycles; CORS; public buckets; WAF token authentication; data security (encryption); and the plans page
  on cloudflare.com (the Pro price).
- 25 pages (four added by the review's fix pass: listing permissions and the CDN cache for RN1, spend alerts for RN3, R2 data
  security for RN4). Head ruling N1 made the first run trial job 1 of the kind "documented read with quote" (Sonnet 5.5, 3b08c3f). Ruling
  N3: the job failed (the trial check's findings: 1 blocker, 3 majors, one of them from the aim's own block, 2 minors, 1 nit), so the
  kind stays with Opus (Rule 34) and the head re-did the reads, fixing all seven. The pages and the questions are fixed here, and
  what the quotes mean stays with the head (T003).

## Crucial test (D-208, `plan/crucial-test.md`)

The choice of store sets how private images are read and deleted (kinds 2, 3 and 9) and is written into a listed file, so T003 and
T006 are `[head]`, and the entry, the review and the fold are `[overview]`. The reads change no listed path and choose nothing, so
T002 is `[head-band]`: its Rule 33 trial job failed (ruling N3), and the kind stays with Opus until a new trial of three jobs passes. N's paths stay off `plan/crucial-paths.txt`: a `[head]` line may name paths
under `specs/` and `evidence/`, and listing `evidence/P001-A.N/` would bar the reads from a `[hands]` line once the kind passes. `sources.txt`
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
| Reads | T002: the failed Sonnet trial (about $1.50 Sonnet, $3 for its check), then the head's redo (ruling N3) | $4.50 Opus + $1.50 Sonnet | $9 |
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
- R2's Standard storage price: a subscription started on or after 1 January 2027 pays $0.0185 per GB-month from the start; one
  started before keeps $0.015 only until 15 March 2027, then pays $0.0185 (`sources.txt`:184-186). No account exists today, so R6
  uses $0.0185 [inferred].
