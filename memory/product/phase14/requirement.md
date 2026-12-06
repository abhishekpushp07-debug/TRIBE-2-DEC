# Tribe 14 — Outbox and durable delivery II

- **Phase version:** phase-14
- **Overall goal:**
  - A limited, safe replay that first runs as a dry run you can inspect.
  - Bad (poison) events stop retrying and go to a restricted dead-letter queue with alarms, while healthy work continues.
  - One background capability can be paused safely without losing work or allowing late publishes.
- **Pocket cards:** `plan/tribe/pockets/tribe-014.md`:
  - CS-166 · Replay
  - CS-167 · Poison messages
  - CS-168 · Scoped pause
- **Builds on:** the Tribe 13 `platform_events` module (outbox, receipts, leases, staged output, ops command line), as released in T13-C1.
- **Decisions:**
  - Tribe 13 decisions D-44 to D-47.
  - D-45: this phase delivers the production gate. `platform.events_workers` may be approved for production only after this phase.
  - D-48: Tribe 14 choices.
- **Starts from:** T13-C1 (`73cf6b2`).
- **Codebase mapping (the card's candidate names):**

  | Card name | Codebase |
  |---|---|
  | `event_outbox` | `events_outbox` |
  | `consumer_receipts` | `events_receipts` |
  | `job_leases` | `events_leases` |
  | `retry_state` | new fields on the receipt, plus `events_dlq` |
  | `aggregate_id` | `entity_id` |
  | `job_id` | `(consumer, event_id)` |

- **"Privacy tombstone" in this phase:**
  - The product has no account deletion yet.
  - This phase adds a minimal, operator-set **event restriction watermark** per entity (`events_restrictions`).
  - Later features (account erasure) will write it (interpreted).

**Pockets, one commit each:**
- **P1** · CS-166 · Limited replay: a checkpointed dry run to an isolated view, then an apply step
- **P2** · CS-167 · Poison messages: dead-letter queue, bounded retries, age alarms, pending-age bound
- **P3** · CS-168 · Pause a single consumer at a version, with late publishes rejected

## Functional requirements

### P1 · Replay (CS-166)
- REQ-14 [event] When an operator runs `ops replay --consumer <name> --from <time> --to <time> --dry-run`, the system shall write a replay run to an isolated view, `events_replay_runs`. The run lists, for each outbox event in the window, its planned outcome (`would_apply`, `already_applied`, `restricted` or `schema_refused`) and causes no effects.
- REQ-15 [unwanted] If a replay window is wider than the bound, then the system shall refuse it with a clear reason code. The bound is 7 days or 10,000 events (interpreted).
- REQ-16 [event] When an operator runs `ops replay --apply <run_id>` on a dry run that has been inspected and has not expired, the system shall apply only the `would_apply` rows. It checkpoints progress so that a crash resumes from the last checkpoint.
- REQ-17 [unwanted] If an event's entity has a restriction watermark that covers the event, then the system shall never reissue that event's effect, in a dry run, an apply or a normal consume. The race: a historic event is replayed after a privacy restriction.
- REQ-18 [unwanted] If an event's schema version is not one the consumer accepts, then the system shall mark it `schema_refused` and not apply it.
- REQ-19 [always] The system shall run replay under its own budget. It is shed before it can use the protected sign-in and security budget or slow live delivery.
- REQ-20 [always] The system shall never send a second notice for an event that already has a final receipt.

### P2 · Poison messages (CS-167)
- REQ-21 [unwanted] If a consumer meets a known semantic failure (unknown type, missing entity or invalid shape), then the system shall stop retrying it at once and move it to `events_dlq`. The entry holds IDs, type, reason code and attempts only, with no user content.
- REQ-22 [unwanted] If a transient failure repeats past the retry cap, then the system shall move the event to `events_dlq`. Retries use capped exponential backoff with a cap of 5 attempts (interpreted).
- REQ-23 [state] While poison events exist for one entity, the system shall keep delivering every other entity's events at normal lag. The race: a malformed event repeating during a surge.
- REQ-24 [always] The system shall alarm when the oldest dead-letter entry is older than 1 hour, and also when the oldest pending event (on entities or in the outbox) is older than 15 minutes (interpreted). The alarms show in `ops status` and as one scrubbed warning log line.
- REQ-25 [event] When an operator runs `ops dlq list|show|requeue|discard` with `--operator` and `--reason`, the system shall act on the entries and audit each action. A requeued entry still obeys REQ-17 and REQ-20.
- REQ-26 [always] The system shall keep separate counts of offered, accepted, completed and rejected work per consumer in `ops status`.

### P3 · Scoped pause (CS-168)
- REQ-27 [event] When an operator pauses one consumer, the system shall stop new claims for that consumer only, scoped to its version (for example `security_notice@v1`). All other consumers and the relay keep running.
- REQ-28 [unwanted] If an attempt that started before the pause tries to publish after it, then the system shall reject the publish by fence or epoch, and keep the held work for later reconciliation. The race: a late publish during pause or rollback.
- REQ-29 [event] When the consumer resumes, the system shall reconcile the held work so that nothing is lost and nothing is duplicated. Restricted effects are never reissued.
- REQ-30 [always] The system shall support two pause policies, `hold` (stop at once) and `drain` (finish claimed work, take nothing new). Both are written in `docs/events/pause-policy.md`.
- REQ-31 [unwanted] If a release rollback happens, then the system shall not automatically reopen a restricted item or re-run a discarded dead-letter entry.

### Boundaries
- REQ-32 [always] The system shall change only:
  - `backend/modules/platform_events/`
  - migrations through `platform_schema` (new collections and indexes)
  - `backend/tests/`
  - `docs/`
  - flag registry entries, only if needed
- REQ-33 [always] The system shall ship with no UI, no new HTTP route, no change to identity responses and an unchanged `routes_digest`.

## Quality requirements
```
Q-1  Tag: Correctness.NoResurrection
     Scale: restricted events whose effect is reissued, across dry run, apply, requeue, resume and rollback
     Meter: 200 restricted events, all 5 paths
     Must: 0
     Plan: 0
Q-2  Tag: Correctness.NoDuplicate
     Scale: extra notice sends during replay, crash and resume
     Meter: 500-event replay with 5 kill -9 points after the effect and before the checkpoint
     Must: 0
     Plan: 0
Q-3  Tag: Isolation.PoisonBlast
     Scale: p95 lag of healthy events while 1 entity repeats poison events in a surge
     Meter: 2,000 healthy + 500 poison events, fake provider
     Must: 5 s
     Plan: 2 s
Q-4  Tag: Cost.PoisonRetries
     Scale: provider calls per poison event
     Meter: same run as Q-3
     Must: 0 for semantic failures, ≤5 for transient failures
     Plan: same as Must
Q-5  Tag: Isolation.ReplayBudget
     Scale: p95 ms change in sign-in and email request while a 10,000-event replay runs
     Meter: 200 calls before vs during
     Must: +20 ms
     Plan: +5 ms
Q-6  Tag: Correctness.LatePublish
     Scale: publishes accepted from attempts that started before a pause
     Meter: 100 forced pause races
     Must: 0
     Plan: 0
Q-7  Tag: Privacy.Scrub
     Scale: personal data in dlq, replay runs, restrictions, audit and logs
     Meter: schema test plus the T13-R1 '@' log test, extended
     Must: 0
     Plan: 0
Q-8  Tag: Speed.Lag
     Scale: p95 outbox lag after this phase
     Meter: 200 events
     Must: 5 s
     Plan: 2 s
```
