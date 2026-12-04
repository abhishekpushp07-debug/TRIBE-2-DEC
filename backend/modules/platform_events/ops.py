"""The events operator command line (Tribe 13 P3, CS-165; REQ-12; JRN-8). Command line only: no HTTP route.

    python -m modules.platform_events.ops status
    python -m modules.platform_events.ops pause  --kind all|relay|security_notice --operator NAME --reason TEXT
    python -m modules.platform_events.ops resume --kind all|relay|security_notice --operator NAME --reason TEXT

`status` prints one JSON document:
- the environment and whether `platform.events_workers` is on there;
- the pause state of each kind;
- every lease slot: holder, fence, live, seconds to expiry, heartbeat age;
- pending counts: entities and events not yet relayed, open outbox rows per consumer, receipts in progress,
  staged outputs;
- lag: the oldest pending event, the oldest open outbox row, and p50/p95 from commit to send over the last 200 sent
  notices.

**Pause and resume** write `events_control` `{_id: kind, paused, by, reason, at, audit[-20:]}`.
- Workers read it between items, so a pause stops at a safe point: after one entity has been relayed and cleared,
  or one receipt has been published, and never in the middle.
- A paused kind does no work and writes nothing; its lease simply runs out.
- `resume` lets the next pass continue from what is pending.

The environment comes from the shared reading the flags command line uses (Tribe 12 R2). If it can't be told
whether this is preview or production, the command refuses. Output carries IDs, counts and seconds only (Q-6).
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from .leases import KINDS

CONTROL = "events_control"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


async def paused(d) -> set[str]:
    """The paused kinds. A read only, so a paused or idle worker writes nothing."""
    return {c["_id"] async for c in d[CONTROL].find({"paused": True}, {"_id": 1})}


def set_paused(db, kinds: list[str], value: bool, operator: str, reason: str) -> list[dict]:
    if not operator.strip() or not reason.strip():
        raise SystemExit("refused: --operator and --reason are required")
    t, out = _now(), []
    for kind in kinds:
        entry = {"paused": value, "by": operator, "reason": reason, "at": t}
        db[CONTROL].update_one({"_id": kind}, {"$set": entry, "$push": {"audit": {"$each": [entry], "$slice": -20}}},
                               upsert=True)
        out.append({"kind": kind, "paused": value})
    return out


def _seconds(t: datetime | None, now: datetime) -> float | None:
    return round((now - _utc(t)).total_seconds(), 1) if t else None


def status(db, workers_on: bool | None, environment: str) -> dict:
    from .consumer import CONSUMER, RECEIPTS  # noqa: PLC0415
    from .relay import OUTBOX, PENDING, SOURCES  # noqa: PLC0415
    from .tasks import STAGED  # noqa: PLC0415

    now = _now()
    control = {c["_id"]: c for c in db[CONTROL].find({}, {"audit": 0})}
    leases = []
    for kind, n in KINDS.items():
        for slot in ([kind] if n == 1 else [f"{kind}:{i}" for i in range(n)]):
            doc = db["events_leases"].find_one({"_id": slot}) or {}
            until = doc.get("lease_until")
            leases.append({"kind": kind, "slot": slot, "holder": doc.get("holder"), "fence": doc.get("fence", 0),
                           "live": bool(until) and _utc(until) > now,
                           "expires_in_s": round((_utc(until) - now).total_seconds(), 1) if until else None,
                           "heartbeat_age_s": _seconds(doc.get("heartbeat_at"), now)})
    pending_entities = pending_events = 0
    oldest_pending = None
    for src in SOURCES:
        for row in db[src].aggregate([{"$match": PENDING}, {"$project": {"n": {"$size": "$pending_events"},
                                                                         "first": {"$min": "$pending_events.at"}}}]):
            pending_entities += 1
            pending_events += row["n"]
            oldest_pending = row["first"] if oldest_pending is None else min(oldest_pending, row["first"])
    oldest_todo = db[OUTBOX].find_one({"todo": CONSUMER}, {"at": 1}, sort=[("at", 1)])
    sent = list(db[RECEIPTS].find({"consumer": CONSUMER, "status": "applied", "sent_at": {"$exists": True}},
                                  {"event_id": 1, "sent_at": 1}).sort("sent_at", -1).limit(200))
    at = {o["_id"]: o["at"] for o in db[OUTBOX].find({"_id": {"$in": [r["event_id"] for r in sent]}}, {"at": 1})}
    lags = sorted((_utc(r["sent_at"]) - _utc(at[r["event_id"]])).total_seconds() for r in sent if r["event_id"] in at)

    def q(p):
        return round(lags[min(len(lags) - 1, int(p * len(lags)))], 2) if lags else None
    return {
        "environment": environment, "workers_flag_on": workers_on,
        "paused": {k: bool(control.get(k, {}).get("paused")) for k in KINDS},
        "leases": leases,
        "pending": {"entities": pending_entities, "events": pending_events,
                    "outbox_open": {CONSUMER: db[OUTBOX].count_documents({"todo": CONSUMER})},
                    "receipts_in_progress": {s: db[RECEIPTS].count_documents({"status": s})
                                             for s in ("claimed", "sending", "retry")},
                    "staged_outputs": db[STAGED].count_documents({})},
        "lag_s": {"oldest_pending_event": _seconds(oldest_pending, now),
                  "oldest_open_outbox_row": _seconds(oldest_todo["at"], now) if oldest_todo else None,
                  "commit_to_send_p50": q(0.5), "commit_to_send_p95": q(0.95), "sample": len(lags)},
    }


def main(argv=None) -> int:
    from dotenv import load_dotenv  # noqa: PLC0415
    from pymongo import MongoClient  # noqa: PLC0415

    from modules.platform_config.environment import resolve_for_cli  # noqa: PLC0415

    ap = argparse.ArgumentParser(prog="events-ops")
    sub = ap.add_subparsers(dest="cmd", required=True)
    st = sub.add_parser("status")
    st.add_argument("--db")
    for name in ("pause", "resume"):
        p = sub.add_parser(name)
        p.add_argument("--kind", choices=("all", *KINDS), default="all")
        p.add_argument("--operator", required=True)
        p.add_argument("--reason", required=True)
        p.add_argument("--db")
    a = ap.parse_args(argv)
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    env, _ = resolve_for_cli()
    client = MongoClient(os.environ["MONGO_URL"], tz_aware=True)
    db = client[a.db or os.environ.get("IDENTITY_DB_NAME") or os.environ["DB_NAME"]]
    try:
        if a.cmd == "status":
            from .worker import workers_on  # noqa: PLC0415
            try:
                on = asyncio.run(workers_on())
            except Exception:  # noqa: BLE001
                on = None
            out = status(db, on, env)
        else:
            kinds = list(KINDS) if a.kind == "all" else [a.kind]
            out = {"environment": env, "changed": set_paused(db, kinds, a.cmd == "pause", a.operator, a.reason)}
    finally:
        client.close()
    print(json.dumps(out, indent=1, default=str))
    return 0


if __name__ == "__main__":
    sys.exit(main())
