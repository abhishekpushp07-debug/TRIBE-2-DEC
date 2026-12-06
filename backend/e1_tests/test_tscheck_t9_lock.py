import asyncio
import json
import time

import httpx
import websockets

from devhelp import API, H, auth, make_account, run
from t9b import acc_email, audits, lock, make_ticket

WS = "ws://localhost:8001/api/v1/auth/live"


async def _lock_with_socket(acc, tok):
    ws = await websockets.connect(WS, additional_headers=H)
    await ws.send(json.dumps({"type": "auth", "access_token": tok}))
    assert "ready" in await asyncio.wait_for(ws.recv(), timeout=6)
    t0 = time.time()
    rc, out, _ = await asyncio.to_thread(lock, acc)
    assert rc == 0 and out["state"] == "LOCKED"
    try:
        while True:
            await asyncio.wait_for(ws.recv(), timeout=8)
    except websockets.ConnectionClosed:
        return time.time() - t0, out
    except asyncio.TimeoutError:
        return None, out


def test_lock_revokes_everything_five_runs():
    timings = []
    for i in range(5):
        acc, sess = make_account(f"lock{i}", ["ios", "android", "web"])
        refresh_tokens = run(lambda d: d.identity_tokens.find({"account_id": acc, "kind": "refresh"}).to_list(10))
        assert len(refresh_tokens) == 3
        secs, out = asyncio.run(_lock_with_socket(acc, sess[0][1]))
        assert secs is not None and secs <= 5, f"socket close {secs}"
        timings.append(round(secs, 2))
        assert out["sessions_ended"] == 3
        with httpx.Client(timeout=20) as c:
            for _, tok in sess:
                assert c.get(f"{API}/auth/me", headers=auth(tok)).status_code == 401
            if i == 0:
                # refresh tokens are digested in DB; the raw ones live in the Issued objects only -> check via store deletion
                assert run(lambda d: d.identity_tokens.count_documents({"account_id": acc})) == 0
                s = c.post(f"{API}/auth/session", json={"ticket": make_ticket(acc_email(acc)), "age_confirmed": True},
                           headers=H)
                assert s.status_code == 403, s.status_code
                assert "This account is locked for safety. Try again later." in s.text
                assert "access_token" not in s.text
        a = [x for x in audits(acc) if x["action"] == "lock"]
        assert a and a[0]["reason"] == "compromised" and a[0]["operator"] == "tscheck-op" and "security_version" in a[0]
        blob = json.dumps([{k: str(v) for k, v in x.items()} for x in audits(acc)])
        assert "@" not in blob and "token" not in blob.lower() and "cookie" not in blob.lower()
    print("socket-close seconds:", timings)


def test_refresh_refused_after_lock():
    from modules.identity import accounts, sessions
    import uuid
    email = f"delivered+t9b-tscheck-rf-{uuid.uuid4().hex[:8]}@resend.dev"

    async def f(d):
        a, _ = await accounts.resolve_or_create(d, "email_otp", email, email, True)
        return a.id, [(await sessions.issue(d, a, dv)).refresh_token for dv in ("ios", "android", "web")]
    acc, rts = run(f)
    assert lock(acc)[0] == 0
    with httpx.Client(timeout=20) as c:
        for rt in rts:
            r = c.post(f"{API}/auth/refresh", json={"refresh_token": rt}, headers=H)
            assert r.status_code == 401, r.status_code
            assert "access_token" not in r.text
