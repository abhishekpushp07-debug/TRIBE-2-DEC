"""The security-notice consumer: idempotent, with receipts (Tribe 13 P2, CS-164; REQ-6..REQ-9; D-44).

It reads outbox rows whose `todo` names it, and records one receipt per `(consumer, event_id)` in
`events_receipts`. The receipt `_id` is `"security_notice:<event_id>"`, so a second receipt cannot exist.

**Receipt states:**
- In progress: `claimed` -> `sending` -> (`retry`).
- Final: `applied` (sent), `skipped` (a policy said no; see the reason) or `failed` (see the reason).
- `attempt` counts real provider calls only (REQ-7). A kill switch or an open circuit makes no call and counts 0.
- A final receipt pulls the consumer from the row's `todo`. A crash before that pull is harmless: the replay sees
  the final receipt and only pulls.

**At most one notice per event, and why it holds (the CS-164 race):**
1. Only a holder whose claim is current may move the receipt from `claimed` to `sending`. That is one
   compare-and-set on the unique receipt, with the claim token in the filter. MongoDB applies it at most once, so
   at most one process can ever be in `sending` for an event.
2. The provider is called only after that move succeeds, and once (`retries=0`: no hidden resend inside the
   integration client).
3. Nothing ever moves a receipt out of `sending` back to `claimed`. A replay that finds `sending` with an expired
   claim does not call the provider: the outcome of that call is unknown. It records `failed` with reason
   `outcome_unknown` and attempt +1.
4. A `retry` comes only from a provider answer that proves nothing was sent: a 4xx, the 429 throttle, or a
   connection that never opened. A 5xx (a gateway 502/504 may follow a send), a timeout or a broken reply is
   `outcome_unknown`, never retried. The integration client's `budget` outcome is also counted that way; it comes
   only from a request's time budget, and the consumer never runs inside a request.

The provider offers no idempotency key that we can verify, so a crash between the send and the receipt is
recorded as `outcome_unknown`, not `applied`. The guarantee is at most once. Exactly once would need the provider
to confirm.

**Ordering and superseded events (REQ-9):** see `docs/events/security-notice-policy.md`.
- Lock and unlock are state notices: one whose `rev` is behind the account's current `security_version` is
  `skipped` with reason `superseded`.
- Method added and removed are facts, so each is sent once.

**Privacy (Q-6):** the main email is read by `entity_id` at consume time and held only for the send. Receipts and
logs carry IDs, types, revs, states, reasons and counts only.

**On preview:**
- Only reserved test domains get mail; others are `skipped` with `preview_refused`, as the sign-in sink refuses
  them.
- At most `PREVIEW_SENDS_PER_HOUR` receipts with a provider call go out in a rolling hour (a retried receipt counts
  once, at its latest call; one worker per process, so the check-then-call gap is not contended), because the provider's 20 per hour is shared
  with sign-in codes. Past that the notice is `skipped` with `preview_send_budget`.

The CLI runs one consumer pass in its own process with a fake provider, so a test can `kill -9` it at a named point
(test databases only):

    python -m modules.platform_events.consumer --db tribe_harness_w_main --holder H --fake-provider /tmp/sends.jsonl
"""
from __future__ import annotations

import argparse
import asyncio
import contextvars
import json
import os
import signal
import sys
import uuid
from datetime import datetime, timedelta, timezone
from html import escape

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from modules.identity import email_otp
from modules.identity.migrations import read as read_identity
from modules.integrations.client import call
from modules.platform_flags.guard import environment

from .relay import OUTBOX, TEST_DB, _utc

CONSUMER, RECEIPTS = "security_notice", "events_receipts"
FINAL = ("applied", "skipped", "failed")
LOCK_FAMILY = ("identity.account_locked", "identity.account_unlocked")  # state notices: the newest wins
CLAIM_TTL_S, MAX_ATTEMPTS, PREVIEW_SENDS_PER_HOUR = 30.0, 3, 3
TEST_DOMAINS = ("resend.dev", "example.com")  # the reserved test domains the sign-in sink accepts
NO_CALL = {"disabled", "circuit_open"}  # the integration client made no provider call: not an attempt
# Proof that nothing was sent, so a retry is safe: a 4xx answer (HTTPStatusError), the 429 throttle (RuntimeError) or a
# connection that never opened. A 5xx (RetryableError) is not proof: a gateway 502 or 504 may follow a send.
NOT_SENT = NO_CALL | {"error:RuntimeError", "error:HTTPStatusError", "error:ConnectError", "error:ConnectTimeout"}
CRASH_POINTS = ("claimed", "sending", "sent", "applied")
LINES = {  # one plain English line, then Hindi; no links, no codes, no final period (D-35)
    "identity.method_added": ("A new sign-in method was added to your account",
                              "आपके खाते में साइन-इन का एक नया तरीका जोड़ा गया"),
    "identity.method_removed": ("A sign-in method was removed from your account",
                                "आपके खाते से साइन-इन का एक तरीका हटाया गया"),
    "identity.account_locked": ("Your account was locked to keep it safe",
                                "आपका खाता सुरक्षित रखने के लिए लॉक किया गया"),
    "identity.account_unlocked": ("Your account was unlocked", "आपका खाता अनलॉक किया गया"),
}
PROVIDER = {"send": email_otp.emergent_send}  # the existing provider; tests and the CLI swap in a fake
SENDING = contextvars.ContextVar("events_receipt", default=None)  # the receipt being sent (fake providers read it)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def notice(type_: str) -> tuple[str, str]:
    en, hi = LINES[type_]
    subject = f"{os.environ['EMAIL_FROM_NAME']} security notice"
    html = (f'<p style="font-family:Arial,sans-serif">{escape(en)}</p>'
            f'<p lang="hi" style="font-family:Arial,sans-serif">{escape(hi)}</p>')
    return subject, html


