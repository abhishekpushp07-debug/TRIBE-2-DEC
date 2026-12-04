"""T14 JRN-21: dlq_age (>1 h open DLQ entry) and pending_age (>15 min pending, workers paused) show in `ops status`;
one scrubbed warning per episode + one cleared line; checks are read-only and run while the flag is off."""
import logging
import os
import subprocess
import sys
import time
from datetime import timedelta

import t14c
from t13 import CWD, ns_writes


def test_alarms_status_episode_logs_readonly_flag_off():
    dbn = t14c.harness_name()
    d = t14c.mdb(dbn)
    try:
        accs = t14c.run_harness(dbn, lambda md: t14c.lock_accounts(md, 2))
        # relay only (consumer "paused": never consumed) -> open outbox rows; age them past 15 min
        t14c.run_harness(dbn, t14c.relay_all)
        d.events_outbox.update_many({"entity_id": {"$in": accs}}, {"$set": {"at": t14c.now() - timedelta(minutes=20)}})
        d.events_dlq.insert_one({"_id": "security_notice:tscheck-dlq-old", "consumer": "security_notice",
                                 "event_id": "tscheck-dlq-old", "entity_id": accs[0], "type": "identity.account_locked",
                                 "reason": "retries_exhausted", "attempts": 5, "state": "open",
                                 "at": t14c.now() - timedelta(hours=2), "updated_at": t14c.now(), "audit": []})
        rc, st, err = t14c.ops_rc("status", "--db", dbn)
        assert rc == 0, err
        al = st["alarms"]
        assert al["dlq_age"] is True and al["dlq_oldest_s"] > 3600, al
        assert al["pending_age"] is True and al["pending_oldest_s"] > 900, al

        # 0 writes from the check itself
        from modules.platform_events import dlq
        before = ns_writes(dbn)
        t14c.run_harness(dbn, dlq.check)
        t14c.run_harness(dbn, dlq.check)
        assert ns_writes(dbn) == before, (before, ns_writes(dbn))

        # episodes: one warning per alarm per episode, one cleared line; no address in any line
        recs = []

        class H(logging.Handler):
            def emit(self, r):
                recs.append((r.levelno, r.getMessage()))
        lg = logging.getLogger("tscheck-episodes")
        lg.addHandler(H())
        lg.setLevel(logging.INFO)
        ep = dlq.Episodes(lg)
        for _ in range(5):
            ep.observe(al)
        warn = [m for lv, m in recs if lv == logging.WARNING]
        assert len(warn) == 2 and any("dlq_age" in m for m in warn) and any("pending_age" in m for m in warn), recs
        cleared = dict(al, dlq_age=False, pending_age=False)
        for _ in range(3):
            ep.observe(cleared)
        assert len([m for lv, m in recs if "cleared" in m]) == 2, recs
        assert len(recs) == 4 and not any("@" in m for _, m in recs), recs

        # the real worker with the flag OFF still runs the alarm check and logs it once; idle loop writes nothing
        code = ("import asyncio,logging,sys; sys.path.insert(0,'.')\n"
                "logging.basicConfig(level=logging.INFO, stream=sys.stderr)\n"
                "from modules.platform_events import worker\n"
                "async def off(): return False\n"
                "worker.workers_on = off; worker.ALARM_EVERY_S = 0.5\n"
                "try:\n asyncio.run(asyncio.wait_for(worker.run_forever(), 6))\n"
                "except (asyncio.TimeoutError, TimeoutError):\n pass\n")
        env = dict(os.environ, IDENTITY_DB_NAME=dbn)
        w0 = ns_writes(dbn)
        p = subprocess.run([sys.executable, "-c", code], cwd=CWD, env=env, capture_output=True, text=True, timeout=60)
        lines = [ln for ln in p.stderr.splitlines() if "events alarm" in ln]
        assert len([ln for ln in lines if "dlq_age" in ln]) == 1, p.stderr[-600:]
        assert len([ln for ln in lines if "pending_age" in ln]) == 1, p.stderr[-600:]
        assert not any("@" in ln for ln in lines), lines
        assert ns_writes(dbn) == w0, (w0, ns_writes(dbn))
        print("JRN-21", {"alarms": al, "worker_alarm_lines": len(lines)})
    finally:
        t14c.drop(dbn)
