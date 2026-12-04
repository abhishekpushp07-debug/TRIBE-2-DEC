# Tribe 13 P3 · CS-165 freeze (written before any edit)

Base: P2 `9a52d1a`, accepted under D-46. P3 is one commit.

## Scope (REQ-10, REQ-11, REQ-12, REQ-13; JRN-7, JRN-8; Q-3; Q-1, Q-2, Q-4, Q-5 and Q-6 kept green)
- **`platform_events/leases.py` (new): the general task lease.**
  - Each task kind has N slots in `events_leases`. The fence rises on every grant.
  - A heartbeat extends a live lease without changing its fence. Expiry is bounded (a TTL of at most 60 s).
  - Kinds: `relay` has 1 slot, the existing `relay` document, so its fence keeps rising from today's value and
    there is exactly one relay per environment. `security_notice` has 2 slots.
- **`platform_events/tasks.py` (new): attempt-scoped output.**
  - An attempt stages its result in `events_staged`, keyed by the task and the attempt's fence.
  - It publishes with one compare-and-set on the task, which holds only for the attempt's own fence.
  - A rejected stage is deleted by its own attempt at once. A live publish deletes every stage for that task. A
    stage orphaned by a crash is swept on the next pass that finds one.
- **`relay.py`:** `acquire` and `lease_valid` go through `leases`, with the same semantics.
- **`consumer.py`:**
  - A pass runs under a `security_notice` lease. A receipt's claim is that lease's slot plus its fence (it used to be
    a random token).
  - A claim can be taken over only when its lease is no longer live. Final states are published through `tasks`.
- **`worker.py`:**
  - It holds the leases, heartbeats them between items, and stops at a safe point (between items) when paused.
  - An idle worker still only reads.
- **`ops.py` (new), a command line only, with no HTTP route:**
  - `status` shows the flag, pause state, lease holders, pending counts and lag.
  - `pause` / `resume` need `--operator` and `--reason`. They are stored in `events_control` with an audit entry.
- **`migrations.py`:** read adapters for `events_staged` and `events_control`, at schema_v 0. There are no new
  indexes: `events_staged` is small and read by `_id` and `task`, and its `_id` holds the task as a prefix.
- **Notice copy (root's note, phase spec line 8):** both lines end with "If this wasn't you, contact support",
  with no link.
- **D-46 condition:** the 3-per-hour budget applies on preview only, and is tested. Non-test addresses are refused
  everywhere outside production.
- **Tests:** `tests/test_t13_p3_leases.py`, with the P1 and P2 tests adjusted to the lease-based claims.

## Not touched
- Routes, UI, `frontend/`, `mobile/`, `platform_probe/outbox.py` and `identity/`.
- The D-45 production gate: the flag stays off in production.

## Impact list
- `events_receipts` documents: `claim` becomes the lease fence (an int) and `lease` the slot ID; `claim_until` is
  dropped. P2 receipts on preview are all final, so none is affected.
- `events_leases` gets the `security_notice:0` and `security_notice:1` slots. The `relay` document gains `kind`,
  `heartbeat_at` and `granted_at`.
