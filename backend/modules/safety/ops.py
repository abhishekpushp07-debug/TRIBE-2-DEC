"""Safety operations (Tribe 19 P2, CS-134; REQ-136). Command line only:

    python -m modules.safety.ops queues --operator <name> --reason "<why>"

For each queue (L, S0, S1, S2, S3) it prints the open count, the age of the oldest open case in seconds, the count
due within 1 h and the count past due: counts only, no IDs of people and never a note. Every accepted call, reads
included, writes one `identity_audit` row `safety_ops:<cmd>` with the operator and reason, as the identity ops do. A
call without an operator and a reason of at least 8 characters is refused (exit 2) before anything is read or written. The same
numbers come from `cases.queues`, which P3a exposes to staff.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
from pathlib import Path

from . import cases


class Refused(Exception):
    pass


async def run(d, cmd: str, operator: str, reason: str) -> dict:
    from modules.identity.security import audit  # noqa: PLC0415 - the shared ops audit trail
    if not operator.strip() or len(reason.strip()) < 8:
        raise Refused("operator and a reason (8+ characters) are required")
    await audit(d, f"safety_ops:{cmd}", "-", operator=operator, reason=reason, dry_run=False)
    return {"queues": await cases.queues(d)}


def main(argv=None) -> int:
    from dotenv import load_dotenv  # noqa: PLC0415
    from motor.motor_asyncio import AsyncIOMotorClient  # noqa: PLC0415

    from modules.identity.accounts import db_name  # noqa: PLC0415
    from modules.platform_config.environment import resolve_for_cli  # noqa: PLC0415
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    env, _ = resolve_for_cli()
    ap = argparse.ArgumentParser(prog="ops safety")
    ap.add_argument("cmd", choices=("queues",))
    ap.add_argument("--operator", required=True)
    ap.add_argument("--reason", required=True)
    ap.add_argument("--db")
    a = ap.parse_args(argv)

    async def go():
        client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True)
        try:
            return await run(client[a.db or db_name()], a.cmd, a.operator, a.reason)
        finally:
            client.close()
    try:
        out = {"environment": env, **asyncio.run(go())}
    except Refused as e:
        print(json.dumps({"refused": str(e)}))
        return 2
    print(json.dumps(out, indent=1, default=str))
    return 0


if __name__ == "__main__":
    sys.exit(main())
