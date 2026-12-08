# P004 Requirement: Command spine (idempotency, outbox, worker, provider inbox, clock)

- **Phase version:** try-P004
- **Overall goal:** every later feature writes commands through one spine:
  - scoped idempotency with body hashes;
  - a transactional outbox;
  - a SKIP LOCKED worker that re-reads before acting and runs at least once with one effect;
  - an authenticated provider inbox;
  - a controllable clock;
  - audited backfill jobs (D-144);
  - one trusted epoch-bump function (D-144);
  - the improved rate limiter (D-143).
- **Sources:**
  - ED03 Engineering p028–029 (idempotency, outbox, worker);
  - ED03 p036–038 (the engine and money rules);
  - V3 Engineering p007 (commands and replays);
  - V3 Steps 25–26 (p965–966).
- **Context:** pockets `../phases/P004.md`; rules `../README.md`; reports `../P002/report.md`, `../P003/report.md`.
- **Probe-only tables** are used in the tests. `idempotency_keys`, `outbox_events` and `provider_inbox` are real engine tables (owned engine-wide).

## Functional requirements
- REQ-1301 [always] The system shall store idempotency records keyed by (actor, operation, key) with the request hash, the response reference, a status and an expiry, under forced RLS.
- REQ-1302 [event] When the same actor repeats an operation with the same key and the same body, the system shall return the stored response, and the effect shall exist once.
- REQ-1303 [unwanted] If the same key is reused with a different body, then the system shall return 409 problem+json `IDEMPOTENCY_CONFLICT` with no effect.
- REQ-1304 [unwanted] If two identical requests with one key arrive concurrently, then the system shall create one effect, and the second caller shall receive the same result or a pending handle (barrier-proven overlap).
- REQ-1305 [unwanted] If account B presents account A's key for the same operation, then the system shall treat it as a separate key space (no replay of A's response).
- REQ-1306 [always] The system shall not store long-lived secrets (tokens, signed URLs) as replay responses. A replay re-derives short-lived values.
- REQ-1307 [event] When a command commits, the system shall have written its outbox events in the same transaction. A rolled-back command shall leave no outbox row.
- REQ-1308 [always] The system shall let two or more workers claim jobs with `FOR UPDATE SKIP LOCKED` so that no job is processed by two workers at once.
- REQ-1309 [event] When a consumer runs, the system shall re-read the current rows before acting. A job whose subject was withdrawn shall finish as `skipped_stale` with no effect.
- REQ-1310 [event] When a job is delivered twice, the system shall produce one effect, using the deterministic operation key.
- REQ-1311 [unwanted] If a job keeps failing, then the system shall retry with exponential backoff plus jitter, and after the limit move it to `dead` with a reason. An audited replay command can re-queue it.
- REQ-1312 [event] When a provider event arrives, the system shall verify its signature over the preserved raw body before parsing, and record it once per (channel, merchant, event id).
- REQ-1313 [unwanted] If a provider event repeats with a different digest, then the system shall route it to review and not apply it.
- REQ-1314 [always] The system shall make remote calls outside database transactions. After a crash between a remote call and the commit, the job shall reconcile before retrying.
- REQ-1315 [always] The system shall read time only through the Clock port, store UTC, and convert to IST only at display (18:00 IST equals 12:30 UTC).
- REQ-1316 [event] When the worker shuts down, the system shall finish or release every claimed lease.
- REQ-1317 [event] When a backfill job runs, the system shall process small batches under `app_worker` with an explicit policy, re-read each row, and write an audit row per batch (D-144).
- REQ-1318 [event] When "log out everywhere" is requested for the bound actor, the system shall advance the session epoch through one SECURITY DEFINER function with a fixed search_path, and write an audit row. Older epochs are denied immediately (D-144).
- REQ-1319 [unwanted] If the epoch function is called for an actor other than the bound one, then the system shall refuse it.
- REQ-1320 [always] The system shall rate-limit with a token bucket or sliding window per actor (300/min) and per IP (ceiling 1200/min) without a 2× burst at window edges (D-143).
- REQ-1321 [always] The system shall expose outbox age, queue depth, retries and dead-letter count for tests and operators.
- REQ-1322 [always] The system shall keep P002 and P003 behaviour unchanged: health, contract `[]`, the isolation suite, legacy counts, and the legacy diff only in `backend/server.py`.

## Quality requirements
```
Q-1301  Tag: Commands.DuplicateEffects
        Scale: duplicate effects across retry, concurrent-duplicate and double-delivery suites
        Meter: count queries, 500 trials each
        Must: 0   Plan: 0
Q-1302  Tag: Outbox.Throughput
        Scale: jobs/second completed by 2 workers on 10,000 probe jobs (4-CPU pod)
        Meter: measured run
        Must: >= 200/s   Plan: >= 800/s (estimate)
Q-1303  Tag: Outbox.Latency
        Scale: p95 seconds from commit to consumer start, idle queue
        Meter: 200 samples
        Must: <= 2 s   Plan: <= 0.5 s
Q-1304  Tag: Inbox.Forgery
        Scale: forged or digest-mismatched provider events applied
        Meter: 200 planted events
        Must: 0   Plan: 0
Q-1305  Tag: RateLimit.Burst
        Scale: max requests accepted from one actor in any rolling 60 s window
        Meter: boundary-straddling script
        Must: <= 330   Plan: <= 300
```
