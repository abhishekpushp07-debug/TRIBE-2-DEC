"""T9-P1 live probes (JRN-2..JRN-6) on preview: 2 sink codes (accounts A and B); A's 3 sessions come from one ticket
redeemed concurrently. Run: cd backend && python ../docs/evidence/tribe/phase-009/T9-P1/live_probes.py"""
import asyncio
import json
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from live import BASE, PROBLEM, bearer, client, fresh_email, sign_in  # noqa: E402

DEV = "/api/v1/auth/devices"


def shape(r):
    b = r.json() if r.content else None
    if isinstance(b, dict) and "instance" in b:
        b = {**b, "instance": "<path>"}
    return r.status_code, r.headers.get("content-type"), b


async def socket_closed_after(token, action):
    import websockets
    url = BASE.replace("https://", "wss://") + "/api/v1/auth/live"
    async with websockets.connect(url, additional_headers={"x-tribe-app-version": "1.0.0"}) as ws:
        await ws.send(json.dumps({"type": "auth", "access_token": token}))
        assert json.loads(await ws.recv())["type"] == "ready"
        t0 = time.perf_counter()
        await action()
        try:
            while True:
                await asyncio.wait_for(ws.recv(), timeout=6)
        except websockets.ConnectionClosed as e:
            return e.rcvd.code if e.rcvd else None, time.perf_counter() - t0


async def main():
    rows = []
    add = lambda line, ok, **kw: rows.append({"line": line, "pass": bool(ok), **kw})  # noqa: E731
    async with client() as c:
        a = await sign_in(c, fresh_email("p1a"), n=3, device="ios")
        h = [bearer(r) for r in a]
        sid = [r.json()["session_id"] for r in a]
        ls = await c.get(DEV, headers=h[0])
        d = ls.json()["devices"]
        add("JRN-2 list: 3 sessions, current marked, bands only, no token/ISO time",
            ls.status_code == 200 and {x["id"] for x in d} == set(sid) and [x["id"] for x in d if x["current"]] == [sid[0]]
            and all(set(x) == {"id", "label", "device", "created", "last_active", "current"} for x in d)
            and not re.search(r"\d{4}-\d{2}-\d{2}T", ls.text) and not any(r.json()["access_token"] in ls.text for r in a))
        ok = await c.patch(f"{DEV}/{sid[1]}", headers=h[0], json={"label": "  Lab\u200b  Phone\u202e  "})
        empty = await c.patch(f"{DEV}/{sid[1]}", headers=h[0], json={"label": " \u200b "})
        long = await c.patch(f"{DEV}/{sid[1]}", headers=h[0], json={"label": "x" * 41})
        kept = [x["label"] for x in (await c.get(DEV, headers=h[0])).json()["devices"] if x["id"] == sid[1]]
        add("JRN-3 rename cleaned; empty and 41 chars -> 422 problem, old label kept",
            ok.status_code == 200 and ok.json()["label"] == "Lab Phone" and empty.status_code == long.status_code == 422
            and empty.headers["content-type"] == PROBLEM and kept == ["Lab Phone"])
        code, secs = await socket_closed_after(a[1].json()["access_token"],
                                               lambda: c.delete(f"{DEV}/{sid[1]}", headers=h[0]))
        me1 = await c.get("/api/v1/auth/me", headers=h[1])
        me0 = await c.get("/api/v1/auth/me", headers=h[0])
        add("JRN-4 end other device -> its socket 4401 < 5 s, its /me 401, current 200",
            code == 4401 and secs < 5 and me1.status_code == 401 and me0.status_code == 200, socket_s=round(secs, 2))
        out = await c.post(f"{DEV}/signout-others", headers=h[0])
        left = [x["id"] for x in (await c.get(DEV, headers=h[0])).json()["devices"]]
        me2 = await c.get("/api/v1/auth/me", headers=h[2])
        add("JRN-5 sign out all others -> only current left, others 401",
            out.status_code == 200 and out.json()["ended"] == 1 and left == [sid[0]] and me2.status_code == 401)
        (bb,) = await sign_in(c, fresh_email("p1b"))
        hb = bearer(bb)
        b_list = [x["id"] for x in (await c.get(DEV, headers=hb)).json()["devices"]]
        made = "ses_01HZZZZZZZZZZZZZZZZZZZZZZZ"
        res = [await c.patch(f"{DEV}/{s}", headers=hb, json={"label": "mine"}) for s in (sid[0], made)] + \
              [await c.delete(f"{DEV}/{s}", headers=hb) for s in (sid[0], made)]
        ref = await c.get("/api/v1/__nonexistent__")
        a_ok = await c.get("/api/v1/auth/me", headers=h[0])
        a_label = [x["label"] for x in (await c.get(DEV, headers=h[0])).json()["devices"]]
        add("JRN-6 B sees only B; B's rename/end of A's session == made-up ID == unknown path; A unchanged",
            b_list == [bb.json()["session_id"]] and all(shape(r) == shape(ref) for r in res) and a_ok.status_code == 200
            and a_label == [None])
        await c.post("/api/v1/auth/signout", headers=h[0])
        await c.post("/api/v1/auth/signout", headers=hb)
    print(json.dumps({"passed": sum(x["pass"] for x in rows), "total": len(rows), "sink_codes": 2, "rows": rows}, indent=1))


asyncio.run(main())
