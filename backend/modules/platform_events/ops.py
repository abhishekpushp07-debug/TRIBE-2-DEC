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

**Replay and restrict (Tribe 14 P1):** `replay --dry-run --from=-1d [--to now]` (use `=` before a leading minus), `replay --inspect RUN_ID` and
`replay --apply RUN_ID` (see `replay.py`), and `restrict --entity ID --reason <code>`. All of them take
`--operator`. A refusal prints `{"refused": <code>}` and exits 3.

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
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from motor.motor_asyncio import AsyncIOMotorClient

from .leases import KINDS, LEASES

CONTROL = "events_control"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


async def paused(d) -> set[str]:
    """The paused kinds. A read only, so a paused or idle worker writes nothing."""
    return {c["_id"] async for c in d[CONTROL].find({"paused": True}, {"_id": 1})}


def set_paused(db, kinds: list[str], value: bool, operator: str, reason: str) -> list[dict]:
    from .restrictions import check_operator  # noqa: PLC0415
    check_operator(operator, reason)  # T14 Q-7: no address in an audit record
    t, out = _now(), []
    for kind in kinds:
        entry = {"paused": value, "by": operator, "reason": reason, "at": t}
        db[CONTROL].update_one({"_id": kind}, {"$set": entry, "$push": {"audit": {"$each": [entry], "$slice": -20}}},
                               upsert=True)
        out.append({"kind": kind, "paused": value})
    return out


SCOPE_RE = re.compile(r"^(security_notice|security_state|safety_triage|revocation_fanout)@v[0-9]{1,3}$")  # T14 REQ-27: `<consumer>@<version>`
POLICIES = ("hold", "drain")


def set_scope_paused(db, scope: str, value: bool, policy: str, operator: str, reason: str,
                     reconcile_now: bool = True) -> dict:
    """T14 REQ-27/REQ-30: pause or resume one consumer at one version. `hold` raises the scope's epoch and marks the
    receipts in flight under that version, so a publish an attempt makes after the pause no longer matches (REQ-28);
    `drain` lets claimed work finish and takes nothing new. Resume reconciles held work once (REQ-29)."""
    from .consumer import IN_FLIGHT, RECEIPTS, VERSION  # noqa: PLC0415
    from .restrictions import check_operator  # noqa: PLC0415
    check_operator(operator, reason)
    m = SCOPE_RE.match(scope or "")
    if not m:
        raise SystemExit("refused: --consumer must be <consumer>@v<n>, for example security_notice@v1")
    if policy not in POLICIES:
        raise SystemExit("refused: --policy must be hold or drain")
    name, version = scope.split("@")
    t = _now()
    entry = {"paused": value, "by": operator, "reason": reason, "at": t, **({"policy": policy} if value else {})}
    upd = {"$set": entry, "$push": {"audit": {"$each": [entry], "$slice": -20}}}
    if value and policy == "hold":
        upd["$inc"] = {"epoch": 1}
    db[CONTROL].update_one({"_id": f"consumer:{scope}"}, upd, upsert=True)
    doc = db[CONTROL].find_one({"_id": f"consumer:{scope}"})
    out = {"scope": scope, "paused": value, "policy": doc.get("policy"), "epoch": doc.get("epoch", 0)}
    if value and policy == "hold":
        # 1. Fence: raise the fence of every lease that runs this consumer (its own slots, and replay's, which
        #    applies through it). An attempt in flight now fails every liveness check, so it cannot commit to a
        #    call and its publish is rejected (REQ-28); a pass can only go on under a new grant, and a pass reads
        #    the pause after its grant (consumer.consume_once), so nothing new runs while held.
        out["fenced_leases"] = db[LEASES].update_many({"kind": {"$in": [name, "replay"]}},
                                                      {"$inc": {"fence": 1}}).modified_count
        # 2. Epoch: mark the receipts in flight, so a rejected publish is recognised as held work (consumer._hold)
        #    and reconciled once on resume, and a claim stranded before any call is given back.
        versions = [version, None] if version == VERSION else [version]  # receipts from before P3 are v1
        out["marked_in_flight"] = db[RECEIPTS].update_many(
            {"consumer": name, "version": {"$in": versions}, "status": {"$in": list(IN_FLIGHT)}},
            {"$set": {"epoch": doc["epoch"], "stranded": True}}).modified_count
    if not value and version == VERSION and reconcile_now:  # (a caller inside an event loop awaits it itself)
        out["reconciled"] = asyncio.run(_reconcile(db.name))
    return out


