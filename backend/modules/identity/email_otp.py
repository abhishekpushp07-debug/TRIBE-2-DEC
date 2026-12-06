"""Email one-time code (Tribe 8 P2, REQ-7..REQ-10, REQ-21).

- **Code:** 6 digits from `secrets`, valid for 10 minutes.
- **Storage:** only HMAC-SHA256(`IDENTITY_OTP_PEPPER`, email + code) is stored. The code itself is never stored,
  logged or returned.
- **Sending:** through the Tribe 7 outbound client, as provider `emergent.email`, using Emergent-managed email
  (Resend). The body comes from a fixed server-side template, and the recipient is the requested address; callers
  never supply subject or HTML (G4).
- **Limits (REQ-8):** the person gets a neutral refusal with a retry time after any of these:
  - more than 5 requests per email per hour;
  - more than 300 requests per network address per hour (the right-most trusted hop; a high ceiling, so one campus
    behind a NAT can sign in: Tribe 11 R1, REQ-15);
  - more than 5 wrong codes.
- **Same answer for everyone (REQ-9):** the response is the same whether or not an account exists.
- **When sending fails (REQ-10):** the stored code is removed and the person sees "We couldn't send the code. Try
  again in a minute."
- **After a correct code:** the server issues a single-use sign-in ticket (opaque, digest stored, 10 minutes), which
  P4 exchanges for a session.
"""
from __future__ import annotations

import hashlib
import hmac
import logging
import os
import secrets
from datetime import datetime, timedelta, timezone
from html import escape

import httpx

from .accounts import canonical_email

log = logging.getLogger("identity.email_otp")
EMAIL_BASE_URL = "https://integrations.emergentagent.com"  # constant by design (playbook): survives deployment
CODE_TTL, TICKET_TTL, WINDOW = timedelta(minutes=10), timedelta(minutes=10), timedelta(hours=1)
MAX_PER_EMAIL, MAX_PER_IP, MAX_WRONG = 5, 300, 5
SEND_FAILED = "We couldn't send the code. Try again in a minute."
LIMITED = "Too many attempts. Try again later."


EXPIRED = "That code didn't work. Request a new one."


class Refused(Exception):
    def __init__(self, status: int, message: str, retry_after: int | None = None, reason: str | None = None):
        super().__init__(message)
        self.status, self.message, self.retry_after = status, message, retry_after
        self.reason = reason or {400: "code_wrong", 429: "limited", 503: "send_failed"}.get(status, "refused")


def digest(*parts: str) -> str:
    return hmac.new(os.environ["IDENTITY_OTP_PEPPER"].encode(), "\x1f".join(parts).encode(), hashlib.sha256).hexdigest()


def template(code: str, adding: bool = False, erasure: bool = False) -> tuple[str, str]:
    brand = escape(os.environ["EMAIL_FROM_NAME"])
    what = "code to add this email to your account" if adding else "sign-in code"  # T9-P3: backup email
    what = "code to delete your account" if erasure else what  # T18 P3a: purpose-bound, never a sign-in code
    subject = f"Your {brand} {what}"
    html = ('<table role="presentation" width="100%"><tr><td style="padding:24px;font-family:Arial,sans-serif">'
            f'<p>Your {brand} {what} is</p><p style="font-size:28px;letter-spacing:6px"><strong>{escape(code)}'
            '</strong></p><p>It works for 10 minutes. If you did not ask for it, you can ignore this email.</p>'
            f'<p style="font-size:12px;color:#888">Sent by {brand}. We never ask you to send this code to anyone.</p>'
            '</td></tr></table>')
    return subject, html


async def emergent_send(to: str, subject: str, html: str) -> None:
    """The real sender: Emergent-managed email. Raises on any failure; never logs the body."""
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.post(f"{EMAIL_BASE_URL}/api/v1/email/send", headers={"X-Email-Key": os.environ["EMERGENT_EMAIL_KEY"]},
                         json={"to": [to], "subject": subject, "html": html, "from_name": os.environ["EMAIL_FROM_NAME"]})
    if r.status_code >= 500:
        from modules.integrations.client import RetryableError
        raise RetryableError(f"email {r.status_code}")
    if r.status_code == 429:  # the provider is throttling: retrying within milliseconds only makes it worse
        raise RuntimeError("email 429 (provider throttled)")
    r.raise_for_status()


SENDER = {"send": emergent_send}  # tests swap in a fake sink here, and only inside tests


async def _count(d, kind: str, key: str, since: datetime) -> int:
    return await d.identity_otp_requests.count_documents({"kind": kind, "key": key, "at": {"$gte": since}})


