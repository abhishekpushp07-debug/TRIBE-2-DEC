"""P2 harness probe: kill-mid-move (20x), two relays fenced (20x), outbox latency p95 over 200 writes."""
from __future__ import annotations

import asyncio
import statistics
import subprocess
import sys
import threading
import time
from datetime import timedelta
from pathlib import Path

from . import outbox as ob
from .common import BLOCKED, OBSERVED, capability

BACKEND = Path(__file__).resolve().parents[2]
REPS, WRITES = 20, 200


def _exactly_once(db, event_ids) -> int:
    """Violations: each event must be in the outbox exactly once, and nothing may still be pending."""
    v = sum(db.outbox.count_documents({"_id": e}) != 1 for e in event_ids)
    return v + db.entities.count_documents({"pending_events.0": {"$exists": True}})


def _reset(db) -> None:
    """Empty the three fixed collections instead of dropping them: no file churn on the shared mongod."""
    ob.setup(db)
    for c in ("entities", "outbox", "leases"):
        db[c].delete_many({})


def kill_mid_move(db, rep: int) -> dict:
    _reset(db)
    eid = ob.write_state(db, f"ENTITY_K{rep:02d}", "ACTIVE")
    p = subprocess.run([sys.executable, "-m", "modules.platform_probe.outbox", "relay", "--db", db.name,
                        "--holder", "RELAY_KILLED", "--crash-after-copy"], cwd=BACKEND, capture_output=True,
                       timeout=60)
    copied_not_cleared = db.outbox.count_documents({"_id": eid}) == 1 and \
        db.entities.count_documents({"pending_events.event_id": eid}) == 1
    db.leases.update_one({"_id": "relay"}, {"$set": {"lease_until": ob.now() - timedelta(seconds=1)}})  # lapse
    fence = ob.acquire(db, "RELAY_RESTARTED", 5)
    assert fence is not None, "restarted relay could not take the lapsed lease"
    stats = ob.relay_once(db, fence)
    return {"killed_rc": p.returncode, "copied_not_cleared": copied_not_cleared, "redelivery_deduped":
            stats["duplicates"] == 1 and stats["moved"] == 0, "violations": _exactly_once(db, [eid])}


def two_relays(db, rep: int) -> dict:
    """A holds a short lease, it lapses, B takes over. A then tries to move events twice: through its lease
    check, and paused past it (only the entity fence can stop it). That includes entities created before B's
    grant that B has not touched, and an entity created after it."""
    _reset(db)
    ids = [ob.write_state(db, f"ENTITY_T{rep:02d}_{i:02d}", "ACTIVE") for i in range(10)]
    fa = ob.acquire(db, "RELAY_A", 0.05)
    blocked_b = ob.acquire(db, "RELAY_B", 5) is None  # A still holds the lease
    ids += [ob.write_state(db, f"ENTITY_T{rep:02d}_P{i}", "ACTIVE") for i in range(5)]  # stamped with A's fence
    time.sleep(0.08)  # A's lease lapses; A does not know
    fb = ob.acquire(db, "RELAY_B", 5)  # raises the fence floor on all 15 pending entities
    ids.append(ob.write_state(db, f"ENTITY_T{rep:02d}_NEW", "ACTIVE"))  # created after B's grant
    pending = db.entities.count_documents({"pending_events.0": {"$exists": True}})
    stale = ob.relay_once(db, fa)                        # stops at its own lease check
    paused = ob.relay_once(db, fa, check_lease=False)    # rejected by the entity fence, entity by entity
    b1 = ob.relay_once(db, fb)
    ids += [ob.write_state(db, f"ENTITY_T{rep:02d}_{i:02d}", "CLOSED") for i in range(10)]
    out = {}  # concurrent phase: paused A and B at once on fresh events; only B's writes may stick
    ta = threading.Thread(target=lambda: out.setdefault("a", ob.relay_once(db, fa, check_lease=False)))
    tb = threading.Thread(target=lambda: out.setdefault("b", ob.relay_once(db, fb)))
    ta.start(), tb.start(), ta.join(), tb.join()
    final = ob.relay_once(db, ob.acquire(db, "RELAY_B", 5))
    return {"fences": [fa, fb], "b_blocked_while_a_held": blocked_b, "pending_at_takeover": pending,
            "stale_lease_stops": stale["lease_lost_stops"], "stale_moved": stale["moved"] + paused["moved"],
            "paused_rejected": paused["stale_rejected"], "stale_moves_concurrent": out["a"]["moved"],
            "stale_rejected": stale["lease_lost_stops"] + paused["stale_rejected"] + out["a"]["stale_rejected"],
            "b_moved": b1["moved"] + out["b"]["moved"] + final["moved"],
            "outbox_rows_with_stale_fence": db.outbox.count_documents({"fence": fa}),
            "violations": _exactly_once(db, ids)}


