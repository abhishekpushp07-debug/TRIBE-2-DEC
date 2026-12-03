# 0005 · D-01 confirmed for preview: single-document writes + embedded outbox + fenced relay
- Status: Accepted (confirms D-01 option A for preview; deployed topology still pending)
- Date: 2026-12-03 (UTC)
- Deciders: builder E1, on probe evidence; D-01 owner decision recorded in `plan/02-decision-register.md`
- Pocket / phase: Tribe 3 P1–P2

## Context
All figures are observed, from `docs/evidence/tribe/phase-003/capability-matrix.md` and its run file.
- **Topology:** preview MongoDB 7.0.48 is **standalone**. A multi-document transaction is refused with code 20 (IllegalOperation), so U-01 is Blocked.
- **Races:** unique compound index, partial-unique index ("one current per owner") and conditional `$inc` with an `$expr` capacity guard: 20 reps × 50 concurrent racers, **0 violations**.
  - Exactly 1 winner per race.
  - Exactly 10 of 10 seats taken.
  - An unguarded read-then-write control overshot to 50 of 10, which proves the races are real.
- **Outbox proof:** state change and its `pending_events` entry are written in one `update_one`. The relay claims the entity with `relay_fence <= mine`, inserts into an outbox keyed by `event_id`, then clears only while the fence is still `relay_fence == mine`.
  - **Relay killed by SIGKILL** between copy and clear, 20 reps: after restart each event is in the outbox exactly once (the redelivery hit the unique key). **0 violations.**
  - **Two relays**, 20 reps: the stale holder could not take the lease while it was live.
    - After its lease lapsed, it stopped at its own lease check.
    - Paused past that check, it was rejected by the entity fence on all 16 pending entities. That includes ones the new holder had not touched and one created after the takeover.
    - No outbox row carries its fence. **0 violations.**
    - **Control:** with the fence floor and write stamping switched off, the same paused relay moved 16 events. This is the gap found in review (testing iteration 2), and it shows the proof is not blind.
  - **Fencing rule:** a new lease holder raises `relay_fence` on every pending entity at grant time, and every write stamps the current lease fence (`$max`). A relay checks its own lease, with a 5 ms margin, before each claim.
    - **Residual window:** a write that read the old fence just before a grant. A stale relay can then move that one entity only if it was paused past its lease check.
    - **Exactly-once does not depend on fencing:** the unique `event_id` key guarantees it.
  - **Latency** over 200 writes with a 10 ms relay poll: p50 7 ms, **p95 12 ms**, max about 13–23 ms across runs. Must is 2000 ms and Plan is 250 ms.
- **BSON precision:** BSON datetimes keep milliseconds only. A lease set to "now" can compare equal to "now", not earlier. Lease expiry checks must leave at least 1 ms of margin, so the probe lapses leases 1 s into the past.

## Decision
- **D-01 option A stands.** Every write pocket writes its state and its event in **one document**. A fenced relay moves events to the outbox, and consumers deduplicate by `event_id`.
- Multi-document transactions are **not used** unless `/api/v1/probe/facts` on production reports `transactions: true`. Even then, they are adopted only through a new record that supersedes this one.
- Times are stored once, as UTC BSON datetimes, at millisecond precision (golden rule 8).

## Consequences
- Write pockets (Tribe 13 onward) reuse this pattern. Its invariant tests are the probe's tests.
- No per-tenant collections or indexes, because of the shared mongod's file-handle budget.
- **Re-open trigger:**
  - The deployed `/facts` shows a topology whose guarantees break this design.
  - Or an invariant test fails at Tribe 13.
  - Either one re-opens D-01 with option B (PostgreSQL).