async def _reconcile(name: str) -> dict:
    from .consumer import reconcile  # noqa: PLC0415
    client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=2)
    try:
        return await reconcile(client[name])
    finally:
        client.close()


def _scopes(db, control: dict) -> dict:
    """Each scoped pause: its policy and epoch, and its state: `running`, `held`, `draining` or `drained`."""
    from .consumer import HELD_KIND, IN_FLIGHT, RECEIPTS  # noqa: PLC0415
    from .tasks import STAGED  # noqa: PLC0415
    out = {}
    for cid, c in control.items():
        if not cid.startswith("consumer:"):
            continue
        name, version = cid.split(":", 1)[1].split("@")
        in_flight = db[RECEIPTS].count_documents({"consumer": name, "status": {"$in": list(IN_FLIGHT)},
                                                  "stranded": {"$ne": True}})
        held = db[STAGED].count_documents({"kind": HELD_KIND, "scope": f"{name}@{version}"})
        state = ("running" if not c.get("paused") else "held" if c.get("policy") == "hold" else
                 "draining" if in_flight else "drained")
        out[f"{name}@{version}"] = {"paused": bool(c.get("paused")), "policy": c.get("policy"),
                                    "epoch": c.get("epoch", 0), "state": state, "in_flight": in_flight,
                                    "held_outputs": held}
    return out


def _seconds(t: datetime | None, now: datetime) -> float | None:
    return round((now - _utc(t)).total_seconds(), 1) if t else None


def _revocation(db, now: datetime) -> dict:
    """T21 P3 (REQ-197): revocation lag per consumer, from the ledger `at` to applied; and its alarm. Reads only."""
    from .relay import OUTBOX  # noqa: PLC0415
    from .revocation_fanout import ALARM, CONSUMER as RF, LAG_ALARM_S, LEDGER  # noqa: PLC0415
    oldest = db[OUTBOX].find_one({"todo": RF}, {"at": 1}, sort=[("at", 1)])
    recent = sorted(r["lag_ms"][RF] for r in db[LEDGER].find({f"applied.{RF}": {"$exists": True}},
                                                             {f"lag_ms.{RF}": 1}).sort(f"applied.{RF}", -1).limit(200))

    def q(p):
        return round(recent[min(len(recent) - 1, int(p * len(recent)))] / 1000, 3) if recent else None
    alarm = db[CONTROL].find_one({"_id": ALARM}) or {}
    return {RF: {"current_lag_s": _seconds(oldest["at"], now) if oldest else 0.0,
                 "open": db[OUTBOX].count_documents({"todo": RF}), "applied_p50_s": q(0.5), "applied_p95_s": q(0.95),
                 "sample": len(recent), "alarm": {"active": bool(alarm.get("active")), "threshold_s": LAG_ALARM_S,
                                                  "fired": alarm.get("fired", 0), "cleared": alarm.get("cleared", 0)}}}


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
        "scopes": _scopes(db, control),  # T14 P3: scoped consumer pauses
        "leases": leases,
        "pending": {"entities": pending_entities, "events": pending_events,
                    "outbox_open": {c: db[OUTBOX].count_documents({"todo": c})
                                    for c in (CONSUMER, "safety_triage", "revocation_fanout")},  # T19 P2, T21 P3
                    "receipts_in_progress": {s: db[RECEIPTS].count_documents({"status": s})
                                             for s in ("claimed", "sending", "retry")},
                    "staged_outputs": db[STAGED].count_documents({})},
        "counts": {CONSUMER: _counts(db, CONSUMER)},
        "alarms": asyncio.run(_alarms(db)),
        "lag_s": {"oldest_pending_event": _seconds(oldest_pending, now),
                  "oldest_open_outbox_row": _seconds(oldest_todo["at"], now) if oldest_todo else None,
                  "commit_to_send_p50": q(0.5), "commit_to_send_p95": q(0.95), "sample": len(lags)},
        "revocation_lag": _revocation(db, now),  # T21 P3 (REQ-197)
    }


