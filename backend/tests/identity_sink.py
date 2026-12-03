"""Operator test sign-in sink for preview (Tribe 8). It lets a tester sign in to test addresses without a mailbox.

    cd /app/backend && python tests/identity_sink.py code delivered+jrn2@resend.dev
    cd /app/backend && python tests/identity_sink.py add-code delivered+jrn10@resend.dev ses_...  (T9-P3 backup email)

- **What it does:** issues a fresh sign-in code for the address through the real `request_code` path. The mail
  sender is swapped, in this process only, for a sink, and the code is printed to this terminal. Any earlier code
  for the address stops working.
- **Where the code goes:** this terminal only. It is not stored, not logged and not in any evidence; the server keeps
  only the digest, as usual.
- **Refusals:** it refuses outside preview (`APP_URL` must be a preview URL). It refuses any address that is not a
  reserved test address (`@resend.dev`, `@example.com`), so it can never be pointed at a real person.
- **Limits:** the normal rate limits apply. That is 5 codes per address per hour, so use a fresh `+label` per run.
"""
import asyncio
import re
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(BACKEND / ".env")
# The backend gets APP_URL from its supervisor; a shell may not. The app's own backend URL says the same thing.
load_dotenv(BACKEND.parent / "mobile" / ".env")
if not __import__("os").environ.get("APP_URL"):
    __import__("os").environ["APP_URL"] = __import__("os").environ.get("EXPO_PUBLIC_BACKEND_URL", "")

from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402

from modules.identity import email_otp  # noqa: E402
from modules.identity.accounts import canonical_email, db_name  # noqa: E402
from modules.platform_flags.guard import environment  # noqa: E402

TEST_DOMAINS = ("resend.dev", "example.com")


async def main(raw: str, scope: str | None = None) -> int:
    import os
    if environment() != "preview":
        print("refused: preview only", file=sys.stderr)
        return 2
    email = canonical_email(raw)
    if email.rpartition("@")[2] not in TEST_DOMAINS:
        print(f"refused: only reserved test addresses ({', '.join(TEST_DOMAINS)})", file=sys.stderr)
        return 2
    captured: list[str] = []

    async def sink(to, subject, html):
        captured.append(re.search(r"<strong>(\d{6})</strong>", html).group(1))
    email_otp.SENDER["send"] = sink
    d = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True)[db_name()]
    try:
        await email_otp.request_code(d, email, "operator-cli", scope)
    except email_otp.Refused as e:
        print(f"refused: {e.message}", file=sys.stderr)
        return 1
    print(f"code: {captured[0]}  (valid 10 minutes, this terminal only)")
    return 0


if __name__ == "__main__":
    if len(sys.argv) == 4 and sys.argv[1] == "add-code":  # T9-P3: a backup-email code bound to one session
        sys.exit(asyncio.run(main(sys.argv[2], "add:" + sys.argv[3])))
    if len(sys.argv) != 3 or sys.argv[1] != "code":
        print(__doc__)
        sys.exit(2)
    sys.exit(asyncio.run(main(sys.argv[2])))
