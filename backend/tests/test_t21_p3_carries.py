"""Tribe 21 P3: the two D-101 carries (D-103).
(a) The cleanup helpers (`e1_tests/devhelp.delete_accounts`, `purge_test_accounts`) purge a synthetic account's own
    trust rows (restrictions, restriction heads, abuse signals) and its revocation entries, by its own ID only.
(b) JRN-133's closing case through the real deletion flow: the member asks for deletion (code, then request), the
    account is pending, and widening an audience and publishing an avatar each give `403 publication_not_allowed`,
    reason `identity_closing`, with nothing changed.
(D-105) The helpers' revocation drain waits for an entry the relay has claimed but not yet published (the preview
    race of 2026-12-07 07:03), so a purge never leaves a `trust.revoked` event without its ledger row.
The test database only: never the preview database. One event loop and one Mongo client per test."""
import asyncio
import contextlib
import json
import os
import threading
from datetime import UTC, datetime, timedelta
from pathlib import Path

from motor.motor_asyncio import AsyncIOMotorClient

from modules.identity import accounts
from modules.identity import routes as identity_routes
from modules.identity.tests.support import code_from
from modules.platform_events import relay
from modules.trust import revocations
from tests.test_t18_p1_blocks import member
from tests.test_t18_p1_blocks import run as run_with_deletion
from tests.test_t18_p3a_deletion import DEL
from tests.test_t19_p3a1_staff import (  # noqa: F401
    S,
    av,
    bl,
    bulk,
    de,
    ident,
    make_staff,
    prof,
    rd,
    st,
    stor,
)
from tests.test_t19_p3a2_actions import world
from tests.test_t21_p1_trust import AV
from tests.test_t21_p2_entitlement import _me, _widen

MEASURE = Path("/app/docs/evidence/tribe/phase-021/P3/measure.json")
TRUST = ("trust_restrictions", "trust_abuse_signals", "trust_restriction_heads", "trust_revocations")


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


@contextlib.contextmanager
def _workers():
    """The preview workers' relay and revocation fan-out, polling in a thread with its own loop and client."""
    from tests.test_t21_p3_revocation import fan

    stop = threading.Event()

    def loop():
        async def go():
            c = AsyncIOMotorClient(os.environ["MONGO_URL"], maxPoolSize=2)
            try:
                while not stop.is_set():
                    await fan(c[accounts.db_name()])
                    await asyncio.sleep(0.1)
            finally:
                c.close()
        asyncio.run(go())
    t = threading.Thread(target=loop, daemon=True)
    t.start()
    try:
        yield
    finally:
        stop.set()
        t.join(30)


def _trust_rows(db, acc: str) -> dict:
    return {"trust_restrictions": db.trust_restrictions.count_documents({"account": acc}),
            "trust_abuse_signals": db.trust_abuse_signals.count_documents({"account": acc}),
            "trust_restriction_heads": db.trust_restriction_heads.count_documents({"_id": acc}),
            "trust_revocations": db.trust_revocations.count_documents({"subjects": acc})}


# ---------------------------------------------------------------- D-101 carry (a): the cleanup helpers' trust purge
def test_d101_cleanup_helpers_purge_the_accounts_trust_rows_and_revocation_entries(ident, monkeypatch):  # noqa: F811
    from e1_tests import devhelp  # the shared cleanup helpers under test

    monkeypatch.setattr(relay, "OPTIONAL_ON", {"revocation_fanout"})  # the worker, flag on

    db = ident[0]
    assert accounts.db_name() == db.name and db.name.startswith("tribe_harness_")  # never the preview database
    now = datetime.now(UTC)
    a0, a1, keep = "acc_t21p3c_helper0", "acc_t21p3c_helper1", "acc_t21p3c_keep"
    for i, acc in enumerate((a0, a1)):  # synthetic accounts on a test sink address (the helpers' own rule)
        db.identity_accounts.insert_one({"_id": acc, "email": f"delivered+t21p3c-tscheck-{i}@resend.dev",
                                         "primary_identity": f"email_otp:t21p3c{i}", "created_at": now})
    for acc in (a0, a1, keep):
        db.trust_restrictions.insert_one({"_id": f"dec_t21p3c_{acc}", "account": acc, "capabilities": ["profile.edit"],
                                          "until": now + timedelta(hours=1), "lifted_at": None, "at": now})
        db.trust_abuse_signals.insert_one({"_id": f"sig_t21p3c_{acc}", "account": acc, "kind": "report_limit",
                                           "count": 3, "at": now})
        db.trust_restriction_heads.insert_one({"_id": acc, "decision": f"dec_t21p3c_{acc}",
                                               "until": now + timedelta(hours=1)})
        db.trust_revocations.insert_one({"_id": revocations.new_id(f"t21p3c:{acc}"), "cause": "hidden",
                                         "subjects": [acc], "scope": "all", "fields": [], "at": now})
    before = {acc: _trust_rows(db, acc) for acc in (a0, a1, keep)}
    with _workers():  # as on preview: the relay and the fan-out run beside the helpers
        deleted = devhelp.delete_accounts([a0])
        purged = devhelp.purge_test_accounts([a1, keep], operator="tests", reason="T21 P3 D-101 carry (a)")
    after = {acc: _trust_rows(db, acc) for acc in (a0, a1, keep)}
    accounts_left = db.identity_accounts.count_documents({"_id": {"$in": [a0, a1]}})
    dlq = db.events_dlq.count_documents({})
    purge = {k: purged[k] for k in ("candidates", "present", "matched", "deleted")}
    _measure("d101_cleanup_purge", {"helpers": ["delete_accounts", "purge_test_accounts"],
                                    "before": {"helper0": before[a0], "helper1": before[a1], "control": before[keep]},
                                    "after": {"helper0": after[a0], "helper1": after[a1], "control": after[keep]},
                                    "delete_accounts": deleted, "purge": purge, "accounts_left": accounts_left,
                                    "dlq": dlq})
    assert all(v == 1 for acc in (a0, a1, keep) for v in before[acc].values()), before
    assert deleted == 1 and purge == {"candidates": 2, "present": 1, "matched": 1, "deleted": 1}
    assert after[a0] == after[a1] == dict.fromkeys(TRUST, 0) and accounts_left == 0 and dlq == 0, (after, dlq)
    assert after[keep] == dict.fromkeys(TRUST, 1), after  # by their own IDs only: a non-account's rows stay


