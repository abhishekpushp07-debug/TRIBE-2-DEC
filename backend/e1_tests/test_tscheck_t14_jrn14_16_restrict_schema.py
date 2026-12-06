"""T14 JRN-14 + JRN-16: restriction watermark -> restricted in dry run / apply / live consume; unsupported v ->
schema_refused; restriction wins over schema."""
import uuid

import t14


def test_restricted_and_schema_refused(tmp_path):
    dbn = t14.harness_name()
    sink = str(tmp_path / "sends.jsonl")
    base = ["--operator", "tscheck-sdet", "--reason", "operator_test", "--db", dbn, "--fake-provider", sink]
    try:
        rows, _ = t14.build(dbn, 3)
        d = t14.mdb(dbn)
        (ra, re_), (sa, se), (ba, be) = rows
        for e in (re_, se, be):  # all three "missed"
            d.events_receipts.delete_one({"_id": f"security_notice:{e}"})
        d.events_outbox.update_many({"_id": {"$in": [se, be]}}, {"$set": {"v": 99}})
        for ent in (ra, ba):  # ba: restricted AND unsupported schema -> restricted wins
            rc, out, err = t14.ops_rc("restrict", "--entity", ent, "--reason", "operator_test",
                                      "--operator", "tscheck-sdet", "--db", dbn)
            assert rc == 0, (out, err)
        rc, dry, err = t14.ops_rc("replay", "--dry-run", "--from=-1d", *base)
        assert rc == 0, (dry, err)
        rc, ins, _ = t14.ops_rc("replay", "--inspect", dry["_id"], *base)
        bp = ins["rows_by_plan"]
        assert sorted(bp["restricted"]) == sorted([re_, be]), bp
        assert bp["schema_refused"] == [se] and bp["would_apply"] == [], bp
        rc, ap, err = t14.ops_rc("replay", "--apply", dry["_id"], *base)
        assert rc == 0 and ap["state"] == "applied", (ap, err)
        assert t14.sink_lines(sink) == []
        for e in (se,):
            r = d.events_receipts.find_one({"_id": f"security_notice:{e}"})
            assert r is None or r.get("status") != "applied", r

        # live consume: a new locked account, relayed (in todo), restricted before the consumer runs
        from modules.identity import accounts, security
        from modules.platform_events import consumer, relay
        sends = []

        async def fake(to, s, h):
            sends.append(to)

        async def stage(dd):
            em = f"delivered+tscheck-t14r-{uuid.uuid4().hex[:8]}@resend.dev"
            acc, _ = await accounts.resolve_or_create(dd, "email_otp", em, em, True)
            await security.lock(dd, acc.id, "compromised", "tscheck-sdet")
            await relay.relay_once(dd, await relay.acquire(dd, "tscheck-relay", 5))
            return acc.id
        aid = t14.run_harness(dbn, stage)
        rc, out, err = t14.ops_rc("restrict", "--entity", aid, "--reason", "operator_test",
                                  "--operator", "tscheck-sdet", "--db", dbn)
        assert rc == 0, (out, err)

        async def consume(dd):
            orig, b = consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR
            consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = fake, 10**9
            try:
                await consumer.consume_once(dd, "tscheck-consumer")
            finally:
                consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = orig, b
        t14.run_harness(dbn, consume)
        assert sends == [], sends
        ev = d.events_outbox.find_one({"entity_id": aid, "type": "identity.account_locked"})
        rec = d.events_receipts.find_one({"_id": f"security_notice:{ev['_id']}"})
        assert rec and rec["status"] == "skipped" and rec.get("reason") == "restricted", rec
        print("plans", {k: len(v) for k, v in bp.items()}, "apply", ap["results"], "live", rec["status"])
    finally:
        t14.drop(dbn)
