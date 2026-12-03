"""Flag-cohort canary with automatic halt rules (Tribe 6 P4, CS-202, REQ-11..REQ-13).

  python -m modules.platform_release.canary open --key KEY (--campus C [C ...] | --app-version V [V ...] |
         --account A [A ...]) --operator NAME --reason TEXT [--hours 24] [--max-5xx-rate 0.05]
         [--max-p95-ms 1000] [--min-requests 5]
  python -m modules.platform_release.canary status
  python -m modules.platform_release.canary close --id ID --operator NAME --reason TEXT
  python -m modules.platform_release.canary fault --key KEY --mode 5xx|off --operator NAME   (test route only)

- **Open.** A canary turns KEY on only for the named cohort, through the Tribe 5 flag tool, so it is audited. The open
  command records the start time, the cohort and the halt rules in `release_canaries`.
- **Check.** An in-process job (D-26) runs check_once every minute, on the minute. It first takes the
  `canary_checker` lease, which carries a fence.
- **Measure.** It compares the canary cohort with the rest over the last WINDOW_S seconds.
- **Halt.** A rule hit moves the canary from open to halting with a compare-and-set on the fence. The job then writes
  the cohort rules off (audit operator `canary-halt`) and sets the state to halted. A halting canary found later is
  completed, so the job can be resumed.
- **Idle.** With no open canary the check reads one collection and writes nothing.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import logging
import os
import secrets
import socket
import sys
import time
from datetime import datetime, timedelta, timezone

from pymongo import MongoClient, ReturnDocument
from pymongo.errors import DuplicateKeyError

from modules.platform_flags import cli as flags_cli
from modules.platform_flags import store
from modules.platform_flags.registry import BY_KEY

from .common import utc_iso

log = logging.getLogger("platform_release.canary")
INTERVAL_S, WINDOW_S, LEASE_S = 60, 60, 90
SCOPES = {"campus": "campus", "app_version": "app_version", "account": "account"}
DEFAULT_RULES = {"max_5xx_rate": 0.05, "margin_5xx": 0.02, "max_p95_ms": 1000.0, "p95_ratio": 2.0, "min_requests": 5,
                 "max_violations": 0}
_tasks: set = set()


class CanaryRefused(ValueError):
    pass


def _sync_db():
    return MongoClient(os.environ["MONGO_URL"], tz_aware=True)[store.db_name()]


def _p95(xs: list[float]) -> float | None:
    if not xs:
        return None
    s = sorted(xs)
    return s[max(0, int(round(0.95 * len(s))) - 1)]


def judge(rules: dict, can: dict, ctl: dict) -> str | None:
    """Return the halt reason, or None. Denial violations halt at any sample size; rates need min_requests."""
    viol = can["violations"] + ctl["violations"]
    if viol > rules["max_violations"]:
        return f"denial violations {viol} > {rules['max_violations']} (2xx served outside the cohort)"
    if can["n"] < rules["min_requests"]:
        return None
    rate = can["n5xx"] / can["n"]
    ctl_rate = ctl["n5xx"] / ctl["n"] if ctl["n"] else 0.0
    if rate > rules["max_5xx_rate"] and rate > ctl_rate + rules["margin_5xx"]:
        return f"5xx rate {rate:.2f} > {rules['max_5xx_rate']:.2f} (control {ctl_rate:.2f}, n={can['n']})"
    p, cp = _p95(can["lat_ms"]), _p95(ctl["lat_ms"])
    if p is not None and p > rules["max_p95_ms"] and (cp is None or ctl["n"] < rules["min_requests"]
                                                      or p > cp * rules["p95_ratio"]):
        return f"p95 {p:.0f} ms > {rules['max_p95_ms']:.0f} ms (control {cp if cp is None else round(cp)} ms)"
    return None


async def acquire(d, holder: str, now: datetime) -> int | None:
    try:
        doc = await d.release_leases.find_one_and_update(
            {"_id": "canary_checker", "$or": [{"lease_until": {"$lt": now}}, {"holder": holder}]},
            {"$set": {"holder": holder, "lease_until": now + timedelta(seconds=LEASE_S)}, "$inc": {"fence": 1}},
            upsert=True, return_document=ReturnDocument.AFTER)
    except DuplicateKeyError:
        return None  # another live holder
    return doc["fence"]


async def _aggregate(d, cid: str, since: datetime) -> dict:
    agg = {c: {"n": 0, "n5xx": 0, "violations": 0, "lat_ms": []} for c in ("canary", "control")}
    async for o in d.release_observations.find({"canary_id": cid, "at": {"$gte": since}}):
        a = agg.get(o.get("cohort"))
        if a is not None:
            for k in ("n", "n5xx", "violations"):
                a[k] += o.get(k, 0)
            a["lat_ms"] += o.get("lat_ms", [])
    return agg


def _write_off(c: dict, reason: str) -> int:
    sdb = _sync_db()
    for value in c["cohort"]["values"]:
        flags_cli.set_rule(sdb, c["key"], SCOPES[c["cohort"]["type"]], value, False, "canary-halt",
                           f"canary {c['_id']} halted: {reason}", expires_in="30d")
    return len(c["cohort"]["values"])


async def check_once(d, holder: str, now: datetime | None = None) -> list[dict]:
    now = now or datetime.now(timezone.utc)
    live = [c async for c in d.release_canaries.find({"state": {"$in": ["open", "halting"]}})]
    if not live:
        return []
    fence = await acquire(d, holder, now)
    if fence is None:
        return [{"skipped": "lease held elsewhere"}]
    out, loop = [], asyncio.get_running_loop()
    for c in live:
        if c["state"] == "open":
            agg = await _aggregate(d, c["_id"], max(c["opened_at"], now - timedelta(seconds=WINDOW_S)))
            reason = judge(c["halt_rules"], agg["canary"], agg["control"])
            summary = {k: {"n": v["n"], "n5xx": v["n5xx"], "violations": v["violations"], "p95_ms": _p95(v["lat_ms"])}
                       for k, v in agg.items()}
            if reason is None:
                await d.release_canaries.update_one({"_id": c["_id"], "state": "open", "fence": {"$lte": fence}},
                                                    {"$set": {"fence": fence, "checked_at": now, "last": summary}})
                out.append({"id": c["_id"], "verdict": "healthy", "last": summary})
                continue
            won = await d.release_canaries.update_one(
                {"_id": c["_id"], "state": "open", "fence": {"$lte": fence}},
                {"$set": {"state": "halting", "fence": fence, "halt_reason": reason, "halt_detected_at": now,
                          "last": summary}})
            if won.modified_count != 1:
                out.append({"id": c["_id"], "verdict": "lost the compare-and-set"})
                continue
            c["halt_reason"] = reason
        n = await loop.run_in_executor(None, _write_off, c, c["halt_reason"])  # never block the event loop
        await d.release_canaries.update_one({"_id": c["_id"], "state": "halting"},
                                            {"$set": {"state": "halted", "halted_at": datetime.now(timezone.utc),
                                                      "off_rules": n}})
        out.append({"id": c["_id"], "verdict": "halted", "reason": c["halt_reason"]})
    return out


async def job() -> None:
    holder = f"{socket.gethostname()}:{os.getpid()}:{secrets.token_hex(3)}"
    while True:
        await asyncio.sleep(INTERVAL_S - (time.time() % INTERVAL_S))  # on the minute
        try:
            for r in await check_once(store.db(), holder):
                if r.get("verdict") == "halted":
                    log.warning("canary %s halted: %s", r["id"], r["reason"])
        except Exception as e:  # noqa: BLE001 - the next minute tries again
            log.warning("canary check failed: %s", type(e).__name__)


async def start_jobs() -> None:
    from . import observe
    for coro in (job(), observe.flusher()):
        t = asyncio.create_task(coro)
        _tasks.add(t)
        t.add_done_callback(_tasks.discard)


# ------------------------------------------------------------------------------------------------ operator commands
def open_canary(sdb, key, cohort_type, values, operator, reason, hours=24, rules=None, now=None, measured=None) -> str:
    now = now or datetime.now(timezone.utc)
    if key not in BY_KEY:
        raise CanaryRefused(f"unknown key {key!r}")
    if BY_KEY[key].risk == "safety":
        raise CanaryRefused("the safety class is never canaried or switched (AR DR SF40)")
    if measured is None:
        import server  # the real route table: a canary nobody measures could never halt
        from .observe import measured_keys
        measured = measured_keys(server.app)
    if key not in measured:
        raise CanaryRefused(f"{key} has no measured route: build the pocket's guarded router with "
                            "route_class=observe.CanaryRoute so the halt rules can see it")
    if cohort_type not in SCOPES or not values:
        raise CanaryRefused("a canary needs a cohort: --campus, --app-version or --account with values")
    if not (operator and reason):
        raise CanaryRefused("operator and reason are required")
    if not 1 <= hours <= 24 * 30:
        raise CanaryRefused("hours must be 1..720 (overrides expire within 30 days)")
    if sdb.release_canaries.find_one({"key": key, "state": {"$in": ["open", "halting"]}}):
        raise CanaryRefused(f"a canary for {key} is already open")
    values = sorted({flags_cli._match(SCOPES[cohort_type], v) for v in values})  # validate all before any write
    for v in values:
        flags_cli.set_rule(sdb, key, SCOPES[cohort_type], v, True, operator, f"canary open: {reason}",
                           expires_in=f"{hours}h")
    cid = f"cn_{now.strftime('%Y%m%dT%H%M%SZ')}_{secrets.token_hex(3)}"
    sdb.release_canaries.insert_one({
        "_id": cid, "key": key, "cohort": {"type": cohort_type, "values": values},
        "opened_at": now, "opened_by": operator, "reason": reason, "halt_rules": {**DEFAULT_RULES, **(rules or {})},
        "state": "open", "fence": 0})
    return cid


def close_canary(sdb, cid, operator, reason) -> None:
    c = sdb.release_canaries.find_one({"_id": cid})
    if not c:
        raise CanaryRefused("unknown canary")
    if not (operator and reason):
        raise CanaryRefused("operator and reason are required")
    if c["state"] in ("open", "halting"):
        for v in c["cohort"]["values"]:
            flags_cli.set_rule(sdb, c["key"], SCOPES[c["cohort"]["type"]], v, False, operator, f"canary closed: {reason}",
                               expires_in="30d")
    sdb.release_canaries.update_one({"_id": cid}, {"$set": {"state": "closed", "closed_at": datetime.now(timezone.utc),
                                                             "closed_by": operator}})


def set_fault(sdb, key, mode, operator) -> None:
    if key not in BY_KEY or mode not in ("5xx", "off") or not operator:
        raise CanaryRefused("fault needs a known key, --mode 5xx|off and --operator")
    sdb.release_faults.update_one({"_id": key}, {"$set": {"mode": mode, "active": mode != "off", "by": operator,
                                                          "at": datetime.now(timezone.utc)}}, upsert=True)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    o = sub.add_parser("open")
    o.add_argument("--key", required=True)
    g = o.add_mutually_exclusive_group(required=True)
    g.add_argument("--campus", nargs="+")
    g.add_argument("--app-version", nargs="+")
    g.add_argument("--account", nargs="+")
    o.add_argument("--hours", type=int, default=24)
    for name, typ in (("--max-5xx-rate", float), ("--max-p95-ms", float), ("--min-requests", int)):
        o.add_argument(name, type=typ)
    sub.add_parser("status")
    c = sub.add_parser("close")
    c.add_argument("--id", required=True)
    f = sub.add_parser("fault")
    f.add_argument("--key", required=True)
    f.add_argument("--mode", required=True)
    for p in (o, c, f):
        p.add_argument("--operator", required=True)
    for p in (o, c):
        p.add_argument("--reason", required=True)
    a = ap.parse_args(argv)
    from dotenv import load_dotenv
    from pathlib import Path
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    sdb = _sync_db()
    try:
        if a.cmd == "open":
            ctype, values = next((t, v) for t, v in (("campus", a.campus), ("app_version", a.app_version),
                                                     ("account", a.account)) if v)
            rules = {k: v for k, v in (("max_5xx_rate", a.max_5xx_rate), ("max_p95_ms", a.max_p95_ms),
                                       ("min_requests", a.min_requests)) if v is not None}
            print(open_canary(sdb, a.key, ctype, values, a.operator, a.reason, a.hours, rules))
        elif a.cmd == "close":
            close_canary(sdb, a.id, a.operator, a.reason)
            print("closed")
        elif a.cmd == "fault":
            set_fault(sdb, a.key, a.mode, a.operator)
            print(f"fault {a.mode}")
        else:
            rows = list(sdb.release_canaries.find({}, {"_id": 1, "key": 1, "cohort": 1, "state": 1, "opened_at": 1,
                                                        "halt_reason": 1, "halted_at": 1}).sort("opened_at", -1).limit(20))
            print(json.dumps(rows, default=lambda x: utc_iso(x) if isinstance(x, datetime) else str(x), indent=1))
    except (CanaryRefused, flags_cli.ChangeRefused) as e:
        print(f"refused: {e}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
