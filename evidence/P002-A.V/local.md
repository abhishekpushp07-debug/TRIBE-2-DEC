# P002-A.V · Local speed baseline

The API and fixture source came from fde3c73. The command is recorded
under A.V in [the unit plan](../../specs/P002/plan.md). It used
apps/api/test/harness.ts and scripts/p002/cluster.ts with Node 24.22.3
and PostgreSQL 18.7. The API ran in one child process. Requests used
loopback, default fetch connection reuse and no credentials or test probes.

| GET path | Response | Measured | Median | p95 | p99 | Maximum |
|---|---|---:|---:|---:|---:|---:|
| /api/health | 200, PostgreSQL ready | 100 | 1.768 ms | 4.846 ms | 8.294 ms | 11.280 ms |
| /api/v1/me | 401, signed out | 100 | 1.258 ms | 3.019 ms | 4.978 ms | 5.701 ms |

Each of ten warm-up pairs and 100 measured pairs started with readiness.
One request ran at a time. The timer starts before the request and ends
after reading and parsing the JSON. All responses matched their expected
status and data. The 401 problems also matched their correlation headers.
[Raw observations](timings.json) are rounded to the nearest microsecond
in request order. For each path, sort ascending and take the value at
one-based rank 50, 95 or 99. Startup and fixture setup are excluded.

This baseline measures a local database read and a signed-out refusal.
It cannot establish latency for an authenticated profile, network transit,
production throughput or the D-194 concurrency target. No provider was used.
