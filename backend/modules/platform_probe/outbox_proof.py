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


def kill_mid_move(db, rep: int) -> dict:
    for c in ("entities", "outbox", "leases"):
        db.drop_collection(c)
    ob.setup(db)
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
    for c in ("entities", "outbox", "leases"):
        db.drop_collection(c)
    ob.setup(db)
    ids = [ob.write_state(db, f"ENTITY_T{rep:02d}_{i:02d}", "ACTIVE") for i in range(10)]
    fa = ob.acquire(db, "RELAY_A", 0.05)
    blocked_b = ob.acquire(db, "RELAY_B", 5) is None  # A still holds the lease
    time.sleep(0.08)  # A's lease lapses; A does not know
    fb = ob.acquire(db, "RELAY_B", 5)
    b1 = ob.relay_once(db, fb)
    ids += [ob.write_state(db, f"ENTITY_T{rep:02d}_{i:02d}", "CLOSED") for i in range(10)]
    stale = ob.relay_once(db, fa)  # deterministic: every claim must be rejected
    # concurrent phase: both run at once on fresh events; only B's writes may stick
    ids += [ob.write_state(db, f"ENTITY_T{rep:02d}_{i:02d}", "OPEN") for i in range(10)]
    out = {}
    ta = threading.Thread(target=lambda: out.setdefault("a", ob.relay_once(db, fa)))
    tb = threading.Thread(target=lambda: out.setdefault("b", ob.relay_once(db, fb)))
    ta.start(), tb.start(), ta.join(), tb.join()
    final = ob.relay_once(db, ob.acquire(db, "RELAY_B", 5))
    stale_fences = db.outbox.count_documents({"fence": fa})
    return {"fences": [fa, fb], "b_blocked_while_a_held": blocked_b, "stale_moved": stale["moved"],
            "stale_rejected": stale["stale_rejected"] + out["a"]["stale_rejected"], "stale_moves_concurrent":
            out["a"]["moved"], "b_moved": b1["moved"] + out["b"]["moved"] + final["moved"],
            "outbox_rows_with_stale_fence": stale_fences, "violations": _exactly_once(db, ids)}


def latency(db) -> dict:
    for c in ("entities", "outbox", "leases"):
        db.drop_collection(c)
    ob.setup(db)
    stop = threading.Event()

    def relay_loop():
        fence = ob.acquire(db, "RELAY_P", 5)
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
    lat = await asyncio.to_thread(latency, db)
    kv = sum(k["violations"] + (not k["copied_not_cleared"]) + (not k["redelivery_deduped"]) + (k["killed_rc"] != -9)
             for k in kills)
    tv = sum(p["violations"] + (not p["b_blocked_while_a_held"]) + p["stale_moved"] + p["stale_moves_concurrent"]
             + p["outbox_rows_with_stale_fence"] + (p["stale_rejected"] == 0) for p in pairs)
    facts = {"kill_mid_move": {"reps": REPS, "violations": kv, "killed_rc": sorted({k["killed_rc"] for k in kills})},
             "two_relays": {"reps": REPS, "violations": tv,
                            "stale_rejected_total": sum(p["stale_rejected"] for p in pairs)},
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