def _when(text: str) -> datetime:
    from datetime import timedelta  # noqa: PLC0415
    if text == "now":
        return _now()
    if text[:1] == "-" and text[-1:] in ("h", "d") and text[1:-1].isdigit():
        return _now() - timedelta(**{"hours" if text[-1] == "h" else "days": int(text[1:-1])})
    t = datetime.fromisoformat(text.replace("Z", "+00:00"))
    return _utc(t)


def _replay(a) -> int:
    """`ops replay`: async, with its own motor client. Refusals print a reason code and exit 3."""
    import signal  # noqa: PLC0415

    from motor.motor_asyncio import AsyncIOMotorClient  # noqa: PLC0415

    from modules.platform_config.environment import resolve_for_cli  # noqa: PLC0415

    from . import consumer, replay  # noqa: PLC0415
    from .relay import TEST_DB  # noqa: PLC0415

    env, _ = resolve_for_cli()
    name = a.db or os.environ.get("IDENTITY_DB_NAME") or os.environ["DB_NAME"]
    if (a.fake_provider or a.crash_at or a.lease_ttl) and not TEST_DB.match(name):
        print(json.dumps({"refused": "test_db_only"}))
        return 3
    hooks, seen = None, {"n": 0}
    if a.lease_ttl:
        replay.LEASE_TTL_S = a.lease_ttl
    if a.fake_provider:
        sink = Path(a.fake_provider)

        async def fake_send(to, subject, html):  # durable on disk before it returns, like a provider's effect
            with sink.open("a") as f:
                f.write(json.dumps({"receipt": consumer.SENDING.get()}) + "\n")
                f.flush()
                os.fsync(f.fileno())
        consumer.PROVIDER["send"] = fake_send
        consumer.PREVIEW_SENDS_PER_HOUR = 10**9  # the fake provider has no quota to protect
    if a.crash_at:
        def die():
            seen["n"] += 1
            if seen["n"] >= a.crash_after:
                os.kill(os.getpid(), signal.SIGKILL)
        hooks = {a.crash_at: die}

    async def go():
        client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=4)
        d = client[name]
        try:
            if a.dry_run:
                if not a.frm:
                    raise replay.Refused("bad_window")
                return await replay.plan(d, a.consumer, _when(a.frm), _when(a.to), a.operator, a.reason)
            if a.inspect:
                return await replay.inspect(d, a.inspect, a.operator)
            import socket  # noqa: PLC0415
            return await replay.apply(d, a.apply, a.operator, a.reason, f"{socket.gethostname()}:{os.getpid()}",
                                      hooks=hooks)
        finally:
            client.close()
    try:
        out = {"environment": env, **asyncio.run(go())}
    except replay.Refused as e:
        print(json.dumps({"environment": env, "refused": e.code}))
        return 3
    print(json.dumps(out, indent=1, default=str))
    return 0


def _counts(db, name: str) -> dict:
    """T14 REQ-26, per consumer:
    - offered: every row given to it (a receipt, or still open without one);
    - accepted: claimed at least once (a receipt);
    - completed: a final applied or skipped receipt;
    - rejected: failed or dead-lettered."""
    from .consumer import RECEIPTS  # noqa: PLC0415
    from .relay import OUTBOX  # noqa: PLC0415
    by = {r["_id"]: r["n"] for r in db[RECEIPTS].aggregate([{"$match": {"consumer": name}},
                                                           {"$group": {"_id": "$status", "n": {"$sum": 1}}}])}
    open_ids = [f"{name}:{o['_id']}" for o in db[OUTBOX].find({"todo": name}, {"_id": 1})]
    unclaimed = len(open_ids) - db[RECEIPTS].count_documents({"_id": {"$in": open_ids}})
    accepted = sum(by.values())
    return {"offered": accepted + unclaimed, "accepted": accepted,
            "completed": by.get("applied", 0) + by.get("skipped", 0),
            "rejected": by.get("failed", 0) + by.get("dead", 0)}