async def has_todo(d) -> bool:
    return await d[OUTBOX].find_one({"todo": CONSUMER}, {"_id": 1}) is not None


async def _done(d, event_id: str) -> None:
    """Take this consumer off the row's todo; drop the empty array so the todo index holds open work only."""
    await d[OUTBOX].update_one({"_id": event_id, "todo": CONSUMER}, [
        {"$set": {"todo": {"$filter": {"input": "$todo", "cond": {"$ne": ["$$this", CONSUMER]}}}}},
        {"$set": {"todo": {"$cond": [{"$eq": [{"$size": "$todo"}, 0]}, "$$REMOVE", "$todo"]}}}])


async def _final(d, r: dict, status: str, reason: str, *, attempt: int = 0, hooks: dict | None = None,
                 **extra) -> str:
    """Move my receipt (matched by its claim token and current state) to a final state, then leave the todo."""
    res = await d[RECEIPTS].update_one({"_id": r["_id"], "claim": r["claim"], "status": r["status"]},
                                       {"$set": {"status": status, "reason": reason, "updated_at": _now(), **extra},
                                        "$inc": {"attempt": attempt}})
    if res.matched_count:
        await _hook(hooks, "applied")  # between the final receipt and leaving the todo
        await _done(d, r["event_id"])
        return status
    return "busy"


async def _claim(d, ev: dict, holder: str, now: datetime, ttl: float) -> tuple[str, dict | None]:
    rid, claim = f"{CONSUMER}:{ev['_id']}", uuid.uuid4().hex
    mine = {"holder": holder, "claim": claim, "claim_until": now + timedelta(seconds=ttl), "updated_at": now}
    try:
        doc = {"_id": rid, "consumer": CONSUMER, "event_id": ev["_id"], "entity_id": ev["entity_id"],
               "type": ev["type"], "rev": ev["rev"], "status": "claimed", "attempt": 0, "created_at": now, **mine}
        await d[RECEIPTS].insert_one(doc)
        return "mine", doc
    except DuplicateKeyError:
        cur = await d[RECEIPTS].find_one({"_id": rid})
    if cur["status"] in FINAL:
        return "final", cur
    live = _utc(cur["claim_until"]) > now
    if cur["status"] == "sending":
        if live:
            return "busy", None
        # The sender died after committing to the call: its outcome is unknown, and it is never sent again.
        return "resolved", {**cur, "resolution": await _final(d, cur, "failed", "outcome_unknown", attempt=1)}
    if (cur["status"] == "claimed" and live) or (cur["status"] == "retry" and _utc(cur["next_at"]) > now):
        return "busy", None
    took = await d[RECEIPTS].find_one_and_update({"_id": rid, "status": cur["status"], "claim": cur["claim"]},
                                                 {"$set": {"status": "claimed", **mine}},
                                                 return_document=ReturnDocument.AFTER)
    return ("mine", took) if took else ("busy", None)


async def _hook(hooks, point: str) -> None:
    fn = (hooks or {}).get(point)
    if fn:
        r = fn()
        if asyncio.iscoroutine(r):
            await r


