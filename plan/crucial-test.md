# The crucial test: who builds each task (D-208, Rule 32)

The head applies this test to every task line when it writes a unit's `tasks.md` (Rule 50). A crucial task is tagged `[head]` and is built by Opus 5.5; any other task is tagged `[hands]` and is built by Sonnet 5.5. A crucial task never goes to the hands, for any reason, budget included.

## A task is crucial when its change does any of these
1. **Money:** prices, quotes, payments, payouts, refunds, fees, statements, ledgers and spending limits.
2. **Identity and access:** sign-up, sign-in, PIN, one-time codes, sessions, tokens, keys, roles, permissions and row security.
3. **Data and its safety:** migrations, schema, retention, deletion, export, consent, privacy and audit history.
4. **Safety of people:** minors, blocking, moderation, reports and urgent escalation.
5. **Correctness under load:** idempotency, the outbox, queues, retries, races, offline sync, the clock, caches that could serve wrong data, and the design for a million concurrent users (D-194).
6. **Live and media cores:** the live-room and class protocol; recording and consent; the upload, processing and playback pipeline.
7. **Contracts:** the public API and its errors; shared packages that other features import; the separable classes block (D-207).
8. **The proof system:** the gate, red logs, the mutation runner, the suite reporter, the budget code, and the design of the tests for any crucial behaviour.
9. **Security:** parsing untrusted input, cryptography, secret handling, and webhooks from suppliers.
10. **First of its kind:** a new algorithm, a design with no reviewed pattern in the repository yet, or the first pocket that sets a pattern others will copy (for example, the first screen of the design language).

## Ordinary tasks, built by the hands
- A screen, its copy or its translations, built from an approved design and an approved contract.
- Create, read, update and delete code that follows a pattern already reviewed.
- Tests of behaviour that a crucial contract and its head-written tests already fix.
- Fixtures, documents, cards, briefs, configuration and mechanical edits from exact text.

## A pocket that holds both kinds is split before anyone builds
- The head splits the pocket along file lines. First comes a `[head]` task for the core: the contract, the types, the money, access or data logic, and their tests. Then come `[hands]` tasks for the shell, such as screens, wiring and copy, built against that core.
- A file has one builder within a pocket. A change to the core's contract goes back to the head.
- A task that cannot be split by files is crucial as a whole.

## Keeping the band (Rule 32)
- `scripts/budget.py share` prints the head's share of built tasks after every unit.
- If crucial work alone passes 32%, the next plans split crucial pockets more finely, so that each core is smaller. Crucial work is never moved to the hands.
- Below 28%, the head also builds the hardest ordinary tasks.
- The gate will refuse a commit signed by the hands that changes a crucial path. The crucial paths are listed in `plan/crucial-paths.txt`, which pocket P001-A.CRUCIAL adds (D-208).
