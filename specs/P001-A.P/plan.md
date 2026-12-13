# P001-A.P · Plan

No tables, endpoints or screens: one evidence file of quotes, the purchase table and the double's design in the spec, and the texts
the fold pastes.

| file | change |
|---|---|
| `specs/P001-A.P/spec.md`, `plan.md`, `tasks.md` | new (version 1); T003 fills the answer column, the double's design and the visit items |
| `evidence/P001-A.P/sources.txt` | new: T002's reads, in the format of `evidence/P001-A.N/sources.txt` |
| `evidence/P001-A.P/review.md` | new: the review's typed findings and their answers (Rule 72) |
| proposals in the scratch folder (not committed) | the R6 entry for `plan/02-decision-register.md`; the OA-05 text (R5); the P001-A.X finding (the double's builder); P's section, report line and row P for `reports/P001-A.md`; the Hinglish restatement and the `HANDOFF.md` line (R7) |

## The reads (T002; kind "documented read with quote")

`evidence/P001-A.P/sources.txt` is one transcript that one bash shell runs line by line, as N's is: `page <link>` fetches a page as
plain text and `q '<fact>' '<pattern>'` prints the exact words of one fact, or `not found: <fact>`. Each fact has its own grep and
its own not-found line. Each page's "Last updated" line is one more fact. No login page, no account, no key, no API call. Running
the whole file twice must give byte-identical output. The kind stays with Opus (D-224).

- Google Play, from its own pages only (support.google.com/googleplay/android-developer, play.google.com/about,
  developer.android.com/google/play/billing): the Payments policy and its help article on what needs Play Billing and what is
  exempt; alternative and user choice billing for India (who may enrol, the fee, what the app may show); the service fees; license
  testing; purchase verification and acknowledgement; real-time developer notifications; the merchant (payments) profile.
- Razorpay, from razorpay.com/docs only: test mode and its keys; test cards and UPI; Orders; payment signature verification;
  webhooks, their signature and the paid, failed and refunded events; Refunds; Subscriptions and UPI AutoPay; account activation
  (KYC) for live mode.
- The questions are R2's and R3's; what the quotes mean stays with the head (T003).

## Crucial test (D-208, `plan/crucial-test.md`)

The route of each purchase and the double's design are money and supplier-adapter logic (kinds 1 and 9) that the later money code
must follow, so T003 and T004 are `[head]`, and the proposals, the review and the fold are `[overview]`. The reads change no
listed path and choose nothing, so T002 is `[head-band]` (D-224). P adds no path to the crucial list. `sources.txt` has one
builder, T002; a fix to it is T002 run again.

## Review (Rule 70 as D-213 amends it, at L3 under D-226)

One Opus reviewer with both pairs of lenses: correctness (each quote holds the words, each route follows from its quote, the table
is complete, the design covers every event of the spec) and evasion in normal work (a claim with no source, a route the facts do
not force, a "not documented" read as "allowed", an owner cost left out, an agent asked to do an owner act). Typed and graded
findings go into `evidence/P001-A.P/review.md`; the head rules. One fix pass for blockers and majors; a fix check by a new
reviewer only after a fix pass. At most 2 versions. Minors go to a follow-up pocket.

## Cost estimate per task group (D-213; list prices, Opus 5.5 at $4 in and $20 out per million tokens, D-226)

| Group | Tasks | Estimate |
|---|---|---|
| Aim | T001 | about $6 (this version) |
| Reads | T002 | $4.50 |
| Table, design and simplify | T003, T004 | $3.50 |
| Proposals | T005 | $1 |
| Review, fix, check | T006 to T008 (T007 and T008 $0 with no blocker or major) | $3 review, $2.50 fixes |
| Fold | T009, T010 | $1.50 |
| **Total** | **T001 to T010** | **about $22; $19.50 with no blocker or major** |

Cap: $25 for the whole pocket (`plan/05-builders-all.csv` row P001-A.P: low $12, high $25). At the cap the agent stops and commits
what it has, and the head narrows the pocket or records the overrun (D-226, which replaces D-213's stop at twice the estimate).

Skills (rule 17, D-198): spec-kit (spec, plan and tasks first), lean-context (reads as command blocks, quotes kept short),
deep-research (the reads and their sources).

## Risks

- Play's policy changes after the read date; the quote's command, re-run, shows it, and the newer read wins.
- A page needs a login or shows a different text by country; the read records "not documented" with the page searched, never a
  guess, and India's text is the one quoted.
- The blueprint gains a purchase kind before the PDFs settle it (17:6); the table gains a row and T002 runs again.
