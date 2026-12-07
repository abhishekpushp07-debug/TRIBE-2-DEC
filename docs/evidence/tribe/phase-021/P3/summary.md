# T21 P3 · Revocation propagation (CS-141): evidence summary

Source of every number: `measure.json` in this folder (sha256:0de5ee72d511b86883852c3974ba723d1622bb840f357fd1495daae46a014494
at the time of writing). The suite keys were written by the green full suite run on 2026-12-07 (1043 passed, 7 skipped). `Q-4_live` was written by
`backend/e1_tests/t21_p3_live_lag.py` against the preview backend's own worker. No number was edited by hand.
Labels: **measured** = read from a run; **inferred** = reasoned from code or from measured numbers.

## REQ-196 (one ledger entry per cause, an IDs-only event, the derived stores)
- measured: 4 causes (audience narrowed, block, hide, erasure), 5 ledger rows and 5 `trust.revoked` events for the
  11 steps in `req196.steps`. Widening, value-only edits and repeats wrote none.
- measured: the registered store is `storage_read_grants`. `security_state` and the card/ETag cache are not
  registered, for the reasons in `req196.not_registered`. inferred (from code): cards and ETags are computed per request.
- measured: `trust.revoked` v1 has the fields `entity_id, event_id, rev, type, v` and data class `ids_only`. The registry
  equals `docs/contracts/events.json`, and `contract check` gives `[]`.

## Q-3 (canonical reads deny at once)
- measured: 200 races (50 each of cold, warm, stale grant, ETag) gave **0** reads served after the commit (Must 0).
  The consumer was paused in half of the races and running in the other half.

## Q-4 (lag and the alarm)
- measured, suite (test DB, real clock): 100 entries, p95 **0.53 s** ledger to applied (Must under 10 s).
- measured, live (preview worker, real clock): 50 entries, p50 0.489 s and p95 **0.721 s**. On a real 360 s stall the
  alarm fired **once** at ledger at + 302.0 s and cleared **once** at + 362.1 s, after the resume.
  Verdict: all true (`Q-4_live.verdict`).
- measured, suite JRN-134 (simulated clock): fired once at ledger at + 330 s and cleared once at + 420 s.

### The timestamp anomaly (D-103)
- measured: in the old evidence, `alarm.since` 17:32:49.338 minus `cleared_at` 17:27:19.415 is 329.9 s.
  Firing used the test's simulated clock (ledger at + 5.5 min). Clearing used the real clock, 77 ms after ledger at.
- Fixed in the test, not the product (inferred: production passes no `now`, so it uses one clock).
  Firing and clearing now share the simulated clock. The test asserts the offsets are exactly 330 s and 420 s.
  `jrn134.clock` labels both times as simulated. The real-clock proof is `Q-4_live`.

## Q-5 (gate cost)
- measured: 200 warm audience PATCHes, 100 of them narrowings carrying the ledger entry. The gate (entitlement, which
  includes trust.check) p95 is **4.298 ms** and the median 2.019 ms (Must under 20 ms).
  Whole in-process PATCH p95: 18.323 ms narrowing, 17.349 ms widening.

## Q-6 (replay safety)
- measured, consumer: 4 points x 20 kills plus 1 SIGKILL per point gave 84 entries, **0** duplicates and 84 applied once.
  A replay of all receipts changed no marks.
- measured, relay (new): 5 points (claimed, materialized, copied_one, copied, cleared) x 20 kills plus 1 SIGKILL
  per point gave 105 entries, 105 ledger rows, 105 events, **0** entries with 2 or more events and 105 applied once.

## D-105 ruling 1: the cleanup race
- measured, preview 07:03:37: the relay copied a `trust.revoked` event (logged `stale_clear 1`) after the cleanup
  helper had removed its ledger row, and the worker dead-lettered it as `missing_entity`.
- measured, test DB, the same order forced (the purge starts inside the relay's `claimed` step): before the fix the
  result was `stale_clear 1` and `dead_lettered 1`. After the fix (the drain also waits while an entry still has
  `pending_events`): moved 1, `stale_clear 0`, applied 1, the drain removed 1, DLQ **0**, nothing left
  (`d105_drain_race`).

## D-101 carries
- (a) measured: `delete_accounts` and `purge_test_accounts` removed each synthetic account's restriction,
  restriction head, abuse signal and revocation entry (1 each, then 0). The control rows of an ID that is not an account
  stayed at 1 each (`d101_cleanup_purge`).
- (b) measured: the real deletion flow (code, then request) left the account `pending`. Widening and avatar publish each
  gave `403 publication_not_allowed / identity_closing`, nothing changed, and no ledger entry was written
  (`d101_closing_real_flow`).
