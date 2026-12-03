"""Provider kill switch and custody report (Tribe 7 P5, CS-234, REQ-11/REQ-12, JRN-7).

  python -m modules.integrations.ops disable --provider KEY --operator NAME --reason TEXT
  python -m modules.integrations.ops enable  --provider KEY --operator NAME --reason TEXT
  python -m modules.integrations.ops custody --provider KEY [--out FILE]
  python -m modules.integrations.ops status                  # every provider's effective state (operator only)

- **`disable`** is a Tribe 5 emergency-off on the provider's kill-switch flag. It is global, audited, and takes
  effect within about 2 s.
- **While disabled:** outbound calls get their fallback with no upstream call, webhooks answer 404, and existing
  references read as a neutral "unavailable".
- **`enable`** clears the emergency.
- **`custody`** lists what exit involves:
  - stored references (collections and counts);
  - credentials to revoke (environment variable NAMES only, with set or not set);
  - data to delete, and the account owner.
  It never contains a credential value.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from pymongo import MongoClient

from modules.platform_flags import cli as flags_cli

from modules.platform_release.common import utc_iso
from .registry import BY_KEY


def _db():
    return MongoClient(os.environ["MONGO_URL"], tz_aware=True)[os.environ.get("INTEGRATIONS_DB_NAME") or os.environ["DB_NAME"]]


def disable(db, key: str, operator: str, reason: str) -> None:
    flags_cli.emergency(db, True, operator, f"provider kill switch: {reason}", key=BY_KEY[key].kill_switch)


def enable(db, key: str, operator: str, reason: str) -> None:
    flags_cli.emergency(db, False, operator, f"provider kill switch cleared: {reason}", key=BY_KEY[key].kill_switch)


def custody(db, key: str) -> dict:
    p = BY_KEY[key]
    killed = db.flags_emergency.find_one({"target": f"key:{p.kill_switch}", "active": True}) is not None
    return {
        "provider": key, "generated_utc": utc_iso(), "purpose": p.purpose, "account_owner": p.owner, "region": p.region,
        "kill_switch": {"flag": p.kill_switch, "emergency_off": killed},
        "stored_references": [{"collection": c, "count": db[c].count_documents({"provider": key})} for c in p.stored_refs],
        "credentials_to_revoke": [{"env": n, "set": bool((os.environ.get(n) or "").strip())} for n in p.credential_env],
        "data_to_delete": p.custody, "data_sent": list(p.data_sent), "data_received": list(p.data_received),
    }


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("status")
    for name in ("disable", "enable", "custody"):
        s = sub.add_parser(name)
        s.add_argument("--provider", required=True, choices=sorted(BY_KEY))
        if name == "custody":
            s.add_argument("--out", type=Path)
        else:
            s.add_argument("--operator", required=True)
            s.add_argument("--reason", required=True)
    a = ap.parse_args(argv)
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    if a.cmd == "status":
        import asyncio

        from . import state

        async def all_status():
            return {p: await state.status(p) for p in BY_KEY}
        print(json.dumps(asyncio.run(all_status()), indent=1))
        return 0
    db = _db()
    try:
        if a.cmd == "disable":
            disable(db, a.provider, a.operator, a.reason)
        elif a.cmd == "enable":
            enable(db, a.provider, a.operator, a.reason)
        else:
            rep = json.dumps(custody(db, a.provider), indent=1)
            if a.out:
                a.out.write_text(rep + "\n")
            print(rep)
            return 0
    except flags_cli.ChangeRefused as e:
        print(f"refused: {e}", file=sys.stderr)
        return 2
    import asyncio

    from modules.platform_flags import store

    from . import state
    store.reset_cache()
    print(f"{a.provider}: {a.cmd}d; effective status: {asyncio.run(state.status(a.provider))}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
