# T19 PERF-1 (D-84): Q-3 margin restored by engineering

Labels: **measured**, **inferred**, **guessed**. The 5 s Must and the tests are unchanged. Every run below: load ≤ 0.25
per CPU before it, preview workers paused through the audited pause (`E1-perf-diag`, all 8 kinds), restored in
`finally`. Diagnosis tooling was an out-of-repo pytest plugin (spawned worker only).

## 1. t15 A/B with the fixed fake (before the fix) — measured
| run | A (T19 safety loops off) p95 s | B (on, as shipped) p95 s |
|---|---|---|
| 1 | 4.624 | 4.596 |
| 2 | 4.458 | 4.766 |
| 3 | 4.557 | 4.507 |

Means 4.55 vs 4.62 s: not clearly slower; no safety-loop fix was made (measured / inferred).

## 2. Stage breakdown of the t14 DLQ Q-3 surge (before the fix, measured surges 1–3) — measured
From the outbox (`at`, `moved_at`) and receipts (`created_at`, `called_at`, `sent_at`, `updated_at`), 2,000 events per surge.

| stage | p50 s | p95 s | max s |
|---|---|---|---|
| producer append → relay copy into outbox | 1.01–1.13 | 1.62–1.93 | 1.76–2.07 |
| outbox → consumer claim | 2.03–2.21 | 2.98–3.12 | 3.45–3.71 |
| claim → provider call | 0.04 | 0.06 | 0.08 |
| provider call (fake) | 0.02–0.03 | 0.04 | 0.07–0.08 |
| sent → receipt final | 0.00 | 0.00 | 0.00 |
| **total (append → sent)** | 3.17–3.50 | **4.43–4.77** | 4.97–5.49 |

- p95 tail (top 5%) mean: relay wait 1.50–1.70 s, claim wait 3.03–3.24 s; the rest < 0.05 s. **The consumer claim
  wait dominates, then the relay wait.**
- Consumer passes: p50 20 rows / 0.05 s (the poison entity's cap), max 509–635 rows / 2.6–2.8 s; a row waited
  p95 1.7–2.4 s for the next pass to start. Relay passes 0.6–1.6 s for up to 500 entities.
- Why passes were slow: the worker process sat at **1.25–1.30 CPU cores for the whole surge** while mongod used
  0.6–0.97 (sampled every 0.5 s from `/proc`). About 19 Mongo commands per event at 3–4 ms each. The worker was
  bound by its own Python (one GIL), not by the database.
- **Prototype (plugin only):** the same worker with PyMongo's native async client in place of Motor gave t14 p95
  1.73 s and t15 1.70 s. Motor runs every operation on a thread pool and hands the result back to the loop; that
  hand-off was the cost.

## Constants on the path (unchanged by the fix) — measured from the code
- Worker loop: busy sleep 0.02 s, idle sleep `INTERVAL_S` 0.5 s; `FLAG_EVERY_S` 5 s (flag reads, cached between);
  `PAUSE_EVERY_S` 0.5 s (guard pause read); `LEASE_TTL_S` 10 s, heartbeat at most every TTL/3; `ERROR_PAUSE_S`
  2 s; `ALARM_EVERY_S` 30 s; `YIELD_EVERY_S` 0.25 s; `RECONCILE_EVERY_S` 30 s; `ERASURE_EVERY_S` 30 s.
- Batches: `PASS_LIMIT` 1000 per relay or consumer pass; consumer `SCAN_PER_PASS` 2000; fairness
  `PER_ENTITY_PER_PASS` 20 (security_notice), 50 (projection, triage).
- Concurrency: pool 40 = 4 spare, relay 12, consume 24 (D-50); module defaults `RELAY_CONCURRENCY` 6,
  `ENTITY_CONCURRENCY` 14 (overridden by the worker's shares).
- Consumer: `CLAIM_TTL_S` 30 s, `MAX_ATTEMPTS` 5, backoff 2–16 s (cap 60 s), provider deadline 8 s with 0 retries.

## 3. The fix (commit `a961509`) — measured
- `worker.run_forever` builds `pymongo.AsyncMongoClient(MONGO_URL, tz_aware=True, maxPoolSize=pool)` instead of
  Motor's client, and awaits its `close()`. Same pool size and shares; every module it runs is unchanged except
  `dlq.check`, whose one `aggregate` now awaits the cursor when the client returns it from a coroutine.
- Kept: idle loops still only read; D-50 shares; receipts, fences, fairness, pause, scoped pause, replay and DLQ
  code untouched. Tests: `tests/test_t19_perf1_worker_client.py` (client type and pool size pinned; the alarm read
  on both clients). The real-worker tests for leases, scoped pause, alarms and the ops CLI passed (25 passed).

## Before and after (as shipped, no plugin) — measured
| test | before (D-83 diagnostic, D-82 B, this pocket's B) | after: run 1 | run 2 | run 3 |
|---|---|---|---|---|
| t14 DLQ Q-3 pooled p95 | 5.75; 4.84–6.17; 4.69 s | 1.62 | 1.69 | 1.73 |
| t15 projection Q-3 p95 | 6.53; 4.86–5.87; 4.51–4.77 s | 2.21 | 1.81 | 1.77 |

After the fix (stage plugin, one t14 run): append → outbox p95 0.47–0.52 s; outbox → claim p95 1.42–1.65 s; total
p95 1.79–2.07 s; worker 0.96–1.02 cores, mongod 1.08–1.18 (measured).
