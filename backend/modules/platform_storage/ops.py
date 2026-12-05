"""Storage operator commands (Tribe 16 P3, REQ-75). Counts only: no owner, no path, no key.

    python -m modules.platform_storage.ops status [--db NAME]
    python -m modules.platform_storage.ops reconcile --dry-run [--db NAME]
    python -m modules.platform_storage.ops reconcile --apply --operator NAME --reason TEXT [--db NAME]
    python -m modules.platform_storage.ops cost [--days 7] [--db NAME]        (P4: bytes by purpose and stage)
    python -m modules.platform_storage.ops resume --purpose P --operator NAME --reason TEXT   (P4: reads)

`--apply` runs one pass under the `storage_sweeper` lease and is audited in `storage_audit` (kind
`ops_reconcile`). The operator and reason may not contain `@`.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import socket
import sys
from datetime import datetime, timezone  # noqa: F401 (hold --until)


async def _main(a) -> int:
    from motor.motor_asyncio import AsyncIOMotorClient  # noqa: PLC0415

    from modules.platform_events import leases  # noqa: PLC0415

    from . import reconcile  # noqa: PLC0415
    client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=2)
    d = client[a.db or os.environ.get("STORAGE_DB_NAME") or os.environ["DB_NAME"]]
    try:
        from . import usage  # noqa: PLC0415
        if a.cmd == "status":
            out = await reconcile.status(d)
            ctl = {c["_id"]: {k: c.get(k) for k in ("reads_paused", "by", "paused_at", "served_last_hour",
                                                     "baseline_per_hour", "limit")}
                   async for c in d[usage.CONTROLS].find({"_id": {"$ne": "breaker"}})}
            bdoc = await d[usage.CONTROLS].find_one({"_id": "breaker"}, {"_id": 0}) or {}
            out["breaker"] = {k: bdoc.get(k) for k in ("state", "opened_at", "closed_at", "trips", "forced",
                                                       "forced_by", "forced_at")}
            out["breaker"]["state"] = out["breaker"]["state"] or "closed"
            out["alarm"]["breaker_open"] = bdoc.get("forced") == "open" or (bdoc.get("state") == "open"
                                                                            and bdoc.get("forced") != "closed")
            out["reads"] = ctl
            out["alarm"]["reads_paused"] = sorted(p for p, c in ctl.items() if c["reads_paused"])
        elif a.cmd == "cost":
            out = await usage.cost(d, a.days)
        elif a.cmd in ("assets", "holds", "cases", "hold", "release"):
            from . import disposition  # noqa: PLC0415
            if a.cmd == "hold":
                until = datetime.fromisoformat(a.until) if a.until else None
                out = {"hold": await disposition.hold(d, a.scope, a.target, a.operator, a.reason, until)}
            elif a.cmd == "release":
                out = {"hold": a.id, "released": await disposition.release(d, a.id, a.operator, a.reason)}
            else:  # ids, states, times, counts and reason codes only
                col, flt, fields = {
                    "assets": ("storage_assets", {"state": a.state} if getattr(a, "state", None) else {},
                               ("state", "purpose", "created_at", "revoked_at", "disposed_at", "disposed_reason",
                                "disposition")),
                    "holds": ("storage_holds", {}, ("scope", "created_at", "until", "released_at")),
                    "cases": ("storage_cases", {}, ("kind", "state", "asset_id", "opened_at", "cleared_at",
                                                    "cleared_by", "due_reason", "holds")),
                }[a.cmd]
                rows = [{"id": x["_id"], **{k: x.get(k) for k in fields}}
                        async for x in d[col].find(flt).sort("_id", 1).limit(a.limit)]
                out = {a.cmd: rows, "count": await d[col].count_documents(flt)}
        elif a.cmd == "breaker":
            from . import breaker  # noqa: PLC0415
            mode = "open" if a.open else "closed" if a.close else None
            out = {"breaker": await breaker.force(d, mode, a.operator, a.reason)}
        elif a.cmd == "resume":
            changed = await usage.resume(d, a.purpose, a.operator, a.reason)
            out = {"purpose": a.purpose, "resumed": changed}
        elif a.dry_run:
            out = {"dry_run": True, "plan": await reconcile.plan(d)}
        else:
            lease = await leases.grant(d, reconcile.KIND, f"{socket.gethostname()}:{os.getpid()}:ops", 30.0)
            if lease is None:
                print("refused: the storage sweeper lease is held; try again shortly", file=sys.stderr)
                return 3
            try:
                before = await reconcile.plan(d)
                stats = await reconcile.run_pass(d)
            finally:
                await leases.release(d, lease)
            await d["storage_audit"].insert_one({"at": datetime.now(timezone.utc), "kind": "ops_reconcile",
                                                 "operator": a.operator, "reason": a.reason, "stats": stats})
            out = {"applied": True, "plan": before, "stats": stats, "status": await reconcile.status(d)}
        print(json.dumps(out, indent=1, default=str))
        return 0
    finally:
        client.close()


def main(argv=None) -> int:
    from dotenv import load_dotenv  # noqa: PLC0415

    from modules.platform_config.environment import resolve_for_cli  # noqa: PLC0415
    from modules.platform_events.restrictions import check_operator  # noqa: PLC0415

    ap = argparse.ArgumentParser(prog="storage-ops")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("status").add_argument("--db")
    c = sub.add_parser("cost")
    c.add_argument("--days", type=int, default=7)
    c.add_argument("--db")
    for name in ("assets", "holds", "cases"):  # P6
        x = sub.add_parser(name)
        x.add_argument("--limit", type=int, default=50)
        x.add_argument("--db")
        if name == "assets":
            x.add_argument("--state")
    h = sub.add_parser("hold")
    h.add_argument("--scope", choices=("asset", "owner", "purpose"), required=True)
    h.add_argument("--target", required=True)
    h.add_argument("--until")
    h.add_argument("--operator", required=True)
    h.add_argument("--reason", required=True)
    h.add_argument("--db")
    rl = sub.add_parser("release")
    rl.add_argument("--id", required=True)
    rl.add_argument("--operator", required=True)
    rl.add_argument("--reason", required=True)
    rl.add_argument("--db")
    br = sub.add_parser("breaker")  # P5: force open or closed for an incident; --auto hands it back
    bm = br.add_mutually_exclusive_group(required=True)
    bm.add_argument("--open", action="store_true")
    bm.add_argument("--close", action="store_true")
    bm.add_argument("--auto", action="store_true")
    br.add_argument("--operator", required=True)
    br.add_argument("--reason", required=True)
    br.add_argument("--db")
    rs = sub.add_parser("resume")
    rs.add_argument("--purpose", required=True)
    rs.add_argument("--operator", required=True)
    rs.add_argument("--reason", required=True)
    rs.add_argument("--db")
    r = sub.add_parser("reconcile")
    mode = r.add_mutually_exclusive_group(required=True)
    mode.add_argument("--dry-run", action="store_true")
    mode.add_argument("--apply", action="store_true")
    r.add_argument("--operator", default="")
    r.add_argument("--reason", default="")
    r.add_argument("--db")
    a = ap.parse_args(argv)
    load_dotenv(os.path.join(os.path.dirname(__file__), "..", "..", ".env"))
    resolve_for_cli()
    if (a.cmd == "reconcile" and a.apply) or a.cmd in ("resume", "breaker", "hold", "release"):
        check_operator(a.operator, a.reason)
    return asyncio.run(_main(a))


if __name__ == "__main__":
    sys.exit(main())
