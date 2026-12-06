"""Safety operations (Tribe 19 P2, CS-134; P3a-1, CS-135; REQ-136, REQ-138). Command line only:

    python -m modules.safety.ops queues --operator <name> --reason "<why>"
    python -m modules.safety.ops staff grant  --account <id> --role moderator|lead --lanes S0,S1 --operator .. --reason ..
    python -m modules.safety.ops staff revoke --account <id> --operator .. --reason ..
    python -m modules.safety.ops staff list   --operator .. --reason ..

- `queues`: for each queue (L, S0, S1, S2, S3), the open count, the age in seconds of the oldest open case (from its
  earliest report, D-74), the count due within 1 h and the count past due. Counts only, never a note. The same
  numbers come from `cases.queues`, which `GET /api/v1/safety/queues` serves to staff.
- `staff`: the only way to change a grant (REQ-138). `--scope` defaults to `platform`; `campus` and `tribe` are
  refused until campuses exist.
- **Audit:** every accepted call, reads included, writes one IDs-only `identity_audit` row `safety_ops:<cmd>` with
  the operator and reason, as the identity ops do. A call without an operator and a reason of at least 8
  characters, or with an address in either (`restrictions.check_operator`), is refused (exit 2) before anything is
  read or written. An invalid grant (unknown role, lane, scope or account) is refused and not audited.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
from pathlib import Path

from . import cases, staff


class Refused(Exception):
    pass


async def run(d, cmd: str, operator: str, reason: str, *, sub: str | None = None, account: str | None = None,
              role: str | None = None, lanes: list[str] | None = None, scope: str = "platform") -> dict:
    from modules.identity.security import audit  # noqa: PLC0415 - the shared ops audit trail
    if not operator.strip() or len(reason.strip()) < 8 or "@" in operator or "@" in reason:
        raise Refused("operator and a reason (8+ characters, no address) are required")
    if cmd == "queues":
        out = {"queues": await cases.queues(d)}
        await audit(d, "safety_ops:queues", "-", operator=operator, reason=reason, dry_run=False)
        return out
    if sub in ("grant", "revoke") and not account:
        raise Refused("--account is required")
    try:
        if sub == "grant":
            out = {"granted": await staff.grant(d, account, role or "", lanes or [], scope)}
        elif sub == "revoke":
            out = {"revoked": await staff.revoke(d, account), "account_id": account}
            # P3a-R3: the grant goes first (no new claim can start), then every claim it held is released
            out["released_case_ids"] = await staff.release_all(d, account)
        else:
            out = {"staff": await staff.list_staff(d)}
    except staff.Refused as e:
        raise Refused(e.code) from None  # invalid: refused and not audited
    await audit(d, f"safety_ops:staff_{sub}", account or "-", operator=operator, reason=reason, dry_run=False,
                **({"role": role, "lanes": out["granted"]["lanes"]} if sub == "grant" else {}),
                **({"released_case_ids": out["released_case_ids"]} if sub == "revoke" else {}))
    return out


def main(argv=None) -> int:
    from dotenv import load_dotenv  # noqa: PLC0415
    from motor.motor_asyncio import AsyncIOMotorClient  # noqa: PLC0415

    from modules.identity.accounts import db_name  # noqa: PLC0415
    from modules.platform_config.environment import resolve_for_cli  # noqa: PLC0415
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    env, _ = resolve_for_cli()
    ap = argparse.ArgumentParser(prog="ops safety")
    ap.add_argument("cmd", choices=("queues", "staff"))
    ap.add_argument("sub", nargs="?", choices=("grant", "revoke", "list"))
    ap.add_argument("--account")
    ap.add_argument("--role")
    ap.add_argument("--lanes", default="")
    ap.add_argument("--scope", default="platform")
    ap.add_argument("--operator", required=True)
    ap.add_argument("--reason", required=True)
    ap.add_argument("--db")
    a = ap.parse_args(argv)
    if a.cmd == "staff" and not a.sub:
        print(json.dumps({"refused": "staff needs grant, revoke or list"}))
        return 2

    async def go():
        client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True)
        try:
            return await run(client[a.db or db_name()], a.cmd, a.operator, a.reason, sub=a.sub, account=a.account,
                             role=a.role, lanes=[x for x in a.lanes.split(",") if x], scope=a.scope)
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