async def handle(d, ev: dict, holder: str, *, ttl: float = CLAIM_TTL_S, hooks: dict | None = None) -> str:
    """Handle one outbox row; returns the receipt's resulting state, or `busy` / `already`."""
    now = _now()
    kind, r = await _claim(d, ev, holder, now, ttl)
    if kind == "busy":
        return "busy"
    if kind == "final":
        await _done(d, ev["_id"])
        return "already"
    if kind == "resolved":
        return r["resolution"]
    await _hook(hooks, "claimed")
    acc = await d.identity_accounts.find_one({"_id": ev["entity_id"]}, {"email": 1, "security_version": 1})
    acc = read_identity("identity_accounts", acc) if acc else None
    email = (acc or {}).get("email")
    if not email:
        return await _final(d, r, "skipped", "no_main_email")
    if ev["type"] in LOCK_FAMILY and acc.get("security_version", 0) > ev["rev"]:
        return await _final(d, r, "skipped", "superseded")
    preview = environment() != "production"
    if preview and email.rpartition("@")[2].lower() not in TEST_DOMAINS:
        return await _final(d, r, "skipped", "preview_refused")
    if preview and await d[RECEIPTS].count_documents(
            {"consumer": CONSUMER, "called_at": {"$gte": now - timedelta(hours=1)}}) >= PREVIEW_SENDS_PER_HOUR:
        return await _final(d, r, "skipped", "preview_send_budget")
    sending = await d[RECEIPTS].find_one_and_update(  # the one commitment to call the provider (see the docstring)
        {"_id": r["_id"], "status": "claimed", "claim": r["claim"]},
        {"$set": {"status": "sending", "called_at": _now(), "claim_until": _now() + timedelta(seconds=ttl)}},
        return_document=ReturnDocument.AFTER)
    if sending is None:
        return "busy"
    await _hook(hooks, "sending")
    subject, html = notice(ev["type"])

    async def send() -> None:
        await PROVIDER["send"](email, subject, html)
    token = SENDING.set(r["_id"])
    try:
        res = await call("emergent.email", "security_notice", send, fallback=None, deadline_ms=8000, retries=0)
    finally:
        SENDING.reset(token)
    del email, html
    if res.outcome == "ok":
        await _hook(hooks, "sent")
        return await _final(d, sending, "applied", "sent", attempt=1, hooks=hooks, sent_at=_now())
    if res.outcome not in NOT_SENT:
        return await _final(d, sending, "failed", "outcome_unknown", attempt=1)
    calls = 0 if res.outcome in NO_CALL else 1
    if sending.get("attempt", 0) + calls >= MAX_ATTEMPTS:
        return await _final(d, sending, "failed", "provider_refused", attempt=calls)
    wait = 30 if calls == 0 else min(60, 2 ** (sending.get("attempt", 0) + 1))
    res2 = await d[RECEIPTS].update_one({"_id": r["_id"], "status": "sending", "claim": r["claim"]},
                                        {"$set": {"status": "retry", "reason": "provider_unavailable" if calls == 0
                                                  else "provider_refused", "next_at": _now() + timedelta(seconds=wait),
                                                  "updated_at": _now()}, "$inc": {"attempt": calls}})
    return "retry" if res2.matched_count else "busy"


async def consume_once(d, holder: str, *, limit: int = 200, ttl: float = CLAIM_TTL_S, hooks: dict | None = None) -> dict:
    """One pass: open rows in order per entity by rev (REQ-9)."""
    stats: dict[str, int] = {}
    rows = d[OUTBOX].find({"todo": CONSUMER}, {"entity_id": 1, "type": 1, "rev": 1}).sort(
        [("entity_id", 1), ("rev", 1)]).limit(limit)
    async for ev in rows:
        out = await handle(d, ev, holder, ttl=ttl, hooks=hooks)
        stats[out] = stats.get(out, 0) + 1
    return stats


def main(argv=None) -> int:
    from pathlib import Path  # noqa: PLC0415

    from motor.motor_asyncio import AsyncIOMotorClient  # noqa: PLC0415

    ap = argparse.ArgumentParser(prog="events-consumer")
    ap.add_argument("--db", required=True)
    ap.add_argument("--holder", required=True)
    ap.add_argument("--fake-provider", required=True, help="append one JSON line per send to this file")
    ap.add_argument("--claim-ttl", type=float, default=CLAIM_TTL_S)
    ap.add_argument("--crash-at", choices=CRASH_POINTS)
    ap.add_argument("--crash-after", type=int, default=1)
    a = ap.parse_args(argv)
    if not TEST_DB.match(a.db):
        print("refused: the consumer CLI runs only on a test database")
        return 2
    sink, seen = Path(a.fake_provider), {"n": 0}

    async def fake_send(to, subject, html):  # a durable provider effect: the line is on disk before we return
        with sink.open("a") as f:
            f.write(json.dumps({"receipt": SENDING.get()}) + "\n")
            f.flush()
            os.fsync(f.fileno())
    PROVIDER["send"] = fake_send

    def die():
        seen["n"] += 1
        if seen["n"] >= a.crash_after:
            os.kill(os.getpid(), signal.SIGKILL)

    async def go():
        client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=2)
        try:
            return await consume_once(client[a.db], a.holder, ttl=a.claim_ttl,
                                      hooks={a.crash_at: die} if a.crash_at else None)
        finally:
            client.close()
    global PREVIEW_SENDS_PER_HOUR  # noqa: PLW0603 - the fake provider has no quota to protect
    PREVIEW_SENDS_PER_HOUR = 10**9
    print(json.dumps(asyncio.run(go())))
    return 0


if __name__ == "__main__":
    sys.exit(main())
