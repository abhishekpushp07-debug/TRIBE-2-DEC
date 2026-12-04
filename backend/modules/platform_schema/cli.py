"""Operator command line for the schema runner (Tribe 10, REQ-23). Preview only; elsewhere the startup runner works.

  cd /app/backend && python -m modules.platform_schema.cli status
  cd /app/backend && python -m modules.platform_schema.cli plan
  cd /app/backend && python -m modules.platform_schema.cli run [ID]
  cd /app/backend && python -m modules.platform_schema.cli verify [ID]

Output is JSON: ledger records and plans only, never document contents.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
from datetime import datetime
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

from . import ledger, runner
from .registry import SchemaRegistryError, discover


async def _verify(d, mid: str | None) -> list[dict]:
    out = []
    for m in discover():
        if mid and m.id != mid:
            continue
        rec = await ledger.get(d, m.id) or {}
        ok = rec.get("state") == "completed"
        if m.kind == "index":
            ok = ok and runner._same_index(await d[m.collection].index_information(), m) is not None
        out.append({"id": m.id, "state": rec.get("state", "unrecorded"), "verified": ok})
    return out


def main(argv=None) -> int:
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    ap = argparse.ArgumentParser(prog="schema")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("status")
    sub.add_parser("plan")
    for name in ("run", "verify"):
        sub.add_parser(name).add_argument("id", nargs="?")
    a = ap.parse_args(argv)

    async def go():
        client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=2)
        d = client[os.environ["DB_NAME"]]
        try:
            if a.cmd == "status":  # read-only: declared migrations without a record show as unrecorded
                recs = {r["_id"]: r for r in await ledger.records(d)}
                return [{"id": m.id, "kind": m.kind, "owner": m.owner, "collection": m.collection,
                         **{k: recs.get(m.id, {}).get(k) for k in ("schema_v", "attempt", "checkpoint", "counts", "notes")},
                         "state": recs.get(m.id, {}).get("state", "unrecorded")} for m in discover()]
            if a.cmd == "plan":
                return runner.plan(discover(), await ledger.records(d))
            if a.cmd == "run":
                return await runner.run(d, only=a.id)
            return await _verify(d, a.id)
        finally:
            client.close()
    try:
        out = asyncio.run(go())
    except SchemaRegistryError as e:
        print(f"refused: {e}", file=sys.stderr)
        return 2
    print(json.dumps(out, indent=1, default=lambda o: o.isoformat() if isinstance(o, datetime) else str(o)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
