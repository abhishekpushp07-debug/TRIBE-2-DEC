"""JRN-31 + JRN-33: raw text / email field fixture, and the runtime violation path."""
import dataclasses
import logging
import uuid

import t15a
from modules.platform_contracts import gate, registry as R


def test_forbidden_field_fixtures():
    reg = dict(R.REGISTRY)
    t = "identity.method_added"
    for f in (R.Field("note", "text", 64, False), R.Field("contact_email", "entity_id", 32, False)):
        r2 = {**reg, t: dataclasses.replace(reg[t], fields=(*reg[t].fields, f))}
        fs = gate.findings(r2, gate._code(), gate.describe(reg))
        assert any(x["code"] == "forbidden_field" and x.get("detail") == f.name for x in fs), fs


def test_runtime_violation_goes_to_dlq(caplog, capfd):
    from modules.identity import accounts
    from modules.platform_events import relay
    from modules.platform_events.producer import event_id
    dbn = t15a.harness_name()
    secret = f"tscheck-secret-{uuid.uuid4().hex[:8]}@resend.dev"
    try:
        async def go(d):
            e = f"delivered+tscheck-t15-{uuid.uuid4().hex[:8]}@resend.dev"
            acc, _ = await accounts.resolve_or_create(d, "email_otp", e, e, True)
            bad_id, good_id = event_id(), event_id()
            base = {"type": "identity.method_added", "entity_id": acc.id, "rev": 7, "at": t15a.now()}
            await d.identity_accounts.update_one({"_id": acc.id}, {
                "$set": {"tscheck_marker": "committed", "relay_fence": 0},
                "$push": {"pending_events": {"$each": [{**base, "event_id": bad_id, "email": secret},
                                                       {**base, "event_id": good_id, "rev": 8}]}}})
            fence = await relay.acquire(d, "tscheck-relay", 5)
            stats = await relay.relay_once(d, fence)
            return acc.id, bad_id, good_id, stats
        with caplog.at_level(logging.DEBUG):
            aid, bad_id, good_id, stats = t15a.run_harness(dbn, go)
        out, err = capfd.readouterr()
        d = t15a.mdb(dbn)
        assert stats["contract_violation"] == 1 and stats["moved"] >= 1, stats
        dl = d.events_dlq.find_one({"_id": f"relay:{bad_id}"})
        assert dl and dl["consumer"] == "relay" and dl["reason"] == "contract_violation"
        assert any(v.startswith("forbidden_field:email") for v in dl["violations"]), dl["violations"]
        assert secret not in str(dl) and not any(secret in r.getMessage() for r in caplog.records if not r.name.startswith("pymongo")) and secret not in out + err
        assert d.events_outbox.find_one({"_id": bad_id}) is None
        assert d.events_outbox.find_one({"_id": good_id}) is not None
        acc = d.identity_accounts.find_one({"_id": aid})
        assert acc["tscheck_marker"] == "committed" and not acc.get("pending_events")
    finally:
        t15a.drop(dbn)
