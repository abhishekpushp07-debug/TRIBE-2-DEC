"""T14 JRN-25 (Q-6): a hold pause raced at claim / commit-to-send / after-send, 10 rounds each (30 total).
0 late publishes accepted; pre-call work given back with no call; post-call work held then applied once on resume;
a second resume changes nothing; a row restricted during the pause is not reissued. Throwaway harness DB."""
import json
import subprocess

import t14c
from t13 import CWD, PY

SCOPE = "security_notice@v1"


def ops(dbn, *a):
    r = subprocess.run([PY, "-m", "modules.platform_events.ops", *a, *t14c.OP, "--db", dbn], cwd=CWD,
                       capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-300:]
    return json.loads(r.stdout) if r.stdout.strip().startswith("{") else r.stdout


def test_late_publish_races():
    from modules.platform_events import ops as eops
    dbn = t14c.harness_name()
    d = t14c.mdb(dbn)
    tally = {"claimed": [0, 0], "sending": [0, 0], "sent": [0, 0]}  # [rounds, late publishes accepted]
    try:
        for point in ("claimed", "sending", "sent"):
            for i in range(10):
                prov, fired = t14c.Provider(), {}

                def pause():
                    if not fired:
                        fired["x"] = eops.set_scope_paused(d, SCOPE, True, "hold", "tscheck-sdet", "operator_test")

                restrict_round = point == "claimed" and i == 0

                async def race(md):
                    acc = (await t14c.lock_accounts(md, 1))[0]
                    await t14c.relay_all(md)
                    out = await t14c.consume(md, prov, hooks={point: pause})
                    return acc, out
                acc, out = t14c.run_harness(dbn, race)
                assert fired, (point, out)
                rid = d.events_receipts.find_one({"entity_id": acc})["_id"]
                rec = d.events_receipts.find_one({"_id": rid})
                from modules.platform_events import tasks
                held = d[tasks.STAGED].count_documents({"task": rid})
                late_ok = rec["status"] in ("applied", "skipped", "failed")
                tally[point][1] += int(late_ok)
                if point == "sent":
                    assert prov.calls == 1 and held == 1 and rec["status"] == "sending", (out, rec["status"], held)
                else:
                    assert prov.calls == 0 and held == 0 and rec["status"] == "retry", (point, out, rec["status"])
                if restrict_round:
                    ops(dbn, "restrict", "--entity", acc)
                r1 = ops(dbn, "resume", "--consumer", SCOPE)
                after1 = d.events_receipts.find_one({"_id": rid})
                if point == "sent":
                    assert r1["scope"]["reconciled"]["reconciled"] == 1 and after1["status"] == "applied", (r1, after1["status"])
                    assert after1["attempt"] == 1 and d[tasks.STAGED].count_documents({"task": rid}) == 0
                r2 = ops(dbn, "resume", "--consumer", SCOPE)
                assert r2["scope"]["reconciled"] == {"reconciled": 0, "superseded": 0, "released": 0}, r2
                assert d.events_receipts.find_one({"_id": rid}) == after1
                # next unpaused pass: pre-call work is sent now (once); post-call work is not re-sent
                prov2 = t14c.Provider()
                # the fenced pass could not release its slot; stand in for its 30 s TTL running out (harness DB only)
                d.events_leases.update_many({"kind": "security_notice"}, {"$set": {"lease_until": t14c.now()}})
                o2 = t14c.run_harness(dbn, lambda md: t14c.consume(md, prov2))
                final = d.events_receipts.find_one({"_id": rid})
                if restrict_round:
                    assert prov2.calls == 0 and final["reason"] == "restricted", final["reason"]
                elif point == "sent":
                    assert prov2.calls == 0 and final["status"] == "applied" and final["attempt"] == 1
                else:
                    assert prov2.calls == 1 and final["status"] == "applied" and final["attempt"] == 1, (point, i, o2, {k: final.get(k) for k in ("status", "reason", "attempt", "next_at", "epoch")})
                assert d.events_receipts.count_documents({"entity_id": acc}) == 1
                tally[point][0] += 1
        assert sum(v[0] for v in tally.values()) == 30 and sum(v[1] for v in tally.values()) == 0, tally
        print("JRN-25", tally)
    finally:
        t14c.drop(dbn)