def _ids(email: str, scope: str | None) -> tuple[str, ...]:
    """A scoped code (T9-P3: `add:<session_id>`) lives apart from the sign-in code and can't be used for sign-in."""
    return (scope, email) if scope else (email,)


async def request_code(d, raw_email: str, ip: str, scope: str | None = None) -> dict:
    email, now = canonical_email(raw_email), datetime.now(timezone.utc)
    since = now - WINDOW
    # Record first, then count, own record included. Concurrent requests can only over-refuse, never over-allow
    # (a check-then-insert let parallel requests all pass the check).
    mine = [{"kind": "email", "key": digest("rl", email), "at": now}, {"kind": "ip", "key": digest("rl", ip), "at": now}]
    ids = (await d.identity_otp_requests.insert_many(mine)).inserted_ids
    if await _count(d, "email", digest("rl", email), since) > MAX_PER_EMAIL or \
            await _count(d, "ip", digest("rl", ip), since) > MAX_PER_IP:
        await d.identity_otp_requests.delete_many({"_id": {"$in": ids}})
        raise Refused(429, LIMITED, int(WINDOW.total_seconds()))
    code = f"{secrets.randbelow(10**6):06d}"
    await d.identity_otp.replace_one({"_id": digest("otp-id", *_ids(email, scope))},
                                     {"digest": digest("otp", *_ids(email, scope), code), "expires_at": now + CODE_TTL,
                                      "wrong": 0}, upsert=True)
    erasure = bool(scope and scope.startswith("erasure:"))
    subject, html = template(code, adding=scope is not None and not erasure, erasure=erasure)
    from modules.integrations.client import call
    async def send() -> None:
        await SENDER["send"](email, subject, html)
    res = await call("emergent.email", "send_code", send, fallback=None, deadline_ms=8000)
    del code, html
    if res.outcome != "ok":
        await d.identity_otp.delete_one({"_id": digest("otp-id", *_ids(email, scope))})
        await d.identity_otp_requests.delete_one({"_id": ids[0]})  # our outage must not use up the person's 5 codes
        log.warning("code email not sent: attempt=%s error=%s", ids[0], res.outcome)  # T13-R1: no address fragment
        raise Refused(503, SEND_FAILED, 60)
    return {"status": "sent", "expires_in": int(CODE_TTL.total_seconds())}  # identical for known and unknown emails


async def verify_code(d, raw_email: str, code: str) -> dict:
    email, now = await spend_code(d, raw_email, code), datetime.now(timezone.utc)
    ticket = secrets.token_urlsafe(32)
    await d.identity_tickets.insert_one({"_id": digest("ticket", ticket), "provider": "email_otp", "subject": email,
                                         "email": email, "expires_at": now + TICKET_TTL})
    known = await d.identity_identities.find_one({"_id": f"email_otp:{email}"}) is not None or \
        await d.identity_accounts.find_one({"email": email}) is not None
    return {"status": "verified", "ticket": ticket, "needs_age_confirmation": not known}


async def spend_code(d, raw_email: str, code: str, scope: str | None = None) -> str:
    """Check and use up a code (single use, at most 5 comparisons). Returns the canonical email, or raises Refused."""
    email, now = canonical_email(raw_email), datetime.now(timezone.utc)
    oid = digest("otp-id", *_ids(email, scope))
    # Spend one of the 5 attempts atomically BEFORE comparing (REQ-8). Parallel guesses each take an attempt, so at
    # most 5 comparisons ever happen per code. A correct code also spends an attempt; it is deleted right after.
    doc = await d.identity_otp.find_one_and_update({"_id": oid, "expires_at": {"$gt": now}, "wrong": {"$lt": MAX_WRONG}},
                                                   {"$inc": {"wrong": 1}})
    if doc is None:
        left = await d.identity_otp.find_one({"_id": oid})
        if not left or left["expires_at"] < now:
            raise Refused(400, EXPIRED, reason="code_expired")
        raise Refused(429, LIMITED, int((left["expires_at"] - now).total_seconds()))
    if not (isinstance(code, str) and code.isdigit() and len(code) == 6
            and hmac.compare_digest(doc["digest"], digest("otp", *_ids(email, scope), code))):
        raise Refused(400, "That code didn't work. Check it and try again.")
    gone = await d.identity_otp.delete_one({"_id": oid, "digest": doc["digest"]})  # single use, even under races
    if gone.deleted_count != 1:
        raise Refused(400, EXPIRED, reason="code_expired")
    return email
