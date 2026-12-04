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
1. Only the attempt whose claim is current, under a live lease, may move the receipt from `claimed` to `sending`.
   That is one compare-and-set on the unique receipt, with the claim in the filter. MongoDB applies it at most once,
   so at most one process can ever be in `sending` for an event. P3: the claim is the attempt's `security_notice`
   lease `(slot, fence)`, and a claim is taken over only after that lease is no longer live.
2. The provider is called only after that move succeeds, and once (`retries=0`: no hidden resend inside the
   integration client).
3. Nothing ever moves a receipt out of `sending` back to `claimed`. A replay that finds `sending` under a lease that
   is no longer live does not call the provider: the outcome of that call is unknown. It records `failed` with reason
   `outcome_unknown` and attempt +1.
4. A `retry` comes only from a provider answer that proves nothing was sent: a 4xx, the 429 throttle, or a
   connection that never opened. A 5xx (a gateway 502/504 may follow a send), a timeout or a broken reply is
   `outcome_unknown`, never retried. The integration client's `budget` outcome is also counted that way; it comes
   only from a request's time budget, and the consumer never runs inside a request.

The provider offers no idempotency key that we can verify, so a crash between the send and the receipt is
recorded as `outcome_unknown`, not `applied`. The guarantee is at most once. Exactly once would need the provider
to confirm.

**Attempt-scoped output (P3, REQ-11):** every final or retry state is published through `tasks.publish`. It is
staged under the attempt's fence and applied only while the attempt's lease is live and its claim still holds the
receipt. A stale attempt's late result is rejected and its stage deleted at once.

**Restrictions and schema versions (Tribe 14, REQ-17/18):**
- A covered event becomes `skipped` / `restricted`. It is checked after the claim, and again just before the
  provider call.
- An event whose `v` is not in `ACCEPTS` becomes `skipped` / `schema_refused`.

**Ordering and superseded events (REQ-9):** see `docs/events/security-notice-policy.md`.
- Lock and unlock are state notices: one whose `rev` is behind the account's current `security_version` is
  `skipped` with reason `superseded`.
- Method added and removed are facts, so each is sent once.

**Privacy (Q-6):** the main email is read by `entity_id` at consume time and held only for the send. Receipts and
logs carry IDs, types, revs, states, reasons and counts only.

**Outside production:** only reserved test domains get mail; others are `skipped` with `preview_refused`, as the
sign-in sink refuses them.

**On preview only (D-46):**
- At most `PREVIEW_SENDS_PER_HOUR` receipts with a provider call go out in a rolling hour, because the provider's
  20 per hour is shared with sign-in codes. Past that the notice is `skipped` with `preview_send_budget`.
- A retried receipt counts once, at its latest call. With one worker per process, the check-then-call gap is not
  contended.
- Production has no budget.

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
import time
from datetime import datetime, timedelta, timezone
from html import escape

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from modules.identity import email_otp
from modules.identity.migrations import read as read_identity
from modules.integrations.client import call
from modules.platform_flags.guard import environment

from . import leases, restrictions, tasks
from .leases import _utc
from .relay import OUTBOX, TEST_DB

CONSUMER, RECEIPTS = "security_notice", "events_receipts"
KIND = CONSUMER  # the lease kind: leases.KINDS["security_notice"] slots
ACCEPTS = (1,)  # T14 REQ-18: event schema versions this consumer understands (an event without `v` is version 1)
FINAL = ("applied", "skipped", "failed")
LOCK_FAMILY = ("identity.account_locked", "identity.account_unlocked")  # state notices: the newest wins
CLAIM_TTL_S, MAX_ATTEMPTS, PREVIEW_SENDS_PER_HOUR = 30.0, 3, 3
TEST_DOMAINS = ("resend.dev", "example.com")  # the reserved test domains the sign-in sink accepts
NO_CALL = {"disabled", "circuit_open"}  # the integration client made no provider call: not an attempt
# Proof that nothing was sent, so a retry is safe: a 4xx answer (HTTPStatusError), the 429 throttle (RuntimeError) or a
# connection that never opened. A 5xx (RetryableError) is not proof: a gateway 502 or 504 may follow a send.
NOT_SENT = NO_CALL | {"error:RuntimeError", "error:HTTPStatusError", "error:ConnectError", "error:ConnectTimeout"}
CRASH_POINTS = ("claimed", "sending", "sent", "applied")
LINES = {  # one plain English line, then Hindi, each ending with SUPPORT; no links, no codes, no final period (D-35)
    "identity.method_added": ("A new sign-in method was added to your account",
                              "आपके खाते में साइन-इन का एक नया तरीका जोड़ा गया"),
    "identity.method_removed": ("A sign-in method was removed from your account",
                                "आपके खाते से साइन-इन का एक तरीका हटाया गया"),
    "identity.account_locked": ("Your account was locked to keep it safe",
                                "आपका खाता सुरक्षित रखने के लिए लॉक किया गया"),
    "identity.account_unlocked": ("Your account was unlocked", "आपका खाता अनलॉक किया गया"),
}
SUPPORT = ("If this wasn't you, contact support", "अगर यह आपने नहीं किया, तो सहायता से संपर्क करें")  # no link
PROVIDER = {"send": email_otp.emergent_send}  # the existing provider; tests and the CLI swap in a fake
SENDING = contextvars.ContextVar("events_receipt", default=None)  # the receipt being sent (fake providers read it)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def notice(type_: str) -> tuple[str, str]:
    en, hi = LINES[type_]
    subject = f"{os.environ['EMAIL_FROM_NAME']} security notice"
    html = (f'<p style="font-family:Arial,sans-serif">{escape(en, False)}. {escape(SUPPORT[0], False)}</p>'
            f'<p lang="hi" style="font-family:Arial,sans-serif">{escape(hi, False)}। {escape(SUPPORT[1], False)}</p>')
    return subject, html


