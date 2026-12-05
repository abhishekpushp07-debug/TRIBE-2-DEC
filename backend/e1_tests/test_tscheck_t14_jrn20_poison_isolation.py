"""T14 JRN-20 / Q-3: one entity repeating poison events during a surge of healthy events does not block the others.
The real worker loop runs in its own process on a throwaway harness DB (fake provider, the preview environment as
resolved, default EVENTS_WORKER_POOL). Reduced surge: HEALTHY real lock writes in bursts beside POISON poison rows
from one entity that sorts first (the worst case). Healthy p95 lag (outbox `at` -> `sent_at`) must be < 5 s."""
import pytest  # T15-R2: notice receipts only; with the preview projection flag on, security_state receipts exist too
import asyncio
import os
import subprocess
import sys
import time

import t14b
from t13 import CWD, run_harness

HEALTHY, POISON, BURST = 600, 200, 50


def spawn_worker(dbn, seconds):
    code = ("import asyncio,sys; sys.path.insert(0,'.')\n"
            "from modules.platform_events import consumer, worker\n"
            "async def fake(*a): return None\n"
            "async def on(): return True\n"
            # the fake provider has no shared-sink quota; the flag gate is not under test here
            "consumer.PROVIDER['send'] = fake; consumer.PREVIEW_SENDS_PER_HOUR = 10**9; worker.workers_on = on\n"
            f"try:\n asyncio.run(asyncio.wait_for(worker.run_forever(), {seconds}))\n"
            "except (asyncio.TimeoutError, TimeoutError):\n pass\n")
    env = {k: v for k, v in os.environ.items() if k != "EVENTS_WORKER_POOL"}
    env.update(IDENTITY_DB_NAME=dbn)  # owners write to the harness; flags/integrations config read from preview
    return subprocess.Popen([sys.executable, "-c", code], cwd=CWD, env=env, stdout=subprocess.DEVNULL,
                            stderr=subprocess.PIPE, text=True)


@pytest.mark.perf  # T18-R2 (D-67): a real-time 2,000+ event surge; the perf profile only, never the default suite
@pytest.mark.load_isolated  # T15-R2: a timing measurement runs alone
def test_poison_entity_does_not_block_healthy_surge():
    from modules.identity import security
    from modules.platform_events.producer import event_id
    dbn = t14b.harness_name()
    proc = None
    try:
        d = t14b.mdb(dbn)
        accs = t14b.make_accounts(d, HEALTHY)
        bad = "acc_00000000000000000000000000"  # sorts before every healthy entity
        d.events_outbox.insert_many([{"_id": event_id(), "type": "identity.tscheck_bogus", "entity_id": bad,
                                      "rev": i + 1, "at": t14b.now(), "todo": ["security_notice"]}
                                     for i in range(POISON)])
        proc = spawn_worker(dbn, 120)
        time.sleep(2)

        async def go(md):
            for i in range(0, HEALTHY, BURST):
                await asyncio.gather(*(security.lock(md, a, "compromised", "tscheck-sdet")
                                       for a in accs[i:i + BURST]))
                await asyncio.sleep(0.1)
                if i == HEALTHY // 2:  # more poison mid-surge from the same entity
                    await md.events_outbox.insert_many([{"_id": event_id(), "type": "identity.tscheck_bogus",
                                                         "entity_id": bad, "rev": 10_000 + j, "at": t14b.now(),
                                                         "todo": ["security_notice"]} for j in range(POISON // 2)])
            t0 = time.monotonic()
            while (await md.events_receipts.count_documents({"consumer": "security_notice", "status": "applied"}) < HEALTHY
                   or await md.events_dlq.count_documents({}) < POISON + POISON // 2) and time.monotonic() - t0 < 90:
                await asyncio.sleep(0.2)
        run_harness(dbn, go)
    finally:
        if proc:
            proc.terminate()
            _, err = proc.communicate(timeout=15)
    try:
        at = {o["_id"]: o["at"] for o in d.events_outbox.find({"entity_id": {"$in": accs}}, {"at": 1})}
        recs = list(d.events_receipts.find({"consumer": "security_notice", "entity_id": {"$in": accs}}, {"status": 1, "reason": 1, "sent_at": 1,
                                                                          "event_id": 1}))
        applied = [r for r in recs if r["status"] == "applied"]
        lags = sorted((r["sent_at"] - at[r["event_id"]]).total_seconds() for r in applied)
        dead = d.events_dlq.count_documents({"entity_id": bad, "reason": "unknown_type"})
        other = {}
        for r in recs:
            if r["status"] != "applied":
                other[(r["status"], r.get("reason"))] = other.get((r["status"], r.get("reason")), 0) + 1
        summary = {"healthy": HEALTHY, "poison": POISON + POISON // 2, "applied": len(applied),
                   "poison_dead_lettered": dead, "not_applied": {str(k): v for k, v in other.items()},
                   "p50_s": lags and round(lags[len(lags) // 2], 2), "p95_s": lags and round(t14b.p95(lags), 2),
                   "max_s": lags and round(lags[-1], 2), "worker_stderr_tail": (err or "")[-200:]}
        print("JRN-20", summary)
        assert len(applied) == HEALTHY and dead == POISON + POISON // 2, summary
        assert d.events_dlq.count_documents({"entity_id": {"$in": accs}}) == 0, summary
        assert t14b.p95(lags) < 5, summary
    finally:
        t14b.drop(dbn)
