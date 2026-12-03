"""P2 · D-01 design proof: single-document atomic write with an embedded outbox, moved by a fenced relay.

Data (all in a tribe_probe_* database):
- `entities`: {_id, state, rev, relay_fence, pending_events: [{event_id, type, rev, at}]}
- `outbox`:   {_id: event_id, entity_id, type, rev, at, moved_at, fence}   (unique _id = exactly-once)
- `leases`:   {_id: "relay", holder, fence, lease_until}                   (fence increases on every grant)

Write: one update_one sets the state and pushes its event (no transaction needed).
Fence floor: a new lease holder raises `relay_fence` on every pending entity to its fence at grant time, and
       every write stamps `relay_fence` with at least the current lease fence ($max). So an entity
       a stale relay could see already carries a newer fence (including entities created later).
Move:  check my own lease (fence still mine, not expired, with margin) -> claim the entity with
       `relay_fence <= my fence` -> insert events into outbox (duplicate key = already delivered) -> pull
       them from the entity, again only if `relay_fence == mine`.
A stale relay stops at its lease check, and if it is paused past that check it is rejected by the entity fence
at claim or at clear. The one residual window: a write that read the old fence just before a new grant.
Exactly-once never depends on the fence: a crash between copy and clear is healed by the next relay, whose
re-insert hits the unique key.

CLI (used to kill a real relay process mid-move):
    python -m modules.platform_probe.outbox relay --db tribe_probe_x --holder H [--crash-after-copy]
"""
from __future__ import annotations

import argparse
import os
import signal
import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from pymongo import MongoClient, ReturnDocument
from pymongo.errors import DuplicateKeyError

from .common import probe_db_name


def now() -> datetime:
    return datetime.now(timezone.utc)


def setup(db) -> None:
    probe_db_name(db.name)
    db.entities.create_index("pending_events.event_id")


def current_fence(db) -> int:
    lease = db.leases.find_one({"_id": "relay"}, {"fence": 1})
    return lease["fence"] if lease else 0


def write_state(db, entity_id: str, state: str) -> str:
    event_id = uuid.uuid4().hex
    db.entities.update_one({"_id": entity_id},
                           {"$set": {"state": state}, "$inc": {"rev": 1}, "$max": {"relay_fence": current_fence(db)},
                            "$push": {"pending_events": {"event_id": event_id, "type": "state_changed",
                                                         "state": state, "at": now()}}},
                           upsert=True)
    return event_id


def acquire(db, holder: str, ttl_s: float) -> int | None:
    """Grant or renew the relay lease; returns the new fence token, or None if someone else holds it."""
    t = now()
    doc = db.leases.find_one_and_update(
        {"_id": "relay", "$or": [{"lease_until": {"$lt": t}}, {"holder": holder}]},
        {"$set": {"holder": holder, "lease_until": t + timedelta(seconds=ttl_s)}, "$inc": {"fence": 1}},
        return_document=ReturnDocument.AFTER)
    if doc:
        fence = doc["fence"]
    else:
        try:
            db.leases.insert_one({"_id": "relay", "holder": holder, "fence": 1,
                                  "lease_until": t + timedelta(seconds=ttl_s)})
            fence = 1
        except DuplicateKeyError:
            return None
    raise_fence_floor(db, fence)
    return fence


def raise_fence_floor(db, fence: int) -> int:
    """Fence every pending entity at grant time, so a stale relay cannot claim one the new holder has not touched."""
    return db.entities.update_many({"pending_events.0": {"$exists": True}, "relay_fence": {"$lt": fence}},
                                   {"$set": {"relay_fence": fence}}).modified_count


LEASE_MARGIN = timedelta(milliseconds=5)  # BSON datetimes are ms-precision; never act on the last instant


def lease_valid(db, fence: int) -> bool:
    lease = db.leases.find_one({"_id": "relay"}, {"fence": 1, "lease_until": 1})
    return bool(lease) and lease["fence"] == fence and \
        lease["lease_until"].replace(tzinfo=timezone.utc) > now() + LEASE_MARGIN


def relay_once(db, fence: int, *, crash_after_copy: bool = False, limit: int = 200,
               check_lease: bool = True) -> dict:
    """check_lease=False simulates a relay paused after its lease check: only the entity fence can stop it."""
    stats = {"moved": 0, "duplicates": 0, "stale_rejected": 0, "lease_lost_stops": 0}
    for ent in db.entities.find({"pending_events.0": {"$exists": True}}, {"pending_events": 1}).limit(limit):
        if check_lease and not lease_valid(db, fence):
            stats["lease_lost_stops"] += 1
            break
        if db.entities.update_one({"_id": ent["_id"], "relay_fence": {"$lte": fence}},
                                  {"$set": {"relay_fence": fence}}).matched_count == 0:
            stats["stale_rejected"] += 1
            continue
        ids = []
        for ev in ent["pending_events"]:
            ids.append(ev["event_id"])
            try:
                db.outbox.insert_one({"_id": ev["event_id"], "entity_id": ent["_id"], "type": ev["type"],
                                      "at": ev["at"], "moved_at": now(), "fence": fence})
                stats["moved"] += 1
            except DuplicateKeyError:
                stats["duplicates"] += 1
        if crash_after_copy:
            os.kill(os.getpid(), signal.SIGKILL)  # die between copy and clear
        if db.entities.update_one({"_id": ent["_id"], "relay_fence": fence},
                                  {"$pull": {"pending_events": {"event_id": {"$in": ids}}}}).matched_count == 0:
            stats["stale_rejected"] += 1
    return stats


def main(argv=None) -> int:
    from dotenv import dotenv_values  # noqa: PLC0415

    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["relay"])
    ap.add_argument("--db", required=True)
    ap.add_argument("--holder", required=True)
    ap.add_argument("--crash-after-copy", action="store_true")
    a = ap.parse_args(argv)
    env = dotenv_values(Path(__file__).resolve().parents[2] / ".env")
    db = MongoClient(env["MONGO_URL"])[probe_db_name(a.db)]
    fence = acquire(db, a.holder, 5)
    if fence is None:
        print("lease held by another relay")
        return 3
    print(relay_once(db, fence, crash_after_copy=a.crash_after_copy))
    return 0


if __name__ == "__main__":
    sys.exit(main())
