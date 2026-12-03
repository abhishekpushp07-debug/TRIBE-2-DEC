import asyncio
import json
import time

import httpx
import websockets

from conftest import API, fresh_email, sink_code, xff

WS = "ws://localhost:8001/api/v1/auth/live"
H = {"x-tribe-app-version": "1.0.0"}


def _session(email):
    code = sink_code(email)
    with httpx.Client(timeout=30) as c:
        v = c.post(f"{API}/auth/email/verify", json={"email": email, "code": code}, headers=xff())
        assert v.status_code == 200, v.status_code
        body = {"ticket": v.json()["ticket"], "age_confirmed": True}
        s = c.post(f"{API}/auth/session", json=body, headers=xff())
        assert s.status_code == 200, s.status_code
        return s.json()["access_token"]


async def _open(token):
    ws = await websockets.connect(WS, additional_headers=H)
    await ws.send(json.dumps({"type": "auth", "access_token": token}))
    msg = await asyncio.wait_for(ws.recv(), timeout=6)
    assert "ready" in msg
    return ws


async def _wait_close(ws, limit=8.0):
    t0 = time.time()
    try:
        while True:
            await asyncio.wait_for(ws.recv(), timeout=max(0.1, limit - (time.time() - t0)))
    except websockets.ConnectionClosed as e:
        return e.rcvd.code if e.rcvd else None
    except asyncio.TimeoutError:
        return None


async def _alive_after(ws, secs=6.0):
    try:
        while True:
            await asyncio.wait_for(ws.recv(), timeout=secs)
    except asyncio.TimeoutError:
        return True
    except websockets.ConnectionClosed:
        return False


async def _reconnect(token):
    async with websockets.connect(WS, additional_headers=H) as ws:
        await ws.send(json.dumps({"type": "auth", "access_token": token}))
        try:
            await asyncio.wait_for(ws.recv(), timeout=6)
            return "accepted"
        except websockets.ConnectionClosed as e:
            return e.rcvd.code if e.rcvd else None


async def _run(at, observer=None):
    ws = await _open(at)
    ows = await _open(observer) if observer else None
    async with httpx.AsyncClient(timeout=30) as c:  # "second client" with the same session
        t0 = time.time()
        r = await c.post(f"{API}/auth/signout", headers={**H, "Authorization": f"Bearer {at}"})
        assert r.status_code in (200, 204), r.status_code
        code = await _wait_close(ws)
        secs = round(time.time() - t0, 2)
        me_old = (await c.get(f"{API}/auth/me", headers={**H, "Authorization": f"Bearer {at}"})).status_code
        obs = None
        if ows:
            alive = await _alive_after(ows)
            me = (await c.get(f"{API}/auth/me", headers={**H, "Authorization": f"Bearer {observer}"})).status_code
            obs = (alive, me)
            await ows.close()
    recon = await _reconnect(at)
    return {"close": code, "secs": secs, "me_old": me_old, "reconnect": recon, "observer": obs}


async def _redeem_many(ticket, n):
    async with httpx.AsyncClient(timeout=30) as c:
        body = {"ticket": ticket, "age_confirmed": True}
        rs = await asyncio.gather(*[c.post(f"{API}/auth/session", json=body, headers=xff()) for _ in range(n)])
    return [r.json()["access_token"] for r in rs if r.status_code == 200]


def test_open_socket_closed_on_signout_3_runs():
    email = fresh_email("opensock")
    code = sink_code(email)  # ONE code only
    with httpx.Client(timeout=30) as c:
        v = c.post(f"{API}/auth/email/verify", json={"email": email, "code": code}, headers=xff())
        assert v.status_code == 200, v.status_code
        ticket = v.json()["ticket"]
    toks = asyncio.run(_redeem_many(ticket, 4))
    print("SESSIONS", len(toks))
    assert len(toks) >= 2, len(toks)
    runs = [asyncio.run(_run(toks[0], toks[-1]))]
    for t in toks[1:-1]:
        runs.append(asyncio.run(_run(t)))
    print("RUNS", runs)
    open("/tmp/tscheck_opensock_runs.json", "w").write(json.dumps(runs))
    for r in runs:
        assert r["close"] == 4401 and r["secs"] < 5 and r["me_old"] == 401 and r["reconnect"] == 4401, r
