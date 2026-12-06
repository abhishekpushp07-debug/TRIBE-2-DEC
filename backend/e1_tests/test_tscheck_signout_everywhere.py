import asyncio
import json
import time

import httpx
import websockets

from conftest import API, sign_in_native

WS = "ws://localhost:8001/api/v1/auth/live"


async def _ws_close_code(token: str):
    async with websockets.connect(WS, additional_headers={"x-tribe-app-version": "1.0.0"}) as ws:
        await ws.send(json.dumps({"type": "auth", "access_token": token}))
        try:
            msg = await asyncio.wait_for(ws.recv(), timeout=6)
            return ("msg", msg)
        except websockets.ConnectionClosed as e:
            return ("closed", e.rcvd.code if e.rcvd else None)


def test_signout_revokes_token_and_socket():
    tok = sign_in_native("signout")
    at = tok.get("access_token")
    assert at, list(tok)
    h = {"Authorization": f"Bearer {at}", "x-tribe-app-version": "1.0.0"}
    with httpx.Client(timeout=30) as c:
        assert c.get(f"{API}/auth/me", headers=h).status_code == 200
        first = asyncio.run(_ws_close_code(at))
        assert first[0] == "msg" and "ready" in first[1], first[0]
        assert c.post(f"{API}/auth/signout", headers=h).status_code in (200, 204)
        t0 = time.time()
        while c.get(f"{API}/auth/me", headers=h).status_code != 401:
            assert time.time() - t0 < 5, "old token still accepted after 5 s"
            time.sleep(0.25)
    again = asyncio.run(_ws_close_code(at))
    assert again == ("closed", 4401), again
