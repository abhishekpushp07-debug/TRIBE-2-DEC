# Tribe 14 P3 · CS-168 results (scoped pause)

Base: T14 P2 `f4acaa0` (D-50). Freeze: `freeze.md`. Policies: `docs/events/pause-policy.md`. Budget:
`docs/events/connection-budget.md`.

## What was built
- **Scoped pause (REQ-27):**
  - Command: `ops pause|resume --consumer security_notice@v1 [--policy hold|drain]`. It needs `--operator` and
    `--reason`, refuses `@`, and is audited.
  - Each claim records `version` and the scope's `epoch`. A claim reads the pause first.
  - The relay, replay dry runs and other scopes keep running. Pausing `@v2` leaves v1 running.
  - The T13 `--kind` pause is unchanged.
- **Hold (REQ-28):**
  - It raises the scope epoch and the fence of every lease that runs the consumer (its own slots and replay's).
  - It then marks the receipts in flight.
  - An attempt that has made no call gives its receipt back as due (`paused`).
  - An attempt that has already called has its publish rejected, and its output is kept as **held work**
    (`events_staged`, `kind: security_notice:held`). This record holds IDs, the expected state and the result codes.
  - A pass reads the pause after its lease grant, so a pass can't start under a grant that raced the pause.
- **Resume (REQ-29):** `consumer.reconcile` applies each held output once, by compare-and-set on the receipt exactly
  as the hold left it, and gives stranded claims back. It also runs at the start of any unpaused pass. It does only
  reads when there is nothing held.
- **Drain (REQ-30):** claimed work finishes and nothing new is claimed. `ops status` shows `draining` and then
  `drained`. Both policies are described in `docs/events/pause-policy.md`.
- **Rollback (REQ-31):** `restrictions.settle` writes final `skipped restricted` receipts at the time a restriction is
  set. It covers events open in the outbox and events still pending on the owner, and it closes waiting and
  dead-lettered receipts the same way. A discarded entry already has a final receipt. So an older build that knows
  nothing of watermarks reopens nothing.
- **Worker pool (D-50 condition):**
  - `EVENTS_WORKER_POOL`, default **40**, clamped to **4..48**. It is the worker's own client, separate from the four
    request clients.
  - Split: 4 headroom, then a third relaying and two thirds consuming, which is (40, 12, 24) at the default.
  - The relay drops its pre-claim lease read. It keeps the post-claim check, which is the one that matters.
  - The budget is in `docs/events/connection-budget.md`.

## Measurements
| Check | Result | Target |
|---|---|---|
| **Q-6**: 100 forced pause races, points `claimed` / `sending` / `sent` (34 / 33 / 33) | 0 late publishes accepted. Results: 67 `paused` (no call, given back), 33 `held` (called, publish rejected). After reconcile: 83 sent once each, 0 duplicated. The 17 rows restricted during the pause were not reissued, and 0 were lost. | 0 ✅ |
| Held work reconciled once | The 1st resume reconciled 1. The 2nd resume changed nothing. | ✅ |
| JRN-24 hold | 0 claims and 0 sends, both in a pass and row by row. Events reached the outbox, and a replay dry run planned normally. `@v2` did not stop v1. | ✅ |
| JRN-26 drain | `draining` (1 in flight). The claimed attempt finished (1 applied). The other 3 rows were not taken (`paused`), and the state then showed `drained`. | ✅ |
| JRN-27 rollback (T13-C1 relay and consumer from git) | The restricted rows (one open in the outbox, one still pending) and the discarded entry were not sent. Only the free event was sent. Both watermarks are kept. | ✅ |
| **JRN-28 / Q-7** privacy | Stores scanned: `events_dlq`, `events_replay_runs`, `events_restrictions`, `events_control` (audit), `events_staged` (held), `events_receipts` and `events_outbox`, plus the `ops` output and the logs. **No hits** for an address, a 6-digit code, an IP or a bearer value. No account address fragment appears. | ✅ |
| **Q-3** at the default pool (40) | Healthy p95 **4.32 / 4.40 / 4.32 s** over 3 runs (p50 about 3.2 s). All 500 poison events were dead-lettered. | Must 5 s ✅ |
| Sign-in while the worker drains at the default pool | p95 5.39 → 5.61 ms (+0.22 ms) over 200 calls. The worker applied 246 rows during the window. | +20 ms ✅ |
| **Q-1** | 215 restricted events over dry run, apply, normal consume and resume: 0 reissued. | 0 ✅ |
| **Q-2** | 500 events, 5 kills: 0 extra sends. | 0 ✅ |
| **Q-5** | Replay of 10,000 rows: sign-in p95 +0.08 ms. | +20 ms ✅ |
| **Q-8** | Live lag p95 0.97 s while replay is shed. | 5 s ✅ |
| Q-4 (re-check) | 0 calls for semantic failures, 5 for transient. | ✅ |

## Deviations
1. **Hold is enforced by fence first, then epoch.** A hold raises the fence of the consumer's lease slots and of
   replay's. This means a replay apply that is running for that consumer stops with `lease_lost`, or with
   `consumer_paused` at its next row, and can be resumed. Replay dry runs and inspection are not affected.
2. **The release path of `_give_back` is new.** An attempt whose lease a hold took before any call gives its receipt
   back as due. Before this, any lease lost after the commitment left the receipt to become `outcome_unknown`. That
   T13 rule still applies to every lease loss that is not caused by a hold.
3. **Rollback limit:** an older build does not know scoped pauses, so a rollback during a scoped pause behaves as
   resumed. The T13 whole-kind pause survives a rollback. This is written in `pause-policy.md`.
4. **Q-3 at the default pool is 4.3–4.4 s.** P2 measured 3.94–4.00 s at the open-ended 96-connection pool. It still
   meets the Must.
5. **Test-only:** the in-loop Q-6 runs the resume as `set_scope_paused(..., reconcile_now=False)` followed by an
   awaited `consumer.reconcile`, because `asyncio.run` can't be nested. The CLI resume runs both itself.

## Freeze (final tree)
See `full_suite.md`.
