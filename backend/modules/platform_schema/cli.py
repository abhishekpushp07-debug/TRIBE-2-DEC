"""Operator command line for the schema runner (Tribe 10, REQ-23). Preview only; elsewhere the startup runner works.

  cd /app/backend && python -m modules.platform_schema.cli status
  cd /app/backend && python -m modules.platform_schema.cli plan
  cd /app/backend && python -m modules.platform_schema.cli run [ID] [--budget-ms N]
  cd /app/backend && python -m modules.platform_schema.cli pause ID
  cd /app/backend && python -m modules.platform_schema.cli resume ID [--budget-ms N]
  cd /app/backend && python -m modules.platform_schema.cli rerun ID [--budget-ms N]
  cd /app/backend && python -m modules.platform_schema.cli verify [ID]
  cd /app/backend && python -m modules.platform_schema.cli contract ID [--window-s N]
  cd /app/backend && python -m modules.platform_schema.cli recover ID --operator NAME --reason TEXT   (T20 H2)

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
    migs = discover()
    replacer = {x.replaces: x for x in migs if x.replaces}
    for m in migs:
        if mid and m.id != mid:
            continue
        rec = await ledger.get(d, m.id) or {}
        ok = rec.get("state") == "completed"
        later = replacer.get(m.index.options.get("name")) if m.kind == "index" else None
        if later is not None and ((await ledger.get(d, later.id)) or {}).get("state") == "completed":
            # T20 P2a2-1: replaced by a later completed build, so verified as gone, not as present
            ok = ok and m.index.options["name"] not in await d[m.collection].index_information()
            out.append({"id": m.id, "state": rec.get("state", "unrecorded"), "verified": ok, "replaced_by": later.id})
            continue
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
    sub.add_parser("pause").add_argument("id")
    sub.add_parser("contract").add_argument("id")
    sub.choices["contract"].add_argument("--window-s", type=float, default=30.0)
    sub.add_parser("resume").add_argument("id")
    sub.add_parser("rerun").add_argument("id")
    sub.add_parser("recover").add_argument("id")  # T20 H2: a migration stuck at `running` after its runner died
    sub.choices["recover"].add_argument("--operator", required=True)
    sub.choices["recover"].add_argument("--reason", required=True)
    for name in ("run", "resume", "rerun"):
        sub.choices[name].add_argument("--budget-ms", type=float)
    a = ap.parse_args(argv)
    if a.cmd == "recover" and (not a.operator.strip() or not a.reason.strip() or "@" in a.operator + a.reason):
        print("refused: --operator and --reason are required and must not hold an address", file=sys.stderr)
        return 2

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
                return await runner.run(d, only=a.id, **({"budget_ms": a.budget_ms} if a.budget_ms is not None else {}))
            if a.cmd == "pause":
                return {"id": a.id, "pause_requested": await ledger.request_pause(d, a.id)}
            if a.cmd == "contract":
                from .contract import contract
                await ledger.sync(d, discover())
                return await contract(d, next(x for x in discover() if x.id == a.id), window_s=a.window_s)
            if a.cmd == "resume":
                m = next(x for x in discover() if x.id == a.id)
                return await runner.resume(d, m, **({"budget_ms": a.budget_ms} if a.budget_ms is not None else {}))
            if a.cmd == "recover":
                if not next((x for x in discover() if x.id == a.id), None):
                    return {"id": a.id, "refused": "unknown migration"}
                return await ledger.recover(d, a.id, a.operator.strip(), a.reason.strip())
            if a.cmd == "rerun":
                m = next(x for x in discover() if x.id == a.id)
                return await runner.rerun(d, m, **({"budget_ms": a.budget_ms} if a.budget_ms is not None else {}))
            return await _verify(d, a.id)
        finally:
            client.close()
    try:
        out = asyncio.run(go())
    except SchemaRegistryError as e:
        print(f"refused: {e}", file=sys.stderr)
        return 2
    print(json.dumps(out, indent=1, default=lambda o: o.isoformat() if isinstance(o, datetime) else str(o)))
    return 1 if isinstance(out, dict) and out.get("refused") else 0


if __name__ == "__main__":
    sys.exit(main())
