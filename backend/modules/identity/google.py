"""Google sign-in through Emergent-managed Google Auth (Tribe 8 P3, REQ-11, REQ-12).

- **The browser part:** the app sends the person to Emergent's auth page, which returns a one-time `session_id`.
- **The exchange (server only):** this module trades the `session_id` for the Google identity at Emergent's
  session-data endpoint, through the Tribe 7 outbound client as provider `google.signin`.
  - The app never calls that endpoint.
  - Emergent's own `session_token` in the reply is discarded, never stored or returned. Tribe issues its own opaque
    session in P4.
- **Binding:** the identity is `google:<id>`. `id` is the stable subject from the managed flow, and the address it
  returns is Google-verified, so P1 links it to an existing account by that email (REQ-3).
- **Result:** the same single-use sign-in ticket that the email path issues, for P4 to exchange.
- **Cancel or failure:** "Google sign-in didn't finish. Try again.", and nothing is written (REQ-12).
"""
from __future__ import annotations

import logging
import secrets
from datetime import datetime, timezone

import httpx

from .accounts import InvalidEmail, canonical_email
from .email_otp import TICKET_TTL, digest

log = logging.getLogger("identity.google")
SESSION_DATA_URL = "https://api.emergent.sh/auth/v1/env/oauth/session-data"  # constant by design (playbook)
NOT_FINISHED = "Google sign-in didn't finish. Try again."


class NotFinished(Exception):
    pass


async def emergent_session_data(session_id: str) -> dict:
    """The real exchange. Raises on anything but a complete identity; never logs the session id or reply."""
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.get(SESSION_DATA_URL, headers={"X-Session-ID": session_id})
    if r.status_code >= 500 or r.status_code == 429:
        from modules.integrations.client import RetryableError
        raise RetryableError(f"session-data {r.status_code}")
    if r.status_code != 200:
        raise NotFinished(f"session-data {r.status_code}")
    return r.json()


FETCH = {"session_data": emergent_session_data}  # tests swap in a fake Google here, and only inside tests


async def exchange(d, session_id: str) -> dict:
    from modules.integrations.client import call

    async def fetch() -> dict:
        return await FETCH["session_data"](session_id)
    res = await call("google.signin", "session_data", fetch, fallback=None, deadline_ms=8000)
    data = res.value if res.outcome == "ok" else None
    subject = str((data or {}).get("id") or "").strip()
    try:
        email = canonical_email(str((data or {}).get("email") or ""))
    except InvalidEmail:
        email = None
    if not subject or not email or len(subject) > 255:
        log.info("google exchange not finished: %s", res.outcome)
        raise NotFinished(NOT_FINISHED)
    ticket = secrets.token_urlsafe(32)
    await d.identity_tickets.insert_one({"_id": digest("ticket", ticket), "provider": "google", "subject": subject,
                                         "email": email, "expires_at": datetime.now(timezone.utc) + TICKET_TTL})
    known = await d.identity_identities.find_one({"_id": f"google:{subject}"}) is not None or \
        await d.identity_accounts.find_one({"email": email}) is not None
    backup = await d.identity_identities.find_one({"provider": "email_otp", "email": email})
    known = known or (backup is not None and not await d.identity_identities.find_one(  # T9 REQ-22: a backup email links
        {"account_id": backup["account_id"], "provider": "google"}))
    log.info("google exchange finished: ticket=%s", digest("ticket", ticket)[:12])  # T13-R1: no address fragment
    return {"status": "verified", "ticket": ticket, "needs_age_confirmation": not known}
