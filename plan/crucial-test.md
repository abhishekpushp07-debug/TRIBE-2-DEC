# The crucial test: who builds each pocket (D-208; Rules 29 to 33)

The head applies this test to every pocket when it writes a unit's `tasks.md`. One task line is one pocket: its tests, its red log and its code. Every line carries exactly one tag:

| Tag | Meaning | Built by |
|---|---|---|
| `[head]` | a crucial pocket | Opus 5.5 |
| `[head-band]` | an ordinary pocket that Opus builds: one of the hardest, which the band needs (Rule 32), or one whose kind has not yet passed its trial (Rule 33) | Opus 5.5 |
| `[hands]` | an ordinary pocket whose kind has passed its trial, or one of that kind's three trial jobs under the full check | Sonnet 5.5 |
| `[overview]` | the head's overview work (cards, reviews, rulings, merges), on top of the band | Opus 5.5 |

A crucial pocket never goes to the hands, for any reason, budget included.

## A pocket is crucial when its change does any of these
1. **Money:** prices, quotes, payments, payouts, refunds, fees, statements, ledgers and spending limits.
2. **Identity and access:** sign-up, sign-in, PIN, one-time codes, sessions, tokens, keys, roles, permissions and row security.
3. **Data and its safety:** migrations, schema, retention, deletion, export, consent, privacy and audit history.
4. **Safety of people:** minors, blocking, moderation, reports and urgent escalation.
5. **Correctness under load:** idempotency, the outbox, queues, retries, races, offline sync, the clock, caches that could serve wrong data, and the design for a million concurrent users (D-194).
6. **Live and media cores:** the live-room and class protocol; recording and consent; the upload, processing and playback pipeline.
7. **Contracts:** the public API and its errors; shared packages that other features import; the separable classes block (D-207).
8. **The proof system:** the gate and every file it reads or runs, red logs and their judge, the mutation runner, the suite reporter, the card checker, the budget code, the defect lists, and the design of the tests for any crucial behaviour.
9. **Security:** parsing untrusted input, cryptography, secret handling, and every supplier adapter, webhooks included.
10. **Release:** the release gates and signing.
11. **Configuration:** any setting that the gate, lint, scans, build or access rules read.
12. **First of its kind:** a new algorithm, a design with no reviewed pattern in the repository yet, or the first pocket that sets a pattern others will copy (for example, the first screen of the design language).

Any pocket that edits a file listed in `plan/crucial-paths.txt` is crucial.

## Ordinary pockets
- A screen, its copy or its translations, built from an approved design and an approved contract.
- Create, read, update and delete code that follows a pattern already reviewed.
- Tests of behaviour that a crucial contract and its head-written tests already fix.
- Fixtures, cards, briefs and documents that no check reads, and mechanical edits from exact text to files that are not listed.

## A pocket that holds both kinds is split into two pockets before planning ends
- The **core pocket** is `[head]`. It holds the contract, the types, the money, access or data logic, and their tests. Its files go into `plan/crucial-paths.txt` in the same commit as its task line. It gets the crucial review (Rule 70).
- The **shell pocket** holds the screens and the copy, and it is built against the core.
  - It is `[hands]` or `[head-band]` by the rules above, and it gets the ordinary review.
  - The core exports handlers that are already guarded. Any wiring that picks a guard, an identity or an amount belongs to the core.
- A file has one builder. A change to the core's contract goes back to the head.
- Work that cannot be split by files is crucial as a whole.

## Keeping the band (Rule 32)
- `scripts/budget.py share` counts `[head]` and `[head-band]` pockets against `[hands]` pockets for the whole build so far. It skips `[overview]`.
- Below 28%, Opus takes more of the hardest ordinary pockets (`[head-band]`).
- Above 32%, more ordinary pockets go to Sonnet once their kind has passed its trial.
- No crucial pocket ever moves to Sonnet to fit the band. If the crucial pockets alone pass 32%, quality wins (Rule 1), and the report says so.

## Checked by code (Rule 60)
The gate runs `scripts/crucial.mjs` (unit P001-A.CRUCIAL). It fails as R1 to R6 of that unit's spec say. In short, it fails when:
- the list is missing or holds a bad line;
- a commit signed by the hands changes a path in `plan/crucial-paths.txt`, including through a merge that keeps an old version;
- a task line written or changed since the list began, a ticked box included, does not carry exactly one tag, or names no path in backticks, or names a path outside backticks;
- a `[head]` line names an unlisted path outside `evidence/` and `specs/`, or a `[hands]` or `[head-band]` line names a listed one.

Each crucial pocket lists its files, red logs and evidence in `plan/crucial-paths.txt` in the commit that writes its task line.
