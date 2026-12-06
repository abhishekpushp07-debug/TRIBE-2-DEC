"""Test-only helpers for the phase-8w web journeys (preview only). They read the backend's own modules; they never
change backend code. Codes are returned to the caller in memory and are never printed, logged or saved.

    python tools/identity.py expire <test address>   # end the address's current code now (the "expired code" case)
    python tools/identity.py account <test address>  # prints "exists" or "none"
"""
import asyncio
import os
import re
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

BACKEND = Path("/app/backend")
PY = "/root/.venv/bin/python"


def sink_code(address: str) -> str:
    """A fresh code through the backend's operator sink (tests/identity_sink.py). Stays in memory."""
    out = subprocess.run([PY, "tests/identity_sink.py", "code", address], cwd=BACKEND, capture_output=True, text=True, timeout=60)
    m = re.search(r"code: (\d{6})", out.stdout)
    if not m:
        raise RuntimeError(f"sink refused ({out.returncode}): {out.stderr.strip()[:200]}")
    return m.group(1)


async def _main(cmd: str, address: str) -> int:
    sys.path.insert(0, str(BACKEND))
    from dotenv import load_dotenv
    load_dotenv(BACKEND / ".env")
    from motor.motor_asyncio import AsyncIOMotorClient
    from modules.identity.accounts import canonical_email, db_name
    from modules.identity.email_otp import digest
    if not address.endswith("@resend.dev"):
        print("refused: test addresses only", file=sys.stderr)
        return 2
    email = canonical_email(address)
    d = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True)[db_name()]
    if cmd == "expire":
        r = await d.identity_otp.update_one({"_id": digest("otp-id", email)},
                                            {"$set": {"expires_at": datetime.now(timezone.utc) - timedelta(seconds=1)}})
        print("expired" if r.modified_count == 1 else "no-code")
    elif cmd == "account":
        print("exists" if await d.identity_accounts.find_one({"email": email}) else "none")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(_main(sys.argv[1], sys.argv[2])))
