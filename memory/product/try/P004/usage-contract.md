# The command spine: how every later feature uses it (P004 V)

> 22 Dec 2026: `specs/P004/usage.md` replaces sections 1 and 4. In section 2, `enqueue(c, {topic, opKey, actorId, subjectId})`
> takes no clock, payload or delay. Sections 3, 5, 6 and 7 stand.

**1. A command is one transaction, as the actor.** Every state-changing route calls
`runCommand(pool, ctx, "<area>.<verb>", idempotencyKey, body, effect, render)` (`apps/api/src/commands.ts`).
- PostgreSQL fixes the lifetime at 24 hours from the start of the command transaction. A replay keeps the original expiry. Once the key expires, one new request can reserve it again.
- `ctx` comes only from `resolveContext` after the session check (P003 F).
- The route refuses a missing `Idempotency-Key` (400 `IDEMPOTENCY_KEY_REQUIRED`).
- `effect(c)` does the local writes on `c` and returns `{status, ref}`. `ref` holds **ids only**: a CHECK refuses `token`, `secret`, `signed_url`, `url`, `link`, `password` and `otp`.
- `render(ref)` builds the response, deriving short-lived values (signed links) fresh every time.
- The outcomes are: replay (same key, same body); 409 `IDEMPOTENCY_CONFLICT` (same key, different body); 202 `{pending}`; 401 when the session epoch is no longer current.

**2. Follow-up work is an outbox intent in the same transaction.** Call `enqueue(c, clock, {topic, opKey, actorId, subjectId, payload, delayMs})` inside `effect`.
- `opKey` is deterministic for the business fact (e.g. `order:<id>:receipt`). A duplicate intent is one row.
- Never call SMS, mail, payment or storage from a route or inside any transaction. Wrap each adapter in `outbound(name, fn)`; it throws inside a transaction.

**3. A consumer is a `Handler`** (`apps/worker/src/outbox.ts`), registered by topic:
- `reread(c, job)`: is the subject still eligible? Return false to skip it as stale; withdrawn, cancelled or refunded subjects produce no effect.
- `remote(job)`: the provider call, outside transactions.
- `reconcile(job)`: on attempt 2 or later, ask the provider by op key before calling again.
- `apply(c, job, remote)`: the local effect, written with `on conflict (op_key) do nothing`.
- Failures back off exponentially with jitter (0.5×–1.5×) up to `OUTBOX_MAX_ATTEMPTS`, then `dead` with the reason.
- `replay(jobId, operator, reason)` re-queues a dead job and writes an audit row.
- `metrics()` gives queue depth, oldest age, retries, dead and leased.

**4. Provider events arrive through the inbox only.**
- Verify the signature over the **raw bytes** (`req.rawBody`), the timestamp tolerance and the merchant from protected config. Only then bind the channel and call `intake()`.
- `intake()` stores one accepted row per (channel, merchant, event id) and enqueues `inbox.apply` in the same commit.
- An identical repeat is a no-op. The same id with different bytes is stored as `review` and never applied.
- The route answers only after the commit. A storage failure is 503 with `Retry-After`.

**5. Stored idempotency times come from PostgreSQL. In-process time comes from the Clock port** (`packages/policy/src/clock.ts`).
- No `Date.now()` or `new Date()` in `apps/*/src` (a test enforces it).
- Store UTC `timestamptz`. Show IST only at the edge with `formatIST`, and parse user wall-clock time with `fromIST`.

**6. Backfills and epochs.**
- A data change to existing rows is a worker job (`runBackfill` pattern): small batches, `for update skip locked`, re-read in the `where`, one audit row per batch, under an explicit job-kind policy (D-144). Never in a migration.
- "Log out everywhere" is `select app.logout_everywhere($actor)`, the only way an epoch moves.

**7. New tables** follow P003. Ship a migration pair, ENABLE + FORCE row security, USING + WITH CHECK, `(select app.…())` sub-selects, and an index for every FK. Grant only what the role needs. `make verify` lints all of it.
