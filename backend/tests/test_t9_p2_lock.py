"""Tribe 9 P2 · CS-006 security lock with fencing (REQ-13..REQ-18, JRN-8, JRN-9, JRN-13 lock half, Q-3)."""
import asyncio
import json
import os
import subprocess
import sys
import time
from pathlib import Path

from motor.motor_asyncio import AsyncIOMotorClient
from starlette.testclient import TestClient

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from modules.identity import security  # noqa: E402
from modules.identity.tests.support import ENV, H, MEASURE_DIR, app, code_from, ident, worker_db_name  # noqa: E402,F401
from modules.identity.tests.test_signout import bearer, closed_code, open_live, sign_in  # noqa: E402

ME, S, R = "/api/v1/auth/me", "/api/v1/auth/session", "/api/v1/auth/refresh"


def op(fn, *args):
    """Run an operator action the way the CLI does: its own client, outside the app."""
    async def go():
        c = AsyncIOMotorClient(ENV["MONGO_URL"], tz_aware=True)
        try:
            return await fn(c[worker_db_name()], *args)
        finally:
            c.close()
    return asyncio.run(go())


def b(r):
    return {**H, **bearer(r["access_token"])}


def versions(db, acc):
    a = db.identity_accounts.find_one({"_id": acc})
    return a.get("security_version", 0), a.get("identities_version", 0), a["age_state"], a.get("security_state", "ACTIVE")


def test_jrn8_lock_refuses_everything_and_shows_locked_only_after_proof(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        s = [sign_in(tc, sink, "lock@example.com").json() for _ in range(3)]
        acc = s[0]["account"]["id"]
        before = versions(db, acc)
        ws = open_live(tc, s[0]["access_token"])
        assert ws.receive_json()["type"] == "ready"
        t0 = time.perf_counter()
        out = op(security.lock, acc, "compromised", "test-operator")
        refused = [tc.get(ME, headers=b(x)).status_code for x in s]
        code, secs = closed_code(ws), time.perf_counter() - t0
        refresh = tc.post(R, json={"refresh_token": s[1]["refresh_token"]})
        assert tc.post("/api/v1/auth/email/request", json={"email": "lock@example.com"}).status_code == 200
        v = tc.post("/api/v1/auth/email/verify", json={"email": "lock@example.com", "code": code_from(sink[-1])})
        again = tc.post(S, json={"ticket": v.json()["ticket"], "age_confirmed": True})
        reconnect = open_live(tc, s[2]["access_token"])
        reconnect_code = closed_code(reconnect)
    assert out == {"state": "LOCKED", "security_version": 1, "sessions_ended": 3}
    assert refused == [401, 401, 401] and code == 4401 and secs < 5 and reconnect_code == 4401
    assert refresh.status_code == 401
    assert v.status_code == 200 and v.json()["needs_age_confirmation"] is False  # the code itself still verifies
    assert again.status_code == 403 and again.json()["title"] == security.LOCKED_MESSAGE and again.json()["locked"] is True
    assert db.identity_sessions.count_documents({"account_id": acc, "revoked_at": None}) == 0
    after = versions(db, acc)
    assert after[0] == before[0] + 1 and after[1:3] == before[1:3] and after[3] == "LOCKED"  # REQ-18
    docs = list(db.identity_audit.find({"account_id": acc}, {"_id": 0}))
    assert [d["action"] for d in docs] == ["lock", "sign_in_refused_locked"] and docs[0]["reason"] == "compromised"
    text = json.dumps(docs, default=str)
    assert "@" not in text and not any(x["access_token"] in text or x["refresh_token"] in text for x in s)
    assert set(docs[0]) == {"action", "account_id", "at", "reason", "security_version", "operator"}


def test_jrn9_unlock_is_fenced_by_security_version(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        me = sign_in(tc, sink, "fence@example.com").json()
    acc = me["account"]["id"]
    assert op(security.lock, acc, "compromised", "op")["security_version"] == 1
    stale = op(security.unlock, acc, 0, "op")
    right = op(security.unlock, acc, 1, "op")
    op(security.lock, acc, "reported", "op")  # version 3
    replay = op(security.unlock, acc, 1, "op")
    assert stale == {"refused": True, "state": "LOCKED", "security_version": 1}
    assert right == {"refused": False, "state": "ACTIVE", "security_version": 2}
    assert replay == {"refused": True, "state": "LOCKED", "security_version": 3}
    assert versions(db, acc)[3] == "LOCKED"
    actions = [d["action"] for d in db.identity_audit.find({"account_id": acc}).sort("_id", 1)]
    assert actions == ["lock", "unlock_refused", "unlock", "lock", "unlock_refused"]


def test_unlocked_account_signs_in_again(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        me = sign_in(tc, sink, "back@example.com").json()
        acc = me["account"]["id"]
        op(security.lock, acc, "owner_request", "op")
        op(security.unlock, acc, 1, "op")
        again = sign_in(tc, sink, "back@example.com").json()
        ok = tc.get(ME, headers=b(again)).status_code
    assert again["account"]["id"] == acc and ok == 200


def test_q3_lock_revocation_seconds_5_runs_3_sessions(ident):
    db, sink, _ = ident
    runs = []
    with TestClient(app(), headers=H) as tc:
        for i in range(5):
            email = f"q3run{i}@example.com"
            s = [sign_in(tc, sink, email, ip=f"8.8.{i}.{j}").json() for j in range(3)]
            socks = [open_live(tc, x["access_token"]) for x in s]
            assert all(w.receive_json()["type"] == "ready" for w in socks)
            t0 = time.perf_counter()
            op(security.lock, s[0]["account"]["id"], "test_drill", "op")
            codes = [closed_code(w) for w in socks]
            statuses = [tc.get(ME, headers=b(x)).status_code for x in s]
            runs.append(round(time.perf_counter() - t0, 3))
            assert codes == [4401] * 3 and statuses == [401] * 3
    MEASURE_DIR.mkdir(exist_ok=True)
    (MEASURE_DIR / "t9_q3_lock.json").write_text(json.dumps({"runs_s": runs, "max_s": max(runs)}))
    assert max(runs) < 5, runs


def test_cli_lock_unlock_show_and_refusals(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        acc = sign_in(tc, sink, "cli@example.com").json()["account"]["id"]
    env = {**os.environ, "IDENTITY_DB_NAME": worker_db_name()}

    def cli(*a):
        p = subprocess.run([sys.executable, "-m", "modules.identity.security", *a], cwd=BACKEND, env=env,
                           capture_output=True, text=True, timeout=60)
        return p.returncode, p.stdout.strip()
    assert cli("lock", "--account", acc, "--reason", "compromised", "--operator", "e1")[0] == 0
    assert cli("unlock", "--account", acc, "--expected-version", "7", "--operator", "e1")[0] == 2
    rc, out = cli("show", "--account", acc)
    assert rc == 0 and json.loads(out) == {"state": "LOCKED", "security_version": 1, "identities_version": 0,
                                           "age_state": "AGE_DECLARED", "live_sessions": 0}
    assert cli("lock", "--account", "acc_nope", "--reason", "compromised", "--operator", "e1")[0] == 2
    assert cli("lock", "--account", acc, "--reason", "Bad Reason!", "--operator", "e1")[0] == 2
