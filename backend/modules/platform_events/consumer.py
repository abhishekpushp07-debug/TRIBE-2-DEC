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

**Poison messages (Tribe 14 P2, REQ-21..23):**
- A semantic failure goes to `events_dlq` on its first attempt with 0 provider calls: `unknown_type`, `bad_shape`,
  or `missing_entity` (no account document).
- A transient failure is retried with capped exponential backoff (2, 4, 8, 16 s; at most 60 s), for at most
  `MAX_ATTEMPTS` real calls, then goes to the DLQ as `retries_exhausted`.
- The wait lives in the data (the outbox row's `due_at`), never in a lease. A parked receipt is `dead` (not final),
  so `ops dlq requeue` can bring it back within REQ-17 and REQ-20.
- One pass takes at most `PER_ENTITY_PER_PASS` rows of any one entity, so a poison entity can't hold up the rest.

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
from modules.identity import public as identity_public
from modules.integrations.client import call
from modules.platform_flags.guard import environment

from modules.platform_contracts import adapters, versions
from modules.platform_contracts.registry import CONSUMER_CLASSES

from . import leases, restrictions, tasks
from .leases import _utc
from .relay import OUTBOX, TEST_DB

CONSUMER, RECEIPTS = "security_notice", "events_receipts"
KIND = CONSUMER  # the lease kind: leases.KINDS["security_notice"] slots
ACCEPTS = (1,)  # T14 REQ-18: event schema versions this consumer understands (an event without `v` is version 1)
FINAL = ("applied", "skipped", "failed")
LOCK_FAMILY = ("identity.account_locked", "identity.account_unlocked")  # state notices: the newest wins
CLAIM_TTL_S, MAX_ATTEMPTS, PREVIEW_SENDS_PER_HOUR = 30.0, 5, 3  # T14 REQ-22: at most 5 real calls, then the DLQ
DLQ, PER_ENTITY_PER_PASS, SCAN_PER_PASS, BACKOFF_CAP_S = "events_dlq", 20, 2000, 60
ENTITY_CONCURRENCY = 14  # T14 Q-3 default: entities side by side (the worker derives its own from its pool)
VERSION = "v1"  # T14 P3 (REQ-27): this build's consumer version; a scoped pause names `security_notice@v1`
SCOPE, CONTROL, HELD_KIND = f"{CONSUMER}@{VERSION}", "events_control", f"{KIND}:held"
IN_FLIGHT = ("claimed", "sending")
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
    # T18 P3a (REQ-111): one notice on request, one on cancel; nothing is ever sent after the erase
    "identity.deletion_requested": ("Your account is set to be deleted. Sign in within two weeks to cancel",
                                    "आपका खाता मिटाया जाएगा। रद्द करने के लिए दो हफ़्ते के अंदर साइन इन करें"),
    "identity.deletion_cancelled": ("Deleting your account was cancelled", "आपका खाता मिटाना रद्द किया गया"),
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


def _open(now: datetime) -> dict:
    """Open rows that are due: a row waiting out a retry backoff (`due_at` in the future) is not work yet (T14)."""
    return {"todo": CONSUMER, "$or": [{"due_at": {"$exists": False}}, {"due_at": {"$lte": now}}]}


async def has_todo(d) -> bool:
    return await d[OUTBOX].find_one(_open(_now()), {"_id": 1}) is not None


async def _done(d, event_id: str) -> None:
    """Take this consumer off the row's todo; drop the empty array so the todo index holds open work only."""
    await d[OUTBOX].update_one({"_id": event_id, "todo": CONSUMER}, [
        {"$set": {"todo": {"$filter": {"input": "$todo", "cond": {"$ne": ["$$this", CONSUMER]}}}}},
        {"$set": {"todo": {"$cond": [{"$eq": [{"$size": "$todo"}, 0]}, "$$REMOVE", "$todo"]},
                  "due_at": "$$REMOVE"}}])


async def _final(d, r: dict, lease: leases.Lease, status: str, reason: str, *, attempt: int = 0,
                 hooks: dict | None = None, **extra) -> str:
    """Publish a final state through the attempt's staged output (tasks.publish): only while my lease is live and
    the receipt is still claimed by my (slot, fence) in the state I read. A stale attempt gets `stale`."""
    result = {"status": status, "reason": reason, "updated_at": _now(), **extra}
    ok = await tasks.publish(d, RECEIPTS, r["_id"], lease, _expect(r), result, inc={"attempt": attempt})
    if not ok:
        return "held" if await _hold(d, r, lease, result, {"attempt": attempt}) else "stale"
    await _hook(hooks, "applied")  # between the final receipt and leaving the todo
    await _done(d, r["event_id"])
    return status


async def _claim(d, ev: dict, lease: leases.Lease, now: datetime, epoch: int = 0) -> tuple[str, dict | None]:
    """Claim the receipt for my lease's (slot, fence). Another attempt's claim is taken over only once its lease is
    no longer live (P3: the claim is the lease, not a timer). T14 P3: the claim records my version and the scope's
    pause epoch, which every later publish of this attempt must still match."""
    rid = f"{CONSUMER}:{ev['_id']}"
    mine = {"holder": lease.holder, "lease": lease.slot, "claim": lease.fence, "updated_at": now,
            "version": VERSION, "epoch": epoch}
    try:
        doc = {"_id": rid, "consumer": CONSUMER, "event_id": ev["_id"], "entity_id": ev.get("entity_id"),
               "type": ev.get("type"), "rev": ev.get("rev"), "status": "claimed", "attempt": 0, "created_at": now,
               **mine}
        await d[RECEIPTS].insert_one(doc)
        return "mine", doc
    except DuplicateKeyError:
        cur = await d[RECEIPTS].find_one({"_id": rid})
    if cur["status"] in FINAL:
        return "final", cur
    if cur["status"] == "dead":  # parked in the DLQ: only `ops dlq requeue` brings it back
        return "dead", cur
    owner = (cur.get("lease"), cur.get("claim"))
    if cur["status"] in ("claimed", "sending") and (owner == (lease.slot, lease.fence) or (
            owner[0] and await leases.live(d, owner[0], owner[1]))):
        return "busy", None  # a live attempt (maybe this one) owns it
    if cur["status"] == "retry" and _utc(cur["next_at"]) > now:
        return "busy", None
    took = await d[RECEIPTS].find_one_and_update(  # the old claim, exactly as read, becomes mine
        {"_id": rid, "status": cur["status"], "lease": cur.get("lease"), "claim": cur.get("claim")},
        {"$set": mine, "$unset": {"stranded": ""}}, return_document=ReturnDocument.AFTER)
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
    gate = await scope_state(d)
    if gate.get("paused"):  # T14 REQ-27: a paused scope takes nothing new (hold and drain alike)
        return "paused"
    kind, r = await _claim(d, ev, lease, now, gate.get("epoch", 0))
    if kind == "busy":
        return "busy"
    if kind == "final":
        await _done(d, ev["_id"])
        return "already"
    if kind == "dead":  # a crash between parking and the DLQ entry: finish both, idempotently
        await _dlq_entry(d, r, r.get("reason", "unknown"))
        await _done(d, ev["_id"])
        return "dead_lettered"
    if kind == "resolved":
        return r["resolution"]
    await _hook(hooks, "claimed")
    cur, cls, diag = adapters.as_current(ev)  # T15 P3: the adapter runs first (REQ-43)
    await versions.note(d, f"consumer:{CONSUMER}", ev.get("type"), adapters.version_of(ev))  # T15 P6 (REQ-53)
    semantic = None if diag and ev.get("type") in LINES else _semantic(cur or ev)
    if semantic:  # T14 REQ-21: no retry and no provider call
        return await _dead(d, r, lease, semantic, hooks=hooks)
    if isinstance(ev.get("entity_id"), str) and isinstance(ev.get("at"), datetime) and await restrictions.covers(
            d, ev["entity_id"], ev["at"]):  # T14 REQ-17: never reissue a restricted event (before the schema)
        return await _final(d, r, lease, "skipped", "restricted", hooks=hooks)
    if diag or cur.get("v", 1) not in ACCEPTS:  # T14 REQ-18 / T15 REQ-45: held, with the missing adapter named
        await _dlq_entry(d, {**r, "reason": "schema_refused"}, "schema_refused", diagnosis=diag or "no_adapter")
        return await _final(d, r, lease, "skipped", "schema_refused", hooks=hooks, diagnosis=diag or "no_adapter")
    if cls not in CONSUMER_CLASSES.get(CONSUMER, ("ids_only",)):  # T15 REQ-44: a class this consumer may not act on
        return await _final(d, r, lease, "skipped", "restricted_class", hooks=hooks, data_class=cls)
    ev = cur
    if cls != "ids_only":  # recorded on the receipt, so no export discloses it (exports allow ids_only only)
        await d[RECEIPTS].update_one({"_id": r["_id"]}, {"$set": {"data_class": cls}})
    acc = await identity_public.main_email_for(d, ev["entity_id"])  # T15 REQ-48: identity's public lookup
    if acc is None:
        return await _dead(d, r, lease, "missing_entity", hooks=hooks)
    email = acc.email
    if not email:
        return await _final(d, r, lease, "skipped", "no_main_email", hooks=hooks)
    if ev["type"] in LOCK_FAMILY and acc.security_version > ev["rev"]:
        return await _final(d, r, lease, "skipped", "superseded", hooks=hooks)
    env = environment()
    if env != "production" and email.rpartition("@")[2].lower() not in TEST_DOMAINS:
        return await _final(d, r, lease, "skipped", "preview_refused", hooks=hooks)
    if env == "preview" and await d[RECEIPTS].count_documents(  # D-46: the shared sink's budget, on preview only
            {"consumer": CONSUMER, "called_at": {"$gte": now - timedelta(hours=1)}}) >= PREVIEW_SENDS_PER_HOUR:
        return await _final(d, r, lease, "skipped", "preview_send_budget", hooks=hooks)
    if not await leases.live(d, lease.slot, lease.fence):
        return await _give_back(d, r, lease)  # never commit to a send under a lease that has run out
    sending = await d[RECEIPTS].find_one_and_update(  # the one commitment to call the provider (see the docstring)
        {"_id": r["_id"], "status": "claimed", "lease": lease.slot, "claim": lease.fence, "epoch": r.get("epoch")},
        {"$set": {"status": "sending", "called_at": _now()}}, return_document=ReturnDocument.AFTER)
    if sending is None:
        return "busy"
    await _hook(hooks, "sending")
    if not await leases.live(d, lease.slot, lease.fence):
        # it ran out between the commitment and the call: no call. A hold's fence (T14 P3) gives it back at once;
        # any other loss of the lease leaves it to the next attempt, which resolves it as before (REQ-12)
        return await _give_back(d, sending, lease)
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
    used = sending.get("attempt", 0) + calls - sending.get("budget_base", 0)  # real calls since the last requeue
    if used >= MAX_ATTEMPTS:  # T14 REQ-22: the cap is reached, so it goes to the DLQ
        return await _dead(d, sending, lease, "retries_exhausted", attempt=calls, hooks=hooks)
    wait = 30 if calls == 0 else min(BACKOFF_CAP_S, 2 ** used)  # capped exponential: 2, 4, 8, 16 s
    next_at = _now() + timedelta(seconds=wait)
    result = {"status": "retry", "reason": "provider_unavailable" if calls == 0 else "provider_refused",
              "next_at": next_at, "updated_at": _now()}
    ok = await tasks.publish(d, RECEIPTS, r["_id"], lease, _expect(sending), result, inc={"attempt": calls})
    if ok:  # the wait lives in the data, not in a lease: the row is simply not due until then
        await d[OUTBOX].update_one({"_id": ev["_id"]}, {"$set": {"due_at": next_at}})
        return "retry"
    return "held" if await _hold(d, sending, lease, result, {"attempt": calls}) else "stale"


async def scope_state(d) -> dict:
    """T14 REQ-27: this version's scoped pause, `{paused, policy, epoch}` (no document: running, epoch 0). Read
    before every claim, so neither policy takes anything new once it is set. An attempt already past this read is
    stopped by the hold's fence bump (REQ-28; see `ops.set_scope_paused`); under drain it finishes."""
    return await d[CONTROL].find_one({"_id": f"consumer:{SCOPE}"}, {"paused": 1, "policy": 1, "epoch": 1}) or {}


def _expect(r: dict) -> dict:
    """A publish matches the receipt's state as I read it and the pause epoch my claim was made under."""
    return {"status": r["status"], "epoch": r.get("epoch")}


async def _give_back(d, r: dict, lease: leases.Lease) -> str:
    """My lease is gone before any provider call. If a hold took it (the receipt is marked `stranded`), the receipt
    is given back as due again: no call was made, so nothing is lost and nothing can be duplicated. Otherwise this
    is an ordinary stale attempt."""
    back = await d[RECEIPTS].update_one(
        {"_id": r["_id"], "status": r["status"], "lease": lease.slot, "claim": lease.fence, "stranded": True},
        {"$set": {"status": "retry", "next_at": _now(), "updated_at": _now()}, "$unset": {"stranded": ""}})
    return "paused" if back.modified_count else "stale"


async def _hold(d, r: dict, lease: leases.Lease, result: dict, inc: dict) -> bool:
    """T14 REQ-28: my publish was rejected. If only a hold's epoch rejected it (the receipt is still my claim, in the
    state I read), the work is kept as held output, reconciled once on resume. Otherwise it is an ordinary stale
    attempt and nothing is kept."""
    cur = await d[RECEIPTS].find_one({"_id": r["_id"]}, {"status": 1, "lease": 1, "claim": 1, "epoch": 1})
    if (cur is None or cur["status"] != r["status"] or (cur.get("lease"), cur.get("claim")) != (lease.slot, lease.fence)
            or cur.get("epoch") == r.get("epoch")):
        return False
    await d[tasks.STAGED].update_one(
        {"_id": f"{r['_id']}@held#{lease.fence}"},
        {"$setOnInsert": {"kind": HELD_KIND, "task": r["_id"], "event_id": r["event_id"], "scope": SCOPE,
                          "expect": {"status": cur["status"], "lease": cur["lease"], "claim": cur["claim"],
                                     "epoch": cur["epoch"]}, "result": result, "inc": inc, "staged_at": _now()}},
        upsert=True)
    return True


async def reconcile(d) -> dict:
    """T14 REQ-29, on resume (and at the start of any unpaused pass): apply each held output once, by compare-and-set
    on the receipt exactly as the hold left it, then give back claims a hold stranded before any call. Nothing is
    re-sent: a held output records a call that already happened; a stranded claim made none and is simply due
    again, and is re-checked against restrictions (REQ-17) and final receipts (REQ-20) like any row."""
    out = {"reconciled": 0, "superseded": 0, "released": 0}
    epoch = (await scope_state(d)).get("epoch", 0)
    if await d[tasks.STAGED].find_one({"kind": HELD_KIND}, {"_id": 1}):
        async for h in d[tasks.STAGED].find({"kind": HELD_KIND}):
            upd = {"$set": {**h["result"], "epoch": epoch}, "$unset": {"stranded": ""}}
            if any(h.get("inc", {}).values()):
                upd["$inc"] = h["inc"]
            done = await d[RECEIPTS].find_one_and_update({"_id": h["task"], **h["expect"]}, upd,
                                                         return_document=ReturnDocument.AFTER)
            if done is None:
                out["superseded"] += 1  # already reconciled, or resolved another way: never applied twice
            else:
                out["reconciled"] += 1
                st = done["status"]
                if st == "dead":
                    await _dlq_entry(d, done, done.get("reason", "unknown"))
                if st in FINAL or st == "dead":
                    await _done(d, h["event_id"])
                elif st == "retry":
                    await d[OUTBOX].update_one({"_id": h["event_id"]}, {"$set": {"due_at": done["next_at"]}})
            await d[tasks.STAGED].delete_one({"_id": h["_id"]})
    stranded = {"consumer": CONSUMER, "status": "claimed", "stranded": True}
    if await d[RECEIPTS].find_one(stranded, {"_id": 1}):
        out["released"] = (await d[RECEIPTS].update_many(stranded, {"$set": {
            "status": "retry", "next_at": _now(), "epoch": epoch}, "$unset": {"stranded": ""}})).modified_count
    return out


def _semantic(ev: dict) -> str | None:
    """A known semantic failure: it can never succeed, so it is not retried (T14 REQ-21)."""
    if ev.get("type") not in LINES:
        return "unknown_type"
    if not (isinstance(ev.get("entity_id"), str) and type(ev.get("rev")) is int and isinstance(ev.get("at"), datetime)):
        return "bad_shape"
    return None


async def _dlq_entry(d, r: dict, reason: str, diagnosis: str | None = None) -> None:
    now = _now()
    await d[DLQ].update_one({"_id": r["_id"]}, {"$setOnInsert": {
        "consumer": CONSUMER, "event_id": r["event_id"], "entity_id": r.get("entity_id"), "type": r.get("type"),
        "reason": reason, "state": "open", "at": now, "audit": [],
        **({"diagnosis": diagnosis} if diagnosis else {})},
        "$set": {"attempts": r.get("attempt", 0), "updated_at": now}}, upsert=True)


async def _dead(d, r: dict, lease: leases.Lease, reason: str, *, attempt: int = 0, hooks: dict | None = None) -> str:
    """Park the receipt as `dead` (fenced publish), then write the DLQ entry (IDs, type, reason, attempts only), then
    leave the todo. Every step is idempotent, so a crash in between is finished by the next pass."""
    result = {"status": "dead", "reason": reason, "updated_at": _now()}
    ok = await tasks.publish(d, RECEIPTS, r["_id"], lease, _expect(r), result, inc={"attempt": attempt})
    if not ok:
        return "held" if await _hold(d, r, lease, result, {"attempt": attempt}) else "stale"
    await _dlq_entry(d, {**r, "attempt": r.get("attempt", 0) + attempt}, reason)
    await _done(d, r["event_id"])
    return "dead_lettered"


async def consume_once(d, lease: leases.Lease | str, *, limit: int = 200, ttl: float = CLAIM_TTL_S,
                       hooks: dict | None = None, stop=None, concurrency: int | None = None) -> dict:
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
        if (await scope_state(d)).get("paused"):  # read after my lease was granted: see set_scope_paused
            return {"paused": 1}
        await reconcile(d)  # T14 REQ-29: held work from a late publish (reads only when there is none)
        rows = d[OUTBOX].find(_open(_now()), {"entity_id": 1, "type": 1, "rev": 1, "at": 1, "v": 1, "seq": 1,
                                              "data_class": 1}).sort(
            [("entity_id", 1), ("rev", 1)]).limit(SCAN_PER_PASS)
        groups: dict[str, list] = {}
        handled = 0
        async for ev in rows:
            g = groups.setdefault(str(ev.get("entity_id")), [])
            if len(g) >= PER_ENTITY_PER_PASS:  # T14 REQ-23: the rest of this entity waits a pass
                continue
            if handled >= limit:
                break
            g.append(ev)
            handled += 1
        # One entity at a time with hooks (tests, the crash CLI) and on preview, where D-46's send budget is a
        # count-then-send check that must not race; elsewhere ENTITY_CONCURRENCY entities side by side.
        side_by_side = 1 if hooks or environment() == "preview" else (concurrency or ENTITY_CONCURRENCY)
        gate, halted = asyncio.Semaphore(side_by_side), {"v": False}

        async def entity(evs: list) -> None:  # one entity's rows in rev order; entities side by side
            async with gate:
                for ev in evs:
                    if halted["v"] or (stop is not None and await stop()):
                        halted["v"] = True
                        return
                    out = await handle(d, ev, lease, hooks=hooks)
                    stats[out] = stats.get(out, 0) + 1
        await asyncio.gather(*(entity(g) for g in groups.values()))
        if halted["v"]:
            stats["stopped"] = 1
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
