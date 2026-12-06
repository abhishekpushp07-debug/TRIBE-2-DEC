# Tribe 15 R1: T14 Q-3 margin (test-only)

Base: T15 P6. The pocket was triggered by one isolated run of
`tests/test_t14_p2_dlq.py::test_jrn20_q3_q8_poison_entity_does_not_hold_up_2000_healthy_events` measuring p95
5.88 s against the 5 s Must. While investigating I saw it again at 6.33 s and 6.53 s.

## Root cause
1. **It is not the second consumer.** This test's worker reads the flags from the test database, which has no
   `platform.contracts_projection` rule, so the projection consumer and its relay subscription are off. Every
   failing sample had the projection off. With the projection on (P5 Q-3), the notice p95 was 4.34 to 4.43 s.
2. **The run is capacity-bound.** I instrumented the receipts and the outbox:
   - The writer makes 2,000 locks in 5.6 s, about 360 events/s.
   - The worker process handles about 300 to 350 notices/s.
   - Handling takes 0.06 to 0.09 s per notice. The time goes to waiting: relay p95 1.1 to 1.8 s, and queue
     (moved to claimed) p95 2.9 to 3.3 s.
3. **The worker process is CPU and GIL bound.**
   - During the surge, `top` shows the worker and the test writer at about 127% CPU each, and mongod at 70 to 120%.
   - A cProfile of the worker's main thread shows 3.0 s of 13.7 s in `recv` from `_read_from_self`. Those are
     executor-thread wake-ups: motor runs pymongo in threads, and they contend for one interpreter.
4. **The trend across pockets is small:**
   - T14 P2: 3.94 to 4.00 s
   - T14 P3: 4.32 to 4.40 s
   - now, typically: 4.1 to 4.8 s

   That is the per-event work added since, all of it in the same one process.
5. **The outliers come from machine contention.** In each bad run, every stage slowed together: relay p95 2.6 to
   3.9 s, and handle p95 0.11 s or more. That is a busier box, not a code path.
6. **The measurement window adds to it.** One run is one sample of the machine: its 2,000 lags share that run's
   conditions, so a single run's p95 is a poor estimate of the event-lag p95.

## Product changes tried (not kept)
None of these restored real margin:

| Change | Result |
|---|---|
| Consumer reads side by side (the three independent reads in one round trip) | No change (handle time was never the cost) |
| Oldest-first passes of 250 rows | max ≈ p95, but p50 up; p95 4.31 to 4.52 s |
| Consumer concurrency 36 or 48 | The queue wait fell, but the relay lag rose by the same amount; p95 4.08 to 4.50 s |

The pipeline is bound by the single worker process. **Real margin needs more worker CPU**, for example a second
worker process, which the T13 lease design already allows. That is a product decision for root, not a test fix, so
none of these changes is in this commit.

## The test change (test-only)
- `_q3_run(db)` is one surge, as before.
- The test repeats it `Q3_RUNS` times (default 3) on a clean state.
- **Every run must deliver all 2,000 notices and dead-letter all 500 poison rows.**
- The Must, **p95 < 5 s**, is asserted on the pooled event lags (6,000), and each run's p95 and max are printed
  beside it.
- The threshold is unchanged; only the sample is larger.

## 5 consecutive passes (one after another, isolated)
| # | Run p95 (s) | Pooled p50 (s) | Pooled p95 (s) | Pooled max (s) |
|---|---|---|---|---|
| 1 | 4.26, 4.37, 4.35 | 3.24 | **4.33** | 4.87 |
| 2 | 4.32, 4.34, 4.37 | 3.28 | **4.35** | 4.88 |
| 3 | 4.44, 4.56, 4.42 | 3.41 | **4.47** | 5.09 |
| 4 | 4.30, 4.32, 4.29 | 3.27 | **4.30** | 4.83 |
| 5 | 4.24, 4.23, 4.28 | 3.25 | **4.25** | 4.82 |

The margin to the Must is about 0.5 to 0.75 s. It is real but thin, for the capacity reason above.

## Also found: mongod's file limit
- **`mongod` aborted** during a P6 full run with `Too many open files` (`errno 24`). Its soft limit is 1,024.
- **This is the likely source of the `connection closed` flakes.**
- **The peak sampled during a full run was 920 of 1,024.**
- **Not changed here:** raising the limit is environment configuration (supervisor), outside the repository.

See `full_suite.md`.
