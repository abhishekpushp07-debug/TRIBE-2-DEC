"""Flag changes, by command line only (Tribe 5 P3, REQ-12..REQ-14). Every change appends one audit entry and bumps
the epoch so every worker and instance reloads within about a second.

  python -m modules.platform_flags.cli set KEY --scope campus --match CAMPUS_A --value on --expires-in 2m \
      --operator NAME --reason TEXT
  python -m modules.platform_flags.cli emergency-off --key KEY | --risk protected  --operator NAME --reason TEXT
  python -m modules.platform_flags.cli emergency-clear --key KEY | --risk protected --operator NAME --reason TEXT
  python -m modules.platform_flags.cli list | audit [--limit N]

Overrides (account and campus scope) must expire, within 30 days at most; any rule may carry an expiry of at most
30 days. The audit collection is only ever inserted into.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import load_dotenv
from pymongo import MongoClient

from .evaluate import normalise_campus, parse_version
from .registry import BY_KEY, RISK_CLASSES
from modules.platform_schema.gate import unmet  # noqa: E402  Tribe 10 REQ-6

MAX_EXPIRY = timedelta(days=30)
SCOPES = ("account", "campus", "app_version", "environment")
OVERRIDE_SCOPES = ("account", "campus")
DURATION = re.compile(r"^(\d+)([smhd])$")


class ChangeRefused(ValueError):
    pass


def _db():
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    return MongoClient(os.environ["MONGO_URL"], tz_aware=True)[os.environ.get("FLAGS_DB_NAME") or os.environ["DB_NAME"]]


def _now():
    return datetime.now(timezone.utc)


def parse_expiry(text: str | None, now: datetime) -> datetime | None:
    if not text:
        return None
    m = DURATION.match(text)
    if not m:
        raise ChangeRefused("expiry must look like 90s, 10m, 2h or 7d")
    delta = timedelta(**{{"s": "seconds", "m": "minutes", "h": "hours", "d": "days"}[m[2]]: int(m[1])})
    if delta <= timedelta(0) or delta > MAX_EXPIRY:
        raise ChangeRefused("expiry must be within 30 days")
    return now + delta


def _match(scope: str, match: str) -> str:
    if scope == "campus":
        v = normalise_campus(match)
    elif scope == "app_version":
        v = match if parse_version(match) else None
    elif scope == "environment":
        v = match if match in ("preview", "production") else None
    else:
        v = match.strip() or None
    if v is None:
        raise ChangeRefused(f"invalid {scope} match")
    return v


def _audit_and_bump(db, entry: dict) -> None:
    db.flags_audit.insert_one(entry)  # append-only: the only write this collection ever receives
    db.flags_meta.update_one({"_id": "epoch"}, {"$inc": {"n": 1}}, upsert=True)


def set_rule(db, key, scope, match, value: bool, operator, reason, expires_in=None, now=None) -> dict:
    now = now or _now()
    if key not in BY_KEY:
        raise ChangeRefused(f"unknown key {key!r}")
    if BY_KEY[key].risk == "safety":
        raise ChangeRefused("the safety class is never switched off (AR DR SF40)")
    if scope not in SCOPES:
        raise ChangeRefused(f"unknown scope {scope!r}")
    if value and (missing := unmet(db, key)):  # Tribe 10 REQ-6: only turning ON waits; off and emergency never do
        raise ChangeRefused(f"{key} needs migrations completed here first: {', '.join(missing)}")
    if not operator or not reason:
        raise ChangeRefused("operator and reason are required")
    match = _match(scope, match)
    expires_at = parse_expiry(expires_in, now)
    if scope in OVERRIDE_SCOPES and expires_at is None:
        raise ChangeRefused("account and campus overrides must expire (within 30 days)")
    prev = db.flags_rules.find_one({"key": key, "scope": scope, "match": match,
                                    "$or": [{"expires_at": None}, {"expires_at": {"$gt": now}}]}, sort=[("created_at", -1)])
    doc = {"key": key, "scope": scope, "match": match, "value": bool(value), "created_at": now,
           "expires_at": expires_at, "operator": operator, "reason": reason}
    db.flags_rules.insert_one(dict(doc))
    _audit_and_bump(db, {"at": now, "action": "set", "operator": operator, "reason": reason, "key": key,
                         "scope": scope, "match": match, "old": None if prev is None else prev["value"],
                         "new": bool(value), "expires_at": expires_at})
    return doc


def _target(key, risk) -> str:
    if bool(key) == bool(risk):
        raise ChangeRefused("give exactly one of --key or --risk")
    if key and key not in BY_KEY:
        raise ChangeRefused(f"unknown key {key!r}")
    if risk and risk not in RISK_CLASSES:
        raise ChangeRefused(f"unknown risk class {risk!r}")
    if risk == "safety" or (key and BY_KEY[key].risk == "safety"):
        raise ChangeRefused("the safety class is never switched off (AR DR SF40)")
    return f"key:{key}" if key else f"risk:{risk}"


def emergency(db, active: bool, operator, reason, key=None, risk=None, now=None) -> str:
    now, target = now or _now(), _target(key, risk)
    if not operator or not reason:
        raise ChangeRefused("operator and reason are required")
    prev = db.flags_emergency.find_one({"target": target})
    db.flags_emergency.update_one({"target": target}, {"$set": {"target": target, "active": active, "at": now,
                                                                "operator": operator, "reason": reason}}, upsert=True)
    _audit_and_bump(db, {"at": now, "action": "emergency-off" if active else "emergency-clear", "operator": operator,
                         "reason": reason, "target": target, "old": bool(prev and prev.get("active")), "new": active})
    return target


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="flags")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("set")
    s.add_argument("key")
    s.add_argument("--scope", required=True, choices=SCOPES)
    s.add_argument("--match", required=True)
    s.add_argument("--value", required=True, choices=("on", "off"))
    s.add_argument("--expires-in")
    for name in ("emergency-off", "emergency-clear"):
        e = sub.add_parser(name)
        e.add_argument("--key")
        e.add_argument("--risk")
    for p in [s] + [sub.choices["emergency-off"], sub.choices["emergency-clear"]]:
        p.add_argument("--operator", required=True)
        p.add_argument("--reason", required=True)
    sub.add_parser("list")
    a = sub.add_parser("audit")
    a.add_argument("--limit", type=int, default=20)
    args = ap.parse_args(argv)
    db = _db()
    try:
        if args.cmd == "set":
            out = set_rule(db, args.key, args.scope, args.match, args.value == "on", args.operator, args.reason, args.expires_in)
        elif args.cmd in ("emergency-off", "emergency-clear"):
            out = {"target": emergency(db, args.cmd == "emergency-off", args.operator, args.reason, args.key, args.risk)}
        elif args.cmd == "list":
            out = {"rules": list(db.flags_rules.find({}, {"_id": 0})), "emergency": list(db.flags_emergency.find({}, {"_id": 0}))}
        else:
            out = list(db.flags_audit.find({}, {"_id": 0}).sort("at", -1).limit(args.limit))
    except ChangeRefused as e:
        print(f"refused: {e}", file=sys.stderr)
        return 2
    print(json.dumps(out, default=lambda o: o.isoformat() if isinstance(o, datetime) else str(o), indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
