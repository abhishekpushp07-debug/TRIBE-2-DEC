"""T9-A row 2: JRN-4/JRN-5, REQ-9/REQ-10."""
import asyncio
import json
import time

import httpx
import websockets

from devhelp import API, H, auth, make_account

WS = "ws://localhost:8001/api/v1/auth/live"
TIMES = []


async def _open(tok):
    ws = await websockets.connect(WS, additional_headers=H)
    await ws.send(json.dumps({"type": "auth", "access_token": tok}))
    assert "ready" in await asyncio.wait_for(ws.recv(), timeout=6)
    return ws


async def _closed_within(ws, limit):
    t0 = time.time()
    try:
        while True:
            await asyncio.wait_for(ws.recv(), timeout=max(0.05, limit - (time.time() - t0)))
    except websockets.ConnectionClosed as e:
        return time.time() - t0, (e.rcvd.code if e.rcvd else None)
    except asyncio.TimeoutError:
        return None, None


async def _one_run(ss):
    (s_cur, t_cur), (s_oth, t_oth) = ss[1]
    ws = await _open(t_oth)
    async with httpx.AsyncClient(timeout=30) as c:
        assert (await c.get(f"{API}/auth/me", headers=auth(t_oth))).status_code == 200
        t0 = time.time()
        r = await c.delete(f"{API}/auth/devices/{s_oth}", headers=auth(t_cur))
        assert r.status_code == 200, r.text[:200]
        me_401 = None
        while time.time() - t0 < 5:
            if (await c.get(f"{API}/auth/me", headers=auth(t_oth))).status_code == 401:
                me_401 = time.time() - t0
                break
        secs, code = await _closed_within(ws, 5 - (time.time() - t0) + 0.5)
        assert me_401 is not None and me_401 <= 5, me_401
        assert secs is not None and code == 4401, (secs, code)
        assert (await c.get(f"{API}/auth/me", headers=auth(t_cur))).status_code == 200
        ids = [d["id"] for d in (await c.get(f"{API}/auth/devices", headers=auth(t_cur))).json()["devices"]]
        assert ids == [s_cur]
        return round(me_401, 2), round(time.time() - t0, 2)


def test_end_one_device_three_runs():
    for i in range(3):
        TIMES.append(asyncio.run(_one_run(make_account(f"end{i}", ["ios", "android"]))))
    print("me401_s, socket_closed_by_s:", TIMES)


def test_signout_all_others():
    _, ss = make_account("others", ["ios", "android", "web"])
    (s_cur, t_cur), *others = ss
    with httpx.Client(timeout=30) as c:
        t0 = time.time()
        r = c.post(f"{API}/auth/devices/signout-others", headers=auth(t_cur))
        assert r.status_code == 200 and r.json()["ended"] == 2, r.text[:200]
        for _, t in others:
            assert c.get(f"{API}/auth/me", headers=auth(t)).status_code == 401
        assert time.time() - t0 < 5
        assert [d["id"] for d in c.get(f"{API}/auth/devices", headers=auth(t_cur)).json()["devices"]] == [s_cur]
        assert c.get(f"{API}/auth/me", headers=auth(t_cur)).status_code == 200