async def has_todo(d) -> bool:
    return await d[OUTBOX].find_one({"todo": CONSUMER}, {"_id": 1}) is not None


async def _done(d, event_id: str) -> None:
    """Take this consumer off the row's todo; drop the empty array so the todo index holds open work only."""
    await d[OUTBOX].update_one({"_id": event_id, "todo": CONSUMER}, [
        {"$set": {"todo": {"$filter": {"input": "$todo", "cond": {"$ne": ["$$this", CONSUMER]}}}}},
        {"$set": {"todo": {"$cond": [{"$eq": [{"$size": "$todo"}, 0]}, "$$REMOVE", "$todo"]}}}])


async def _final(d, r: dict, lease: leases.Lease, status: str, reason: str, *, attempt: int = 0,
                 hooks: dict | None = None, **extra) -> str:
    """Publish a final state through the attempt's staged output (tasks.publish): only while my lease is live and
    the receipt is still claimed by my (slot, fence) in the state I read. A stale attempt gets `stale`."""
    ok = await tasks.publish(d, RECEIPTS, r["_id"], lease, {"status": r["status"]},
                             {"status": status, "reason": reason, "updated_at": _now(), **extra},
                             inc={"attempt": attempt})
    if not ok:
        return "stale"
    await _hook(hooks, "applied")  # between the final receipt and leaving the todo
    await _done(d, r["event_id"])
    return status


async def _claim(d, ev: dict, lease: leases.Lease, now: datetime) -> tuple[str, dict | None]:
    """Claim the receipt for my lease's (slot, fence). Another attempt's claim is taken over only once its lease is
    no longer live (P3: the claim is the lease, not a timer)."""
    rid = f"{CONSUMER}:{ev['_id']}"
    mine = {"holder": lease.holder, "lease": lease.slot, "claim": lease.fence, "updated_at": now}
    try:
        doc = {"_id": rid, "consumer": CONSUMER, "event_id": ev["_id"], "entity_id": ev["entity_id"],
               "type": ev["type"], "rev": ev["rev"], "status": "claimed", "attempt": 0, "created_at": now, **mine}
        await d[RECEIPTS].insert_one(doc)
        return "mine", doc
    except DuplicateKeyError:
        cur = await d[RECEIPTS].find_one({"_id": rid})
    if cur["status"] in FINAL:
        return "final", cur
    owner = (cur.get("lease"), cur.get("claim"))
    if cur["status"] in ("claimed", "sending") and (owner == (lease.slot, lease.fence) or (
            owner[0] and await leases.live(d, owner[0], owner[1]))):
        return "busy", None  # a live attempt (maybe this one) owns it
    if cur["status"] == "retry" and _utc(cur["next_at"]) > now:
        return "busy", None
    took = await d[RECEIPTS].find_one_and_update(  # the old claim, exactly as read, becomes mine
        {"_id": rid, "status": cur["status"], "lease": cur.get("lease"), "claim": cur.get("claim")},
        {"$set": mine}, return_document=ReturnDocument.AFTER)
    if took is None:
        return "busy", None
    if took["status"] == "sending":
        # The sender's lease ran out after it committed to the call: the outcome is unknown, and it is never sent
        # again. Published under my lease, so the old attempt's own late result is rejected by its fence.
        return "resolved", {**took, "resolution": await _final(d, took, lease, "failed", "outcome_unknown", attempt=1)}
    if took["status"] == "retry":
        took = await d[RECEIPTS].find_one_and_update({"_id": rid, "status": "retry", "lease": lease.slot,
                                                      "claim": lease.fence}, {"$set": {"status": "claimed"}},
                                                     return_document=ReturnDocument.AFTER)
        if took is None:
            return "busy", None
    return "mine", took


async def _hook(hooks, point: str) -> None:
    fn = (hooks or {}).get(point)
    if fn:
        r = fn()
        if asyncio.iscoroutine(r):
            await r


