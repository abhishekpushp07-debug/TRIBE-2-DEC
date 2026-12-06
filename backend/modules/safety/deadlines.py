"""The deadline watcher (Tribe 20 P3a-2, CS-138; REQ-178, REQ-181; JRN-124; Q-6; D-92, D-93).

- **What:** every `EVERY_S` (15 s) one pass over open `L` and `S0` cases. A case's clock runs from its start
  (`first_received_at`, else `created_at`) to `due_at`. Past 50% and past 80% of it, the watcher fires one
  escalation: a compare-and-set that records `escalations.p50` / `escalations.p80` on the case (only if still
  unset), so an escalation fires once, whichever watcher wins and after any failover. The CAS winner logs one
  scrubbed alarm line (`safety deadline: case <id> lane <L|S0> passed p50|p80`: IDs and the lane only).
  `cases.queues` counts open escalated cases per lane (`ops safety queues`, `ops status`, the staff queues API).
- **Lease:** the worker kind `safety_deadlines` (one slot, `platform_events.leases`). While any open L or S0 case
  still has an escalation to come, the watcher holds and renews its lease (TTL 30 s); a standby gets no lease and
  only reads, so a killed watcher's work passes to the other within the TTL plus one pass (< 60 s). Once nothing is
  outstanding it releases its lease; idle it reads only: no lease, no write.
- **Gating:** the events-worker flag and `safety.triage`, like triage; `ops pause safety_deadlines` (whole kind).
- **Time:** UTC only, from the database's own instants and `datetime.now(timezone.utc)`; the process `TZ` never
  enters (the TZ matrix test runs the CLI under Asia/Kolkata, UTC and America/Los_Angeles).
- **CLI (test and drill):** `python -m modules.safety.deadlines --db <name> --holder <id> [--once]`.
"""
from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta

from .cases import CASES

KIND, EVERY_S, TTL_S = "safety_deadlines", 15.0, 30.0
LANES, MARKS = ("L", "S0"), (("p50", 0.5), ("p80", 0.8))
log = logging.getLogger("tribe.safety.deadlines")


def clock() -> datetime:
    return datetime.now(UTC)


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=UTC)


def thresholds(c: dict) -> dict[str, datetime]:
    start, due = _utc(c.get("first_received_at") or c["created_at"]), _utc(c["due_at"])
    span = max(due - start, timedelta(0))
    return {m: start + span * f for m, f in MARKS}


OUTSTANDING = {"open": True, "severity": {"$in": list(LANES)}, "escalations.p80": None}
FIELDS = {"_id": 1, "severity": 1, "first_received_at": 1, "created_at": 1, "due_at": 1, "escalations": 1}


async def paused(d) -> bool:
    from modules.platform_events import ops
    return KIND in await ops.paused(d)


async def _held_by(d, holder: str) -> bool:
    from modules.platform_events import leases
    return await d[leases.LEASES].find_one({"kind": KIND, "holder": holder, "lease_until": {"$gt": clock()}},
                                           {"_id": 1}) is not None


async def watch_once(d, holder: str, *, now: datetime | None = None) -> dict:
    """One pass. Returns counts; `fired` lists `(case_id, mark)` this pass won."""
    from modules.platform_events import leases
    if await paused(d):
        return {"paused": 1}
    outstanding = [c async for c in d[CASES].find(OUTSTANDING, FIELDS)]
    if not outstanding:
        if await _held_by(d, holder):  # the last write of an episode: free the slot, then idle
            await d[leases.LEASES].update_many({"kind": KIND, "holder": holder},
                                               {"$set": {"lease_until": clock() - timedelta(seconds=1)}})
        return {}
    lease = await leases.grant(d, KIND, holder, TTL_S)  # take, or renew my own
    if lease is None:
        return {"standby": 1}
    now = now or clock()
    fired = []
    for c in outstanding:
        for mark, at in thresholds(c).items():
            if now < at or (c.get("escalations") or {}).get(mark):
                continue
            won = await d[CASES].update_one({"_id": c["_id"], "open": True, f"escalations.{mark}": None},
                                            {"$set": {f"escalations.{mark}": now, f"escalations.{mark}_by": lease.fence}})
            if won.modified_count:
                fired.append((c["_id"], mark))
                log.warning("safety deadline: case %s lane %s passed %s", c["_id"], c["severity"], mark)
    return {"fired": fired, "outstanding": len(outstanding)}


def main(argv=None) -> int:
    import argparse
    import asyncio
    import json
    import os

    from motor.motor_asyncio import AsyncIOMotorClient

    ap = argparse.ArgumentParser(prog="safety-deadlines")
    ap.add_argument("--db", required=True)
    ap.add_argument("--holder", required=True)
    ap.add_argument("--once", action="store_true")
    a = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    async def go():
        cl = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=2)
        d = cl[a.db]
        try:
            while True:
                r = await watch_once(d, a.holder)
                print(json.dumps({"pass": r.get("fired", []), "standby": r.get("standby", 0)}), flush=True)
                if a.once:
                    return
                await asyncio.sleep(EVERY_S)
        finally:
            cl.close()
    asyncio.run(go())
    return 0


if __name__ == "__main__":
    from pathlib import Path

    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    raise SystemExit(main())
