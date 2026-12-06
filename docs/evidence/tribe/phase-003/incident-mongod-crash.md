# Tribe 3 · Incident: shared mongod crashed during a probe run

Labels: **[observed]** · **[inferred]**. Times are UTC.

| Fact | Label |
|---|---|
| 2026-12-03T08:52:16.792Z: WiredTiger `directory-sync` failed with `Too many open files` (error 24). WiredTiger then panicked and mongod aborted (fassert 50853, signal 6) | [observed] (`/var/log/mongodb.out.log`) |
| Supervisor restarted mongod by itself. Startup reported "Detected unclean shutdown" and completed at 08:52:21.892Z (about 5 s). The app `GET /api/status` answered 200 afterwards | [observed] |
| mongod soft open-files limit is **1024** (hard 1048576) | [observed] (`/proc/<mongod>/limits`) |
| Cause: the first P1/P2 versions created a new collection, plus indexes, per repetition: about 60 collections in P1 and about 120 drop/create cycles in P2 per run. Two back-to-back synthetic-write runs exhausted the file handles, because WiredTiger closes dropped files lazily | [inferred] from the error and the timing |
| Run that hit it: `runs/run_20261203t085215z_2c0df9.json` (exit 1: `probe.database` unknown behaviour AutoReconnect; `db.writes_confined` test failure). It is kept as evidence | [observed] |
| Repair: fixed collections only (`uniq`, `current`, `seats` keyed by `rep`; outbox collections emptied, never dropped). Three consecutive synthetic-write runs afterwards: exit 0 each; mongod open fds 86 → 86 → 116; no restart | [observed] |
| No application data was involved: the only application collection, `status_checks`, was empty before and after. Probe databases are throwaway | [observed] |

**Design consequence (for the capability matrix, U-02):** the preview database has a small file-handle budget. Product designs must not create collections or indexes per user, campus or tenant. Use fixed collections with keys. Probes must never churn collections [inferred, now a rule for probe code].