# ---------------------------------------------------------------- D-101 carry (b): closing via the real deletion flow
def test_d101_jrn133_closing_through_the_real_deletion_request(st):  # noqa: F811
    db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        k, kid, _, _ = await member(c, sink, "t21p3dk@example.com", "Kai")
        world(kid)
        b = await _me(c, k)
        sent = await c.post(f"{DEL}/code", headers=k)
        req = await c.post(DEL, headers=k, json={"code": code_from(sink[-1])})
        row = await d["identity_deletions"].find_one({"_id": kid}, {"state": 1})
        kw = await _widen(c, k, b["rev"])
        ka = await c.post(AV, headers=k, json={"upload_id": "upl_none", "profile_rev": b["rev"]})
        a = await _me(c, k)
        return {"code_sent": sent.status_code, "request": req.status_code, "deletion_state": (row or {}).get("state"),
                "widen": [kw.status_code, kw.json().get("code"), kw.json().get("reason")],
                "avatar": [ka.status_code, ka.json().get("code"), ka.json().get("reason")], "unchanged": a == b,
                "ledger_rows": db[revocations.LEDGER].count_documents({"subjects": kid})}

    out = run_with_deletion(go)
    _measure("d101_closing_real_flow", out)
    assert out["code_sent"] in (200, 202) and out["request"] in (200, 202) and out["deletion_state"] == "pending"
    assert out["widen"] == [403, "publication_not_allowed", "identity_closing"] == out["avatar"]
    assert out["unchanged"] and out["ledger_rows"] == 0  # refused, so nothing narrowed and no revocation entry


# ---------------------------------------------------------------- D-105 ruling 1: the 07:03 race, DLQ stays 0
def test_d105_drain_waits_for_an_entry_the_relay_publishes_after_the_purge_starts(ident, monkeypatch):  # noqa: F811
    """07:03 on preview: the relay claimed a `record`ed entry, the cleanup purged it, the relay then copied its
    event and the worker dead-lettered it as `missing_entity`. Here the purge starts inside the relay's `claimed`
    step and the copy comes 0.5 s later. The drain must wait for the publish and the fan-out, then remove it all."""
    from e1_tests import devhelp  # the shared cleanup helpers under test
    from tests.test_t21_p3_revocation import fan

    monkeypatch.setattr(relay, "OPTIONAL_ON", {"revocation_fanout"})  # the worker, flag on
    db = ident[0]
    assert accounts.db_name() == db.name and db.name.startswith("tribe_harness_")  # never the preview database
    acc = "acc_t21p3c_race"

    async def go(d):
        rid = await revocations.record(d, "t21p3c:race", revocations.entry("hidden", [acc]))
        purge = {}

        async def claimed():  # the relay holds the entry, not yet copied: the purge starts now
            purge["task"] = asyncio.create_task(devhelp._drain_revocations(d, [acc]))
            await asyncio.sleep(0.5)
        fence = await relay.acquire(d, "t21p3race", 5)
        stats = await relay.relay_once(d, fence, limit=50, hooks={"claimed": claimed})
        await relay.release(d, "t21p3race", fence)
        fanned = await fan(d)
        removed = await purge["task"]
        return rid, stats, fanned, removed

    rid, stats, fanned, removed = devhelp.run(go)
    out = {"relay_moved": stats["moved"], "relay_stale_clear": stats["stale_clear"], "fanned": fanned,
           "drain_removed": removed, "dlq": db.events_dlq.count_documents({}),
           "ledger_left": db[revocations.LEDGER].count_documents({"_id": rid}),
           "events_left": db.events_outbox.count_documents({"type": "trust.revoked"}),
           "receipts_left": db.events_receipts.count_documents({"consumer": "revocation_fanout"})}
    _measure("d105_drain_race", out)
    assert out == {"relay_moved": 1, "relay_stale_clear": 0, "fanned": {"applied": 1}, "drain_removed": 1, "dlq": 0,
                   "ledger_left": 0, "events_left": 0, "receipts_left": 0}, out
