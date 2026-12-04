# Events worker: connection budget (T14 P3, D-50 condition)

## The worker pool, bounded and configurable
- The events worker (`modules/platform_events/worker.py`) has its **own** Motor client. It never shares the request
  clients, so its load can't take request connections.
- Its size is `EVENTS_WORKER_POOL`:
  - The **default is 40**.
  - The value is **clamped to 4..48**.
  - A value that is not a number, or is outside that range, is logged as a scrubbed warning, then the default or the
    clamp is used.
- `worker.pool_plan()` splits it:
  - 4 connections are headroom for the flag, pause, lease and alarm reads.
  - Of the rest, a third relays entities side by side and two thirds consume them. At 40 that is 12 relaying and 24
    consuming.
  - With crash/test hooks, or on preview (the D-46 send budget), the consumer still handles one entity at a time.
- P2's fixed `maxPoolSize=96` is gone.
- Motor opens connections on demand (`minPoolSize` 0):
  - An idle worker holds about 1–2 connections and a server monitor.
  - A worker that holds no lease holds the same.
  - Only a busy pass uses the pool.

## Per process (one uvicorn worker per replica: `--workers 1`)
| Client | Where | Max connections |
|---|---|---|
| Main app | `server.py` | 100 (Motor default) |
| Identity requests | `identity/routes.py` | 100 (Motor default) |
| Flags | `platform_flags/store.py` | 100 (Motor default) |
| Integrations state | `integrations/state.py` | 100 (Motor default) |
| **Events worker** | `platform_events/worker.py` | **`EVENTS_WORKER_POOL`, default 40, at most 48** |
| Schema check at start-up | `platform_schema/startup.py` | 4, closed after start-up |
| Driver monitors | one or two per client | about 10 |

- The request pools (the first four rows) are unchanged by T14. They stay identical and separate.
- The worst case per process is `400 + 40 + 10 = 450` connections. It is `458` at the 48 ceiling.

## Times the expected replicas
| Replicas | Worst case (default 40) | At the 48 ceiling |
|---|---|---|
| 1 (preview) | 450 | 458 |
| 2 | 900 | 916 |
| 4 | 1,800 | 1,832 |

- **Leases make the worker's real share much smaller than this.**
  - There is one relay lease (`relay: 1`) and at most two consumer leases (`security_notice: 2`).
  - So at most three replicas' workers are busy at once, and the others hold about 2 connections each.
  - Worker connections busy across the fleet stay at or below `3 × 40 = 120`, however many replicas there are.
- **The request pools, not the worker, set the size.** Mongo's connection limit for production must cover
  `replicas × 410 + 120`.
- **Lowering the worker pool:** set `EVENTS_WORKER_POOL` lower, for example 16. Delivery slows; requests are
  unaffected.

## Proof (tests/test_t14_p3_scoped_pause.py)
- **Bounded:** `pool_plan()` defaults to `(40, 12, 24)`. It clamps 1 → 4 and 500 → 48, and handles a non-number.
- **Sign-in is unaffected:** 100 sign-ins (200 calls) were measured before, and again while a worker process drained
  a 6,000-row backlog at the default pool. The figures are in `docs/evidence/tribe/phase-014/P3/results.md`. The Must
  is +20 ms, as for Q-5.
- **Q-3 at the default:** 2,000 healthy events plus 500 poison events from one entity, with the worker at its
  default pool. The p95 is in the P3 results and meets the 5 s Must.

## T15 P5: the projection consumer (`security_state`)
- **A third loop, at lower priority.** It takes no connections of its own. It runs only while no security notice is
  waiting (`consumer.has_todo`, read at most every 0.25 s), and it yields between rows as soon as a notice is
  waiting. It therefore shares the consumer share of the pool in time, not side by side.
- **Its concurrency** is at most 4 entities side by side, and never more than the consumer share.
- **Idle:** it reads the flag, the pause and its todo, and makes no writes.
- **Q-3 with it on:** the figures are in `docs/evidence/tribe/phase-015/P5/results.md`. The notice p95 still meets
  the 5 s Must.
