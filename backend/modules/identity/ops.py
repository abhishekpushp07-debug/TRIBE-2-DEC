"""Operator CLI for the erase runner (Tribe 18 P3b-3, CS-024): `ops identity erasure status|list|case <id>`.

    python -m modules.identity.ops erasure status --operator OPS --reason "weekly check" [--dry-run]
    python -m modules.identity.ops erasure list   --operator OPS --reason "..." [--dry-run]
    python -m modules.identity.ops erasure case <account id> --operator OPS --reason "..."

- **Output:** IDs, stages, counts and times only, never an email or a handle. The case records hold IDs and counts
  by construction (`erasure`).
- **Audit:** every call, reads included, writes one `identity_audit` row `erasure_ops:<cmd>` with the operator and
  reason. `@` in `--operator` or `--reason` is refused (`restrictions.check_operator`).
- **Environment (T18-R1):** read with `platform_config.environment.resolve_for_cli`, as the flags and events command
  lines do, so `flag_on` is what the server and worker see. A plain shell has no `APP_URL`, and without that
  reading it saw `unknown` and reported the flag off.
- **`--dry-run`:** also lists the rows due now: pending with `effective_at <= now`, or `erasing` (a resume). It
  claims nothing and runs no stage.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from . import deletion, erasure
from .security import audit

LIST_LIMIT = 50


def _iso(t):
    return t.isoformat() if isinstance(t, datetime) else t


async def due(d, now: datetime) -> list[dict]:
    flt = {"$or": [{"state": "pending", "effective_at": {"$lte": now}}, {"state": "erasing"}]}
    return [{"account_id": r["_id"], "state": r["state"], "effective_at": _iso(r.get("effective_at"))}
            async for r in d[deletion.DELETIONS].find(flt, {"state": 1, "effective_at": 1}).sort("_id", 1)
            .limit(LIST_LIMIT)]


async def status(d, now: datetime) -> dict:
    counts = {s: await d[deletion.DELETIONS].count_documents({"state": s}) for s in ("pending", "erasing", "erased")}
    counts["due_now"] = await d[deletion.DELETIONS].count_documents({"state": "pending", "effective_at": {"$lte": now}})
    return {"flag_on": await erasure.flag_on(), "deletions": counts,
            "cases_open": await d[erasure.CASES].count_documents({"closed_at": {"$exists": False}}),
            "cases_closed": await d[erasure.CASES].count_documents({"closed_at": {"$exists": True}}),
            "register": await d[erasure.REGISTER].count_documents({})}


async def cases(d) -> list[dict]:
    return [{"account_id": c["_id"], "stage": c["stage"], "opened_at": _iso(c.get("opened_at")),
             "closed_at": _iso(c.get("closed_at"))}
            async for c in d[erasure.CASES].find({}, {"stage": 1, "opened_at": 1, "closed_at": 1}).sort(
                "opened_at", -1).limit(LIST_LIMIT)]


async def case(d, account_id: str) -> dict | None:
    c = await d[erasure.CASES].find_one({"_id": account_id})
    if c is None:
        return None
    reg = await d[erasure.REGISTER].find_one({"_id": account_id}, {"erased_at": 1})
    stages = {n: {k: (_iso(v) if k == "at" else v) for k, v in rec.items()} for n, rec in (c.get("stages") or {}).items()}
    return {"account_id": c["_id"], "stage": c["stage"], "opened_at": _iso(c.get("opened_at")),
            "closed_at": _iso(c.get("closed_at")), "stages": stages,
            "erased_at": _iso(reg["erased_at"]) if reg else None}


async def run(d, cmd: str, operator: str, reason: str, account_id: str | None = None, dry_run: bool = False,
              now: datetime | None = None) -> dict:
    from modules.platform_events.restrictions import check_operator  # noqa: PLC0415
    check_operator(operator, reason)
    now = now or datetime.now(timezone.utc)
    if cmd == "case" and not account_id:
        raise SystemExit("refused: an account ID is required")
    await audit(d, f"erasure_ops:{cmd}", account_id or "-", operator=operator, reason=reason, dry_run=dry_run)
    out: dict = {"command": cmd}
    if cmd == "status":
        out["status"] = await status(d, now)
    elif cmd == "list":
        out["cases"] = await cases(d)
    else:
        out["case"] = await case(d, account_id)
    if dry_run:
        out["due"] = await due(d, now)
    return out


def main(argv=None) -> int:
    from dotenv import load_dotenv
    from motor.motor_asyncio import AsyncIOMotorClient

    from modules.platform_config.environment import resolve_for_cli

    from .accounts import db_name
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    env, _ = resolve_for_cli()  # T18-R1: the shared CLI reading, so a shell sees the flag as the server does
    ap = argparse.ArgumentParser(prog="ops identity")
    area = ap.add_subparsers(dest="area", required=True).add_parser("erasure")
    area.add_argument("cmd", choices=("status", "list", "case"))
    area.add_argument("account_id", nargs="?")
    area.add_argument("--operator", required=True)
    area.add_argument("--reason", required=True)
    area.add_argument("--dry-run", action="store_true")
    area.add_argument("--db")
    a = ap.parse_args(argv)

    async def go():
        client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True)
        try:
            return await run(client[a.db or db_name()], a.cmd, a.operator, a.reason, a.account_id, a.dry_run)
        finally:
            client.close()
    out = {"environment": env, **asyncio.run(go())}
    print(json.dumps(out, indent=1, default=str))
    return 0


if __name__ == "__main__":
    sys.exit(main())