async def handle(d, ev: dict, lease: leases.Lease, *, hooks: dict | None = None) -> str:
    """Handle one outbox row under `lease`; returns the receipt's resulting state, or `busy` / `already` / `stale`."""
    now = _now()
    kind, r = await _claim(d, ev, lease, now)
    if kind == "busy":
        return "busy"
    if kind == "final":
        await _done(d, ev["_id"])
        return "already"
    if kind == "resolved":
        return r["resolution"]
    await _hook(hooks, "claimed")
    if await restrictions.covers(d, ev["entity_id"], ev["at"]):  # T14 REQ-17: never reissue a restricted event
        return await _final(d, r, lease, "skipped", "restricted", hooks=hooks)
    if ev.get("v", 1) not in ACCEPTS:  # T14 REQ-18 (after the restriction, the dry run's precedence)
        return await _final(d, r, lease, "skipped", "schema_refused", hooks=hooks)
    acc = await d.identity_accounts.find_one({"_id": ev["entity_id"]}, {"email": 1, "security_version": 1})
    acc = read_identity("identity_accounts", acc) if acc else None
    email = (acc or {}).get("email")
    if not email:
        return await _final(d, r, lease, "skipped", "no_main_email", hooks=hooks)
    if ev["type"] in LOCK_FAMILY and acc.get("security_version", 0) > ev["rev"]:
        return await _final(d, r, lease, "skipped", "superseded", hooks=hooks)
    env = environment()
    if env != "production" and email.rpartition("@")[2].lower() not in TEST_DOMAINS:
        return await _final(d, r, lease, "skipped", "preview_refused", hooks=hooks)
    if env == "preview" and await d[RECEIPTS].count_documents(  # D-46: the shared sink's budget, on preview only
            {"consumer": CONSUMER, "called_at": {"$gte": now - timedelta(hours=1)}}) >= PREVIEW_SENDS_PER_HOUR:
        return await _final(d, r, lease, "skipped", "preview_send_budget", hooks=hooks)
    if not await leases.live(d, lease.slot, lease.fence):
        return "stale"  # never commit to a send under a lease that has run out
    sending = await d[RECEIPTS].find_one_and_update(  # the one commitment to call the provider (see the docstring)
        {"_id": r["_id"], "status": "claimed", "lease": lease.slot, "claim": lease.fence},
        {"$set": {"status": "sending", "called_at": _now()}}, return_document=ReturnDocument.AFTER)
    if sending is None:
        return "busy"
    await _hook(hooks, "sending")
    if not await leases.live(d, lease.slot, lease.fence):
        return "stale"  # it ran out between the commitment and the call: no call; the next attempt resolves it
    if await restrictions.covers(d, ev["entity_id"], ev["at"]):  # restricted after the claim: no call, ever
        return await _final(d, sending, lease, "skipped", "restricted", hooks=hooks)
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
        return await _final(d, sending, lease, "applied", "sent", attempt=1, hooks=hooks, sent_at=_now())
    if res.outcome not in NOT_SENT:
        return await _final(d, sending, lease, "failed", "outcome_unknown", attempt=1, hooks=hooks)
    calls = 0 if res.outcome in NO_CALL else 1
    if sending.get("attempt", 0) + calls >= MAX_ATTEMPTS:
        return await _final(d, sending, lease, "failed", "provider_refused", attempt=calls, hooks=hooks)
    wait = 30 if calls == 0 else min(60, 2 ** (sending.get("attempt", 0) + 1))
    ok = await tasks.publish(d, RECEIPTS, r["_id"], lease, {"status": "sending"},
                             {"status": "retry", "reason": "provider_unavailable" if calls == 0 else "provider_refused",
                              "next_at": _now() + timedelta(seconds=wait), "updated_at": _now()},
                             inc={"attempt": calls})
    return "retry" if ok else "stale"


async def consume_once(d, lease: leases.Lease | str, *, limit: int = 200, ttl: float = CLAIM_TTL_S,
                       hooks: dict | None = None, stop=None) -> dict:
    """One pass under a `security_notice` lease: open rows in order per entity by rev (REQ-9). Given a holder name
    instead of a lease, it takes one for the pass and releases it after. `stop()` is checked between rows: the
    worker's heartbeat and pause (a safe point)."""
    stats: dict[str, int] = {}
    own = isinstance(lease, str)
    if own:
        lease = await leases.grant(d, KIND, lease, ttl)
        if lease is None:
            return {"no_lease": 1}
        if stop is None:  # keep my own lease alive across a long pass, as the worker does
            beat = {"t": time.monotonic()}

            async def stop():
                if time.monotonic() - beat["t"] < min(ttl, leases.MAX_TTL_S) / 3:
                    return False
                beat["t"] = time.monotonic()
                return not await leases.heartbeat(d, lease, ttl)
    try:
        await tasks.sweep(d, KIND)
        rows = d[OUTBOX].find({"todo": CONSUMER}, {"entity_id": 1, "type": 1, "rev": 1, "at": 1, "v": 1}).sort(
            [("entity_id", 1), ("rev", 1)]).limit(limit)
        async for ev in rows:
            if stop is not None and await stop():
                stats["stopped"] = 1
                break
            out = await handle(d, ev, lease, hooks=hooks)
            stats[out] = stats.get(out, 0) + 1
    finally:
        if own:
            await leases.release(d, lease)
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
