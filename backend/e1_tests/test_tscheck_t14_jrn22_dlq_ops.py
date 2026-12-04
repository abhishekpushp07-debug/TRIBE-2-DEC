"""T14 JRN-22: ops dlq list/show/requeue/discard need --operator/--reason, refuse '@', are audited; requeue refusals
restricted/final_receipt/discarded/not_open; requeue gives a fresh 5-call budget; discarded cannot be re-run."""
import t14c

OP = t14c.OP


def dq(dbn, *a, op=OP):
    return t14c.ops_rc("dlq", *a, *op, "--db", dbn)


def test_dlq_ops():
    dbn = t14c.harness_name()
    d = t14c.mdb(dbn)
    try:
        prov = t14c.Provider(fail=True)

        async def setup(md):
            accs = await t14c.lock_accounts(md, 4)
            await t14c.relay_all(md)
            await t14c.drive_to_dead(md, prov)
            return accs
        accs = t14c.run_harness(dbn, setup)
        assert prov.calls == 4 * 5, prov.calls  # 5 real calls each, then the DLQ
        ids = sorted(e["_id"] for e in d.events_dlq.find({"entity_id": {"$in": accs}, "state": "open"}))
        assert len(ids) == 4, ids
        a, b, c, e = ids

        # operator/reason required; '@' refused
        rc, _, err = t14c.ops_rc("dlq", "list", "--db", dbn)
        assert rc == 2 and "--operator" in err, (rc, err)
        rc, _, err = dq(dbn, "list", op=["--operator", "x@y.com", "--reason", "r"])
        assert rc != 0 and "address" in err, (rc, err)
        rc, _, err = dq(dbn, "requeue", a, op=["--operator", "op", "--reason", "a@b"])
        assert rc != 0 and d.events_dlq.find_one({"_id": a})["state"] == "open"

        rc, out, err = dq(dbn, "list")
        assert rc == 0 and {x["_id"] for x in out["list"]} >= set(ids), (out, err)
        rc, out, _ = dq(dbn, "show", a)
        assert rc == 0 and out["show"]["_id"] == a and "@" not in str(out)
        reads = d.events_control.find_one({"_id": "dlq_reads"})["audit"]
        assert {r["action"] for r in reads} == {"list", "show"} and all(r["by"] == "tscheck-sdet" for r in reads)

        # requeue -> fresh budget of 5: exactly 5 more real calls before dead again
        rc, out, _ = dq(dbn, "requeue", a)
        assert out["requeue"] == {"requeued": a}, out
        r = d.events_receipts.find_one({"_id": a})
        assert r["status"] == "retry" and r["budget_base"] == 5, r
        assert d.events_dlq.find_one({"_id": a})["audit"][-1]["action"] == "requeue"
        prov2 = t14c.Provider(fail=True)
        t14c.run_harness(dbn, lambda md: t14c.drive_to_dead(md, prov2))
        assert prov2.calls == 5 and d.events_receipts.find_one({"_id": a})["status"] == "dead", prov2.calls
        # not_open (requeued entry, never reopened)
        rc, out, _ = dq(dbn, "requeue", a)
        assert out["requeue"] == {"refused": "not_open"}, out

        # restricted
        rc, _, err = t14c.ops_rc("restrict", "--entity", d.events_dlq.find_one({"_id": b})["entity_id"],
                                 "--reason", "compromised", "--operator", "tscheck-sdet", "--db", dbn)
        if rc != 0:  # reason codes vary; take the first allowed
            from modules.platform_events.restrictions import REASONS
            rc, _, err = t14c.ops_rc("restrict", "--entity", d.events_dlq.find_one({"_id": b})["entity_id"],
                                     "--reason", REASONS[0], "--operator", "tscheck-sdet", "--db", dbn)
        assert rc == 0, err
        rc, out, _ = dq(dbn, "requeue", b)
        assert out["requeue"] == {"refused": "restricted"}, out

        # final_receipt
        d.events_receipts.update_one({"_id": c}, {"$set": {"status": "applied"}})
        rc, out, _ = dq(dbn, "requeue", c)
        assert out["requeue"] == {"refused": "final_receipt"}, out

        # discard -> discarded; requeue and replay can't re-run
        rc, out, _ = dq(dbn, "discard", e)
        assert out["discard"] == {"discarded": e}, out
        assert d.events_receipts.find_one({"_id": e})["status"] == "skipped"
        assert d.events_dlq.find_one({"_id": e})["audit"][-1]["action"] == "discard"
        rc, out, _ = dq(dbn, "requeue", e)
        assert out["requeue"] == {"refused": "discarded"}, out
        ev_e = d.events_dlq.find_one({"_id": e})["event_id"]
        rc, plan, err = t14c.ops_rc("replay", "--dry-run", "--from=-1d", *OP[:2], "--db", dbn)
        assert rc == 0, (plan, err)
        run = d.events_replays.find_one({"_id": plan["_id"]}) if "events_replays" in d.list_collection_names() else None
        rows = run["rows"] if run else [x for c_ in d.list_collection_names() if "repl" in c_
                                        for x in (d[c_].find_one({"_id": plan["_id"]}) or {}).get("rows", [])]
        row = [x for x in rows if x["event_id"] == ev_e]
        assert row and row[0]["plan"] == "already_applied", row
        print("JRN-22", {"first_calls": prov.calls, "after_requeue_calls": prov2.calls, "plan_counts": plan.get("counts")})
    finally:
        t14c.drop(dbn)
