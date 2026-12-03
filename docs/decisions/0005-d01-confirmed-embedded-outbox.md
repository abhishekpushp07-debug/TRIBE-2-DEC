# 0005 · D-01 confirmed for preview: single-document writes + embedded outbox + fenced relay
- Status: Accepted (confirms D-01 option A for preview; production topology Observed 2026-12-03, see Context)
- Date: 2026-12-03 (UTC)
- Deciders: builder E1, on probe evidence; D-01 owner decision recorded in `plan/02-decision-register.md`
- Pocket / phase: Tribe 3 P1–P2

## Context
All figures are observed, from `docs/evidence/tribe/phase-003/capability-matrix.md` and its run file.
- **Topology:** preview MongoDB 7.0.48 is **standalone**. A multi-document transaction is refused with code 20 (IllegalOperation), so U-01 is Blocked.
- **Production (Observed 2026-12-03, after the T8-C1 deploy):** root's external `GET /api/v1/probe/facts` on `https://billpe.ai` and `https://tribe-campus.emergent.host` returned `{"db_topology":"replica_set","transactions":true}`.
  - **Preview remains standalone**, so a design that relies on transactions cannot be proved in preview.
  - **D-01 option A stays the rule** for every environment. Adopting transactions in production needs a record that supersedes this one, with a preview proof path.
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
    - **Residual windows** (reported by testing iteration 3; at least one is reproduced). A stale relay can still copy, though never clear, in three cases:
      1. **Write before grant:** a write read the old fence just before a grant.
      2. **Claim, then pause:** a relay claims an entity, then pauses through a takeover. The outbox copy is not fenced, so the row keeps the stale fence. Only the clear is rejected. This one is reproduced, as 1 stale-fence row.
      3. **Grant, then floor:** the lease grant and the fence-floor update are two writes, with a short gap between them.
    - So "only the lease holder moves events" holds only if relays do not pause past their lease margin. It is not unconditional.
    - **Exactly-once does not depend on fencing:** the unique `event_id` key guarantees it. A stale copy is therefore a duplicate attempt or an early copy of the same event, never a second delivery.
    - **Before Tribe 13:** consumers must key on `event_id` and must not use the outbox `fence` field for authority. A fenced copy step (an outbox insert conditional on the current fence) is an optional hardening for Tribe 13.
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
