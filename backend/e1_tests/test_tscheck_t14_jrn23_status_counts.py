"""T14 JRN-23: `ops status` gives offered/accepted/completed/rejected per consumer, alarm and pause state, no '@'."""
import subprocess

import t14c
from t13 import CWD, PY


def test_status_counts():
    dbn = t14c.harness_name()
    d = t14c.mdb(dbn)
    try:
        async def setup(md):
            await t14c.lock_accounts(md, 2)
            await t14c.relay_all(md)
            ok = t14c.Provider()
            await t14c.consume(md, ok)  # 2 completed
            await t14c.lock_accounts(md, 1)
            await t14c.relay_all(md)
            await t14c.drive_to_dead(md, t14c.Provider(fail=True))  # 1 rejected (dead)
            await t14c.lock_accounts(md, 1)
            await t14c.relay_all(md)  # 1 offered, never claimed
            return ok.calls
        assert t14c.run_harness(dbn, setup) == 2
        r = subprocess.run([PY, "-m", "modules.platform_events.ops", "pause", "--consumer", "security_notice@v1",
                            "--policy", "hold", *t14c.OP, "--db", dbn], cwd=CWD, capture_output=True, text=True)
        assert r.returncode == 0, r.stderr[-300:]
        r = subprocess.run([PY, "-m", "modules.platform_events.ops", "status", "--db", dbn], cwd=CWD,
                           capture_output=True, text=True, timeout=60)
        assert r.returncode == 0, r.stderr[-300:]
        assert "@" not in r.stdout.replace("security_notice@v1", ""), "address-like '@' in status"
        import json
        st = json.loads(r.stdout)
        assert st["counts"]["security_notice"] == {"offered": 4, "accepted": 3, "completed": 2, "rejected": 1}, st["counts"]
        assert set(st["alarms"]) >= {"dlq_age", "pending_age"}, st["alarms"]
        assert st["scopes"]["security_notice@v1"]["state"] == "held" and "security_notice" in st["paused"], st["scopes"]
        print("JRN-23", st["counts"], st["scopes"])
    finally:
        t14c.drop(dbn)
