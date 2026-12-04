# Tribe 14 P2 · CS-167 results (poison messages)

Base: T14 P1 `e6b3474` (accepted under D-49). Freeze: `freeze.md`, written before the edits.

## What was built
- **Semantic failures go to `events_dlq` at once (REQ-21):**
  - The three reason codes are `unknown_type`, `bad_shape` (`entity_id`, `rev` or `at` is missing or has the wrong
    type) and `missing_entity` (no account document).
  - The check runs after the claim and before any provider call, so it makes 0 calls.
  - The receipt is parked as `dead`. This is not a final status, which is what allows a later requeue.
  - The entry is `{_id: "<consumer>:<event_id>", consumer, event_id, entity_id, type, reason, attempts, state, at,
    updated_at, audit}`. That is IDs, type, a reason code and attempts only.
  - An account that exists but has no main email is still `skipped no_main_email`, as in T13.
- **Transient failures (REQ-22):**
  - Capped exponential backoff of 2, 4, 8 and 16 s (cap 60 s). It is stored as retry state: the receipt's `next_at`
    and the outbox row's `due_at`.
  - After 5 real calls the event goes to the DLQ with `retries_exhausted`. `attempts` counts real calls only.
  - A kill switch, or an open Tribe 7 breaker, makes no call. It waits 30 s and does not count as an attempt.
  - The REQ-12 rule is unchanged: an ambiguous result becomes final `outcome_unknown` and is never resent or
    dead-lettered.
- **Per-entity isolation (REQ-23):**
  - A pass takes at most 20 rows from any one entity. It scans past the rest, up to 2,000 rows, so a poison entity
    that sorts first cannot fill the pass.
  - A row waiting on backoff is not due. It is outside the scan and `has_todo`, so it holds no lease slot, and it does
    not shed replay.
  - The relay and the consumer now run as two independent loops. When a pass did work, the loop goes again without
    the 0.5 s idle wait.
  - Entities are handled side by side: 16 in the relay and 64 in the consumer. Each entity's own rows stay in `rev`
    order (REQ-9).
  - There is one exception to running side by side. With crash/test hooks, and on preview, the consumer handles one
    entity at a time. This is because the D-46 preview send budget is a count-then-send check and must not race.
    Production has no budget and runs side by side.
- **Alarms (REQ-24, the D-45 production gate):**
  - `dlq.check()` reads two values:
    - the oldest open DLQ entry; the alarm is on when it is older than 1 h;
    - the oldest pending event, on entities or in the outbox; the alarm is on when it is older than 15 min.
  - Both values show in `ops status` under `alarms`.
  - The worker checks every 30 s, also while the flag is off, because production runs with the flag off.
  - Each alarm episode logs exactly one scrubbed warning, `events alarm <name>: oldest_s=N`, and one
    `cleared` line. It does not log once per loop. The checks only read.
- **`ops dlq list|show|requeue|discard` (REQ-25):**
  - Every action needs `--operator` and `--reason`. Blank values are refused, and so are values containing `@`.
  - Each action is audited. Requeue and discard write to the entry's audit; list and show write to the
    `events_control` document `dlq_reads`.
  - **Requeue** refuses with these codes:
    - `restricted`: the REQ-17 watermark covers the event;
    - `final_receipt`: REQ-20;
    - `discarded`;
    - `not_open`.
  - Otherwise requeue resets the receipt to `retry` with a fresh budget of 5 calls (`budget_base`) and gives the row
    back to the consumer.
  - **Discard** makes the receipt final `skipped discarded`. A requeue refuses it, and a replay plans it as
    `already_applied`, so it can never be re-run.
- **`ops status` counts per consumer (REQ-26):**
  - `offered`: receipts, plus open rows that have no receipt yet;
  - `accepted`: receipts;
  - `completed`: `applied` or `skipped`;
  - `rejected`: `failed`, plus dead-lettered entries.
- **D-49 fix:**
  - `e1_tests/test_tscheck_t13_jrn2_pause_resume.py` (the old JRN-2 test) and the similar
    `test_tscheck_t13_jrn1_method_added.py` now pause inside `try` and resume in `finally`.
  - These two modules ran side by side under `-n 2 --dist loadscope`, so one test's resume could lift the other's
    pause. This was reproduced. `t13.pause()` now holds an inter-process lock until `t13.resume()`.

## Measurements
| Q | Result | Target |
|---|---|---|
| Q-3: 2,000 healthy + 500 poison from one entity (sorted first), worker in its own process, fake provider | healthy p50 2.4–2.6 s, **p95 3.94–4.00 s**, max 4.1–4.3 s. All 500 poison events dead-lettered. With 0 poison, p95 was 4.30 s, the same as with 500 (measured before the move to 64 entities side by side), so the poison adds nothing. | Must 5 s ✅ · Plan 2 s ✗ (deviation 1) |
| Q-4: provider calls | semantic: **0** (all three reason codes). Transient: **5** real calls, backoff `[2, 4, 8, 16]`, then `retries_exhausted`. | 0 / ≤5 ✅ |
| Q-7: privacy | DLQ entries hold only the listed keys and no `@`. The `ops dlq list` output and the alarm log lines contain no `@`. An operator or reason with `@` is refused. | ✅ |
| Q-8: lag | P1 live lag p95 0.92 s (200 live events, with replay shed). Q-3's healthy lag is above. | ✅ |
| Q-1 / Q-2 | Q-1: restricted events resurrected in dry run, apply, normal consume and resume = **0** (P1 tests pass). Q-2: 500 events, 5 kills, **0 extra sends**. | 0 ✅ |
| Idle worker, alarm checks | The T13 JRN-8 idle check makes 0 writes. The JRN-21 test shows the alarm checks make 0 writes: the only write in the window was the test's own update. | 0 ✅ |

## Deviations
1. **Q-3 Plan, 2 s, is missed. Must, 5 s, is met.**
   - The lag is set by the surge itself: 2,000 real lock writes at about 280 per second on the shared mongod. It is
     not set by the poison, because the same run with no poison measures the same lag.
   - The worker runs in its own process in this measurement. That matches production, where the one
     lease-holding worker sits beside the API processes.
   - In-process, beside the surge producer, the first run's p95 was about 6–7 s.
2. **Throughput changes to the relay and the consumer.** These were needed for Q-3 and are within REQ-32/33:
   - the relay and the consumer run as two loops;
   - entities are handled side by side (16 and 64);
   - the worker's Mongo pool went from 2 to 96;
   - a loop that did work goes again at once.

   The crash-point and hook paths stay strictly sequential, as before, and an idle loop still writes nothing.
3. **Preview handles one entity at a time**, so the D-46 budget cannot be overrun by a race. Two T13 tests caught
   this.
4. **Test-only Tribe 7 breaker reset.** Repeated provider failures open the in-process Tribe 7 breaker, which turns
   later calls into no-call waits. The P2 tests reset it between passes. The product behaviour is unchanged: a
   no-call wait is not an attempt.

## Freeze (final tree)
- Backend full suite (`-n 2 --dist loadscope`): see `full_suite.md`.
- Mobile 40 / 40, `tsc` 0, eslint 0 errors.
- `harness --profile read-only` exits 0.
- `contract.gate()` returns `[]`.
- `routes_digest` is unchanged: `sha256:640c1631…787fed`.
- No route, UI or identity-response change.
- Preview pause state at the end of every run: `relay`, `security_notice` and `replay` are all `False`.
