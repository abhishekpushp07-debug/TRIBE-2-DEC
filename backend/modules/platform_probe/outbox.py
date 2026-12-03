"""P2 · D-01 design proof: single-document atomic write with an embedded outbox, moved by a fenced relay.

Data (all in a tribe_probe_* database):
- `entities`: {_id, state, rev, relay_fence, pending_events: [{event_id, type, rev, at}]}
- `outbox`:   {_id: event_id, entity_id, type, rev, at, moved_at, fence}   (unique _id = exactly-once)
- `leases`:   {_id: "relay", holder, fence, lease_until}                   (fence increases on every grant)

Write: one update_one sets the state and pushes its event (no transaction needed).
Move:  claim the entity with `relay_fence <= my fence` (sets it to mine) -> insert events into outbox
       (duplicate key = already delivered) -> pull them from the entity, again only if `relay_fence == mine`.
A stale relay (older fence) is rejected at claim or at clear; a crash between copy and clear is healed by the
next relay, whose re-insert hits the unique key, so the event exists exactly once.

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


def write_state(db, entity_id: str, state: str) -> str:
    event_id = uuid.uuid4().hex
    db.entities.update_one({"_id": entity_id},
                           {"$set": {"state": state}, "$inc": {"rev": 1}, "$setOnInsert": {"relay_fence": 0},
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
        return doc["fence"]
    try:
        db.leases.insert_one({"_id": "relay", "holder": holder, "fence": 1, "lease_until": t + timedelta(seconds=ttl_s)})
        return 1
    except DuplicateKeyError:
        return None


def relay_once(db, fence: int, *, crash_after_copy: bool = False, limit: int = 200) -> dict:
    stats = {"moved": 0, "duplicates": 0, "stale_rejected": 0}
    for ent in db.entities.find({"pending_events.0": {"$exists": True}}, {"pending_events": 1}).limit(limit):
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
