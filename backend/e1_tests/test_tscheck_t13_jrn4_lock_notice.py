"""T13 JRN-4: lock an account -> one plain bilingual notice to the main email via a fake provider; receipt
security_notice:<event_id> final status applied, attempt 1. Runs on a throwaway test database so the live preview
send budget (3/h, D-46) is not touched."""
import asyncio
import os
import re
import uuid

import t13  # noqa: F401  (loads .env)
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import MongoClient

from modules.identity import accounts, security
from modules.integrations import state as integ_state
from modules.platform_events import consumer, relay
from modules.platform_flags import store

DBN = f"tribe_harness_tscheck_{uuid.uuid4().hex[:8]}"
URL = os.environ["MONGO_URL"]


def test_lock_sends_one_plain_notice_with_applied_receipt():
    sends = []

    async def fake(to, subject, html):
        sends.append((to, subject, html))
    orig, budget = consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR
    consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = fake, 10**9
    email = f"delivered+tscheck-t13-jrn4-{uuid.uuid4().hex[:8]}@resend.dev"

    async def go():
        store.reset_cache()  # fresh flag/integration caches for this event loop (as the builder suite does)
        store._client = None
        integ_state.reset()
        c = AsyncIOMotorClient(URL, tz_aware=True)
        d = c[DBN]
        try:
            acc, _ = await accounts.resolve_or_create(d, "email_otp", email, email, True)
            res = await security.lock(d, acc.id, "compromised", "tscheck-sdet")
            fence = await relay.acquire(d, "tscheck-relay", 5)
            await relay.relay_once(d, fence)
            ev = await d.events_outbox.find_one({"entity_id": acc.id, "type": "identity.account_locked"})
            out = await consumer.consume_once(d, "tscheck-consumer")
            out2 = await consumer.consume_once(d, "tscheck-consumer")  # a replay pass sends nothing more
            rec = await d.events_receipts.find_one({"_id": f"security_notice:{ev['_id']}"})
            return acc.id, res, ev, out, out2, rec
        finally:
            c.close()
    try:
        aid, res, ev, out, out2, rec = asyncio.run(go())
    finally:
        consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = orig, budget
        MongoClient(URL).drop_database(DBN)  # our own throwaway test database only
    assert res["state"].lower() == "locked" and ev, (res, ev)
    assert len(sends) == 1, (len(sends), out, rec)
    to, subject, html = sends[0]
    assert to == email
    text = re.sub(r"<[^>]+>", "\n", html)
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    assert len(lines) == 2, lines
    assert lines[0].startswith("Your account was locked") or "locked" in lines[0].lower(), lines[0]
    assert lines[0].endswith("If this wasn't you, contact support"), lines[0]
    assert re.search(r"[\u0900-\u097F]", lines[1]) and lines[1].endswith("सहायता से संपर्क करें"), lines[1]
    assert "href" not in html and "http" not in html and not re.search(r"\d{4,}", text), "link/code in notice"
    assert rec and rec["status"] == "applied" and rec["attempt"] == 1, rec
    print("notice en:", lines[0], "| receipt", rec["_id"], rec["status"], rec["attempt"], "| passes", out, out2)
