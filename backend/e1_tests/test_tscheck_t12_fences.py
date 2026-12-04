"""T12 JRN-6/7 REQ-10..13, Q-4, Q-5: fences via the operator CLI; isolation under light load; emergency callers;
emergency-off lifts a fence; audit; final state no fence."""
import concurrent.futures as cf
import json
import subprocess
import sys
import time

import os
import httpx

sys.path.insert(0, "/app/backend/e1_tests")
import devhelp as dh  # noqa: E402

API = dh.API

def _server_env():
    env = dict(os.environ)
    for pid in subprocess.run(["pgrep", "-f", "uvicorn"], capture_output=True, text=True).stdout.split():
        try:
            for kv in open(f"/proc/{pid}/environ", "rb").read().split(b"\0"):
                if kv.startswith(b"APP_URL="):
                    env["APP_URL"] = kv.decode()[8:]
        except OSError:
            pass
    return env


ENV = _server_env()
OP = ["--operator", "tscheck-e1", "--reason", "tscheck T12 fence test"]


def cli(*args, mod="modules.platform_api.fence"):
    r = subprocess.run([sys.executable, "-m", mod, *args], cwd="/app/backend", capture_output=True, text=True, timeout=60, env=ENV)
    assert r.returncode == 0, r.stderr[-300:]
    return r.stdout


def status():
    return json.loads(cli("status"))


def wait_for(fn, limit=5.0):
    t0 = time.time()
    while time.time() - t0 < limit + 1:
        if fn():
            return time.time() - t0
        time.sleep(0.1)
    raise AssertionError("not within 5 s")


def test_fence_devices_list_isolation_emergency_audit():
    aid, sess = dh.make_account("t12f", ["ios", "web", "android"])
    try:
        (s1, t1), (s2, _t2), (s3, _t3) = sess
        A = dh.auth(t1)
        c = httpx.Client(timeout=15)
        dev = lambda: c.get(f"{API}/auth/devices", headers=A)  # noqa: E731
        assert dev().status_code == 200
        timings = {}
        cli("disable", "devices_list", "--expires-in", "30m", *OP)
        timings["fence"] = wait_for(lambda: dev().status_code == 503)
        r = dev()
        assert r.json()["code"] == "endpoint_fenced" and int(r.headers["retry-after"]) > 0
        assert r.headers["content-type"].startswith("application/problem+json")
        assert status() == {"devices_list": "disabled"}

        # light load on other routes: 0 errors
        def other(i):
            k = i % 4
            if k == 0:
                return "me", c.get(f"{API}/auth/me", headers=A).status_code, 200
            if k == 1:
                return "methods", c.get(f"{API}/auth/methods", headers=A).status_code, 200
            if k == 2:
                return "flags", c.get(f"{API}/flags", headers=dh.H).status_code, 200
            st = c.post(f"{API}/auth/session", headers=dh.H, json={"ticket": "tscheck-invalid-ticket-xxxxxxxx"}).status_code
            return "session", st, st if 400 <= st < 500 and st not in (429,) else -1
        with cf.ThreadPoolExecutor(6) as ex:
            res = list(ex.map(other, range(60)))
        errs = [x for x in res if x[1] != x[2]]
        assert not errs, errs[:5]

        cli("clear", "devices_list", *OP)
        timings["clear"] = wait_for(lambda: dev().status_code == 200)

        # JRN-7: shared prefix fence; ordinary write fenced, emergency (device end, signout-others) passes
        cli("disable", "devices", "--expires-in", "30m", *OP)
        wait_for(lambda: c.patch(f"{API}/auth/devices/{s1}", headers=A, json={"label": "tscheck"}).status_code == 503)
        r = c.delete(f"{API}/auth/devices/{s2}", headers=A)
        assert r.status_code < 300, (r.status_code, r.text[:200])
        r = c.post(f"{API}/auth/devices/signout-others", headers=A)
        assert r.status_code < 300, (r.status_code, r.text[:200])
        # emergency-off --key lifts the fence
        cli("emergency-off", "--key", "fence.devices_disabled", *OP, mod="modules.platform_flags.cli")
        lift = wait_for(lambda: dev().status_code == 200)
        cli("clear", "devices", *OP)
        cli("emergency-clear", "--key", "fence.devices_disabled", *OP, mod="modules.platform_flags.cli")
        time.sleep(1.5)
        assert dev().status_code == 200 and status() == {}

        audit = json.loads(cli("audit", "--limit", "40", mod="modules.platform_flags.cli"))
        mine = [a for a in audit if a.get("operator") == "tscheck-e1"]
        acts = {(a.get("key") or a.get("target"), a["action"], a.get("new")) for a in mine}
        assert ("fence.devices_list_disabled", "set", True) in acts and ("fence.devices_list_disabled", "set", False) in acts
        assert ("key:fence.devices_disabled", "emergency-off", True) in acts
        print("TIMINGS", timings, "emergency-off lift", round(lift, 2), "final", status())
    finally:
        for name in ("devices_list", "devices"):
            subprocess.run([sys.executable, "-m", "modules.platform_api.fence", "clear", name, *OP], cwd="/app/backend",
                           capture_output=True, env=ENV)
        dh.delete_accounts([aid])