def unfenced_control(db) -> int:
    """Control: with the fence floor and write stamping switched off, the paused stale relay must move events
    (the gap found in review). If it does not, the two-relay proof is blind."""
    saved = ob.current_fence, ob.raise_fence_floor
    ob.current_fence, ob.raise_fence_floor = (lambda db: 0), (lambda db, fence: 0)
    try:
        r = two_relays(db, 99)
    finally:
        ob.current_fence, ob.raise_fence_floor = saved
    return r["stale_moved"]


def latency(db) -> dict:
    _reset(db)
    stop = threading.Event()

    def relay_loop():
        fence = ob.acquire(db, "RELAY_P", 30)
        while not stop.is_set():
            ob.relay_once(db, fence)
            time.sleep(0.01)
    t = threading.Thread(target=relay_loop)
    t.start()
    ids = []
    for i in range(WRITES):
        ids.append(ob.write_state(db, f"ENTITY_L{i % 20:02d}", f"S{i}"))
        time.sleep(0.005)
    deadline = time.time() + 10
    while db.outbox.count_documents({}) < WRITES and time.time() < deadline:
        time.sleep(0.01)
    stop.set()
    t.join()
    lat = sorted((d["moved_at"] - d["at"]).total_seconds() * 1000 for d in db.outbox.find({}, {"at": 1, "moved_at": 1}))
    q = statistics.quantiles(lat, n=100) if len(lat) >= 2 else lat
    return {"writes": WRITES, "delivered": len(lat), "p50_ms": round(statistics.median(lat), 1),
            "p95_ms": round(q[94], 1), "max_ms": round(lat[-1], 1), "violations": _exactly_once(db, ids),
            "relay_poll_ms": 10, "timestamp_resolution_ms": 1}


async def run_outbox_proof(ctx, db) -> str:
    kills = [await asyncio.to_thread(kill_mid_move, db, r) for r in range(REPS)]
    pairs = [await asyncio.to_thread(two_relays, db, r) for r in range(REPS)]
    control = await asyncio.to_thread(unfenced_control, db)
    assert control > 0, "control: an unfenced stale relay moved nothing; the two-relay proof is blind"
    lat = await asyncio.to_thread(latency, db)
    kv = sum(k["violations"] + (not k["copied_not_cleared"]) + (not k["redelivery_deduped"]) + (k["killed_rc"] != -9)
             for k in kills)
    tv = sum(p["violations"] + (not p["b_blocked_while_a_held"]) + p["stale_moved"] + p["stale_moves_concurrent"]
             + p["outbox_rows_with_stale_fence"] + (p["stale_lease_stops"] != 1)
             + (p["paused_rejected"] != p["pending_at_takeover"]) for p in pairs)
    facts = {"kill_mid_move": {"reps": REPS, "violations": kv, "killed_rc": sorted({k["killed_rc"] for k in kills})},
             "two_relays": {"reps": REPS, "violations": tv,
                            "stale_rejected_total": sum(p["stale_rejected"] for p in pairs),
                            "paused_stale_rejected_total": sum(p["paused_rejected"] for p in pairs),
                            "untouched_and_new_entities_per_rep": pairs[0]["pending_at_takeover"],
                            "stale_moves_total": sum(p["stale_moved"] + p["stale_moves_concurrent"] for p in pairs),
                            "control_unfenced_stale_moves": control},
             "latency": lat}
    ctx.extra["outbox_proof"] = facts
    ok = kv == 0 and tv == 0 and lat["violations"] == 0 and lat["delivered"] == WRITES
    capability(ctx, "U-01", "D-01 embedded outbox + fenced relay (preview)", OBSERVED if ok else BLOCKED,
               f"kill-mid-move {REPS}x and two relays {REPS}x: {kv + tv} violations; outbox p95 {lat['p95_ms']} ms "
               f"over {WRITES} writes", facts=facts, fallback="" if ok else "re-open D-01 (option B: PostgreSQL)")
    assert ok, f"outbox invariants violated: kill {kv}, relays {tv}, latency {lat['violations']}"
    assert lat["p95_ms"] <= 2000, f"outbox p95 {lat['p95_ms']} ms exceeds the 2000 ms Must"
    return (f"kill-mid-move {REPS}x exactly once; two relays {REPS}x fenced "
            f"({facts['two_relays']['stale_rejected_total']} stale writes rejected); p95 {lat['p95_ms']} ms, "
            f"0 violations")