async def _alarms(db) -> dict:
    from motor.motor_asyncio import AsyncIOMotorClient  # noqa: PLC0415

    from .dlq import check  # noqa: PLC0415
    client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=1)
    try:
        out = await check(client[db.name])
        from modules.platform_storage.reconcile import status as storage_status  # noqa: PLC0415  T16 P3 alarm
        st = await storage_status(client[db.name])
        out["storage_reconcile_oldest_s"] = st["oldest_unreconciled_past_deadline_s"]
        out["storage_reconcile_overdue"] = st["alarm"]["reconcile_overdue"]  # > 1 h past its deadline
        from modules.safety.cases import CASES  # noqa: PLC0415  T20 P3a-2: the deadline watcher's escalations
        sdb = client[db.name][CASES]
        out["safety_deadlines_escalated"] = {m: await sdb.count_documents({"open": True, f"escalations.{m}": {"$ne": None}})
                                             for m in ("p50", "p80")}
        return out
    finally:
        client.close()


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
        p.add_argument("--consumer", help="T14: one consumer at a version, e.g. security_notice@v1 (not --kind)")
        if name == "pause":
            p.add_argument("--policy", choices=POLICIES, default="hold")
        p.add_argument("--operator", required=True)
        p.add_argument("--reason", required=True)
        p.add_argument("--db")
    rp = sub.add_parser("replay", help="T14: a limited replay (dry run, inspect, apply)")
    mode = rp.add_mutually_exclusive_group(required=True)
    mode.add_argument("--dry-run", action="store_true")
    mode.add_argument("--inspect", metavar="RUN_ID")
    mode.add_argument("--apply", metavar="RUN_ID")
    rp.add_argument("--consumer", default="security_notice")
    rp.add_argument("--from", dest="frm", help="ISO time, now, or -<n>h / -<n>d")
    rp.add_argument("--to", default="now")
    rp.add_argument("--operator", required=True)
    rp.add_argument("--reason", default="missed_delivery")
    rp.add_argument("--db")
    rp.add_argument("--fake-provider", help="test databases only: append one JSON line per send to this file")
    rp.add_argument("--crash-at", choices=("effect", "sent"), help="test databases only")
    rp.add_argument("--crash-after", type=int, default=1)
    rp.add_argument("--lease-ttl", type=float, help="test databases only: a short replay lease")
    rs = sub.add_parser("restrict", help="T14: set an entity's restriction watermark")
    rs.add_argument("--entity", required=True)
    rs.add_argument("--reason", required=True)
    rs.add_argument("--operator", required=True)
    rs.add_argument("--at", help="ISO time (default now)")
    rs.add_argument("--db")
    dq = sub.add_parser("dlq", help="T14: dead letters (list, show, requeue, discard)")
    dq.add_argument("action", choices=("list", "show", "requeue", "discard"))
    dq.add_argument("entry", nargs="?")
    dq.add_argument("--operator", required=True)
    dq.add_argument("--reason", required=True)
    dq.add_argument("--db")
    from modules.platform_contracts.exports import REPORTS  # noqa: PLC0415 - T15 P2
    ex = sub.add_parser("export", help="T15: a safe operator report as CSV (no route; see platform_contracts.exports)")
    ex.add_argument("report", choices=tuple(REPORTS))
    ex.add_argument("--operator", required=True)
    ex.add_argument("--reason", required=True)
    ex.add_argument("--out", help="a file inside the gitignored export directory")
    ex.add_argument("--max-rows", type=int)
    ex.add_argument("--db")
    ct = sub.add_parser("contract", help="T15: deprecate, adoption report, retire a contract version")
    ct.add_argument("action", choices=("deprecate", "adoption", "retire"))
    ct.add_argument("--type", required=True)
    ct.add_argument("--version", type=int)
    ct.add_argument("--window-days", type=int, default=14)
    ct.add_argument("--operator")
    ct.add_argument("--reason")
    ct.add_argument("--db")
    pj = sub.add_parser("projection", help="T15: rebuild a read-model projection from the outbox")
    pj.add_argument("action", choices=("rebuild",))
    pj.add_argument("--name", required=True)
    pj.add_argument("--operator", required=True)
    pj.add_argument("--reason", required=True)
    pj.add_argument("--dry-run", action="store_true")
    pj.add_argument("--db")
    ln = sub.add_parser("lineage", help="T15: producers, types, consumers, collections, adapters, release (no data)")
    ln_g = ln.add_mutually_exclusive_group()
    ln_g.add_argument("--type")
    ln_g.add_argument("--collection")
    ln.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    if a.cmd == "replay":
        return _replay(a)
    if a.cmd == "projection":
        from motor.motor_asyncio import AsyncIOMotorClient  # noqa: PLC0415
        from modules.platform_contracts import projection  # noqa: PLC0415
        from .restrictions import check_operator  # noqa: PLC0415
        check_operator(a.operator, a.reason)
        env, _ = resolve_for_cli()

        async def go():
            c = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True)
            try:
                return await projection.rebuild(c[a.db or os.environ.get("IDENTITY_DB_NAME") or os.environ["DB_NAME"]],
                                                a.name, a.operator, a.reason, dry_run=a.dry_run)
            finally:
                c.close()
        print(json.dumps({"environment": env, "rebuild": asyncio.run(go())}, indent=1, default=str))
        return 0
    if a.cmd == "lineage":  # code and registry only: no database, no data values
        from modules.platform_contracts import lineage  # noqa: PLC0415
        from modules.platform_contracts.registry import REGISTRY  # noqa: PLC0415
        if a.type and a.type not in REGISTRY:
            raise SystemExit("refused: unknown event type")
        r = lineage.report(a.type, a.collection)
        if a.collection and not r["collections"]:
            raise SystemExit("refused: unknown collection")
        print(json.dumps(r, indent=1) if a.json else lineage.render(r))
        return 0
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
        elif a.cmd == "dlq":
            from . import dlq  # noqa: PLC0415
            from .restrictions import check_operator  # noqa: PLC0415
            check_operator(a.operator, a.reason)  # every action, reads included, names an operator and a reason
            if a.action in ("show", "requeue", "discard") and not a.entry:
                raise SystemExit("refused: an entry ID is required")
            out = {"environment": env, a.action: (dlq.list_open(db) if a.action == "list" else
                                                  dlq.show(db, a.entry) if a.action == "show" else
                                                  getattr(dlq, a.action)(db, a.entry, a.operator, a.reason))}
            if a.action in ("list", "show"):
                db[CONTROL].update_one({"_id": "dlq_reads"}, {"$push": {"audit": {"$each": [
                    {"action": a.action, "entry": a.entry, "by": a.operator, "reason": a.reason, "at": _now()}],
                    "$slice": -50}}}, upsert=True)  # reads are audited too
        elif a.cmd == "contract":
            from modules.platform_contracts import versions  # noqa: PLC0415
            if a.action == "adoption":
                out = {"environment": env, "adoption": versions.adoption(db, a.type)}
            else:
                if a.version is None or a.operator is None or a.reason is None:
                    raise SystemExit("refused: --version, --operator and --reason are required")
                out = {"environment": env, a.action: (
                    versions.deprecate(db, a.type, a.version, a.operator, a.reason, a.window_days)
                    if a.action == "deprecate" else versions.retire(db, a.type, a.version, a.operator, a.reason))}
        elif a.cmd == "export":
            from modules.platform_contracts import exports  # noqa: PLC0415
            m = exports.run(db, a.report, a.operator, a.reason, out=a.out, max_rows=a.max_rows)
            out = {"environment": env, "export": m}
        elif a.cmd == "restrict":
            from .restrictions import restrict  # noqa: PLC0415
            out = {"environment": env, "restricted": restrict(db, a.entity, a.reason, a.operator,
                                                              _when(a.at) if a.at else None)}
        elif a.consumer:
            out = {"environment": env, "scope": set_scope_paused(db, a.consumer, a.cmd == "pause",
                                                                 getattr(a, "policy", "hold"), a.operator, a.reason)}
        else:
            kinds = list(KINDS) if a.kind == "all" else [a.kind]
            out = {"environment": env, "changed": set_paused(db, kinds, a.cmd == "pause", a.operator, a.reason)}
    finally:
        client.close()
    print(json.dumps(out, indent=1, default=str))
    return 0


if __name__ == "__main__":
    sys.exit(main())
