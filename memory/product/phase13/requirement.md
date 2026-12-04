# Tribe 13 — Outbox and durable delivery I

- **Phase version:** phase-13
- **Overall goal:**
  - No lost and no phantom events.
  - Consumers apply each effect exactly once.
  - A stale worker is always rejected by its fence.
- **First real use: security notices.** When a sign-in method is added or removed, or an account is locked or unlocked, the account's main email gets one short notice. The notice has no links and no codes: "A backup email was added to your Tribe account. If this wasn't you, contact support."
- **Pocket cards:** `plan/tribe/pockets/tribe-013.md` (CS-163, CS-164, CS-165).
- **Owns:** `backend/modules/platform_events/` and its background workers. This is a **shared contract**.
- **Design basis:** the Tribe 3 design proof in `modules/platform_probe/outbox.py`: a single-document atomic write with an embedded `pending_events`, plus a fenced relay into a uniquely keyed outbox.
  - This works on the standalone preview MongoDB, which has no multi-document transactions, and on the production replica set.
  - The probe stays as it is. `platform_events` is the product version.
- **Decisions:** D-01, D-39, D-42, D-44 (Tribe 13 choices).
- **Starts from:** T12-C1.

**Pockets, one commit each:**
- **P1** · CS-163 · Atomic state + event write, and the fenced relay
- **P2** · CS-164 · Idempotent consumer with receipts: the security-notice consumer
- **P3** · CS-165 · Leased and fenced background tasks, with bounded concurrency, heartbeats and attempt-scoped output

## Functional requirements

### P1 · Atomic write + relay
- REQ-1 [event] When an owning module changes state that others must hear about, the system shall make the same single-document update set the state and append a minimal immutable event to `pending_events`. The event is `{event_id (evt_ + ULID), type, entity_id, rev, at}`, holding IDs only and no bodies or personal data.
- REQ-2 [always] The system shall return to the caller based on the committed state only. Event delivery never blocks or fails the user's request.
- REQ-3 [event] When the relay runs, the system shall move pending events into `events_outbox`, which is unique on `event_id`, and then clear them from the entity, under a leased fence, so a stale relay is rejected at claim and at clear.
- REQ-4 [unwanted] If the relay or the consumers are down (the CS-163 race), then the system shall keep the events pending and deliver every one of them after recovery. None is lost and none is duplicated.
- REQ-5 [always] The system shall emit events first from the identity security actions: `identity.method_added`, `identity.method_removed`, `identity.account_locked` and `identity.account_unlocked`. These are added to the existing writes in `modules/identity/`, with no behaviour change for the user.

### P2 · Consumer
- REQ-6 [event] When a consumer handles an event, the system shall record a receipt `(consumer, event_id)` that is unique, together with its effect status (`applied`, `skipped` or `failed`, plus the attempt), under one duplicate contract.
- REQ-7 [unwanted] If a consumer crashes after applying its effect but before marking the event done (the CS-164 race), then the system shall make the replay produce no extra effect: at most one notice email per event. Attempts count real outcomes, not deliveries.
- REQ-8 [event] When the security-notice consumer handles an event, the system shall do the following:
  1. Read the account's current main email by `entity_id`.
  2. Send one plain notice through the existing email provider, in English, with Hindi as a second line.
  3. Record the result.

  Sends to a non-test address are refused on preview, as the sink does.
- REQ-9 [always] The system shall process events in order per entity, using `rev`. An older event arriving after a newer one is recorded as `skipped` when its effect is already superseded. Example: when "unlocked" is processed after "locked", only the latest state notice is sent, if the policy says so. Write that policy down.

### P3 · Leases
- REQ-10 [event] When a worker claims a task, the system shall grant a lease that has a fence token raised on every grant, a heartbeat and a bounded expiry. At most N concurrent leases apply per task kind.
- REQ-11 [unwanted] If a lease expires while an old worker is still running and a new worker finishes (the CS-165 race), then the system shall publish only the output of the live attempt. Output staged by the stale attempt is rejected by its fence and cleaned up promptly.
- REQ-12 [always] The system shall run the workers inside the backend process as leased background tasks, with exactly one active relay per environment. They are behind the signed flag `platform.events_workers` (on in preview, off in production until release approval). An operator command line shows status, pending counts and lag, and allows pause and resume.

### Boundaries
- REQ-13 [always] The system shall change only:
  - `backend/modules/platform_events/` (new)
  - the event appends in the identity security writes
  - `platform_flags/registry.py` (the new key)
  - one startup hook in `server.py`
  - migrations through `platform_schema` (new collections and indexes)
  - `backend/tests/`
  - `docs/`
  - There is no UI and no new HTTP route.

## Quality requirements
```
Q-1  Tag: Correctness.NoLoss
     Scale: events lost or duplicated in the outbox after relay crashes (kill -9 between copy and clear) and outages
     Meter: 1,000 events, 5 crash points
     Must: 0
     Plan: 0
Q-2  Tag: Correctness.ExactlyOnceEffect
     Scale: extra notice sends after consumer crashes between effect and receipt
     Meter: 200 events with crash injection
     Must: 0
     Plan: 0
Q-3  Tag: Correctness.Fence
     Scale: outputs published by stale attempts
     Meter: 100 forced lease expiries
     Must: 0
     Plan: 0
Q-4  Tag: Speed.Lag
     Scale: p95 seconds from the commit to the notice being sent (with a fake provider)
     Meter: 200 events
     Must: 30 s
     Plan: 5 s
Q-5  Tag: Speed.ProducerOverhead
     Scale: p95 ms added to the method-add and lock writes
     Meter: 200 calls before vs after
     Must: 10 ms
     Plan: 3 ms
Q-6  Tag: Privacy.EventBodies
     Scale: personal data fields in events, the outbox, receipts and logs
     Meter: schema test plus a hygiene scan
     Must: 0
     Plan: 0
```
