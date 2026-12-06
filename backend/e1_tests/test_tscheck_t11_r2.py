"""T11-R2: self-revoking replay + slow body (live :8001)."""
import asyncio
import secrets
import time

import httpx
import pytest

import devhelp as dh
from test_tscheck_t11_budgets import p95

API = dh.API
CREATED = []


@pytest.fixture(scope="module", autouse=True)
def _cleanup():
    yield
    dh.delete_accounts(CREATED)


def acct(label, devs):
    aid, ss = dh.make_account(f"t11r2-{label}", devs)
    CREATED.append(aid)
    return aid, ss


def key():
    return "tscheck-" + secrets.token_hex(12)


def hk(tok, k):
    return {**dh.auth(tok), "Idempotency-Key": k}


async def _five(method, url, headers):
    async with httpx.AsyncClient(timeout=30, headers=dh.H) as c:
        go = lambda: c.request(method, url, headers=headers)  # noqa: E731
        burst = await asyncio.gather(go(), go(), go())
        seq = [await go(), await go()]
    return list(burst) + seq


def _check(rs):
    st = [(r.status_code, r.headers.get("idempotent-replayed"), r.text[:60]) for r in rs]
    assert all(r.status_code in (200, 409) for r in rs), st
    for r in rs:
        if r.status_code == 409:
            assert r.json()["code"] == "idempotency_in_progress", st
    fresh = [r for r in rs if r.status_code == 200 and r.headers.get("idempotent-replayed") != "true"]
    assert len(fresh) == 1, st
    assert rs[-1].status_code == 200 and rs[-1].headers.get("idempotent-replayed") == "true", st
    return st


@pytest.mark.parametrize("kind", ["signout", "device_delete"])
def test_self_revoking_replay(kind):
    _, [(s1, t1), (s2, t2)] = acct(kind, ["ios", "web"])
    k = key()
    url = f"{API}/auth/signout" if kind == "signout" else f"{API}/auth/devices/{s1}"
    method = "POST" if kind == "signout" else "DELETE"
    st = _check(asyncio.run(_five(method, url, hk(t1, k))))
    assert dh.session_doc(s1)["revoked_at"] is not None and dh.session_doc(s2)["revoked_at"] is None
    with httpx.Client(timeout=20, headers=dh.H) as c:
        r = c.request(method, url, headers=hk(t1, key()))
        assert r.status_code == 401, r.text[:200]
        # actor B uses A's key: never gets A's receipt
        _, [(b1, bt1), _b2] = acct(kind + "-b", ["ios", "web"])
        burl = f"{API}/auth/signout" if kind == "signout" else f"{API}/auth/devices/{b1}"
        rb = c.request(method, burl, headers=hk(bt1, k))
        assert rb.status_code == 200 and rb.headers.get("idempotent-replayed") != "true", (rb.status_code, rb.headers)
        assert dh.session_doc(b1)["revoked_at"] is not None
        # B with A's key on A's URL (device case) must not get A's receipt
        if kind == "device_delete":
            _, [(c1, ct1)] = acct("c", ["ios"])
            rx = c.request(method, url, headers=hk(ct1, k))
            assert rx.headers.get("idempotent-replayed") != "true" and rx.status_code != 200, rx.text[:200]
    print(kind, st, "| new key ->401 | B fresh 200")


async def _slow(tok, sid, i):
    r, w = await asyncio.open_connection("127.0.0.1", 8001)
    w.write((f"PATCH /api/v1/auth/devices/{sid} HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer {tok}\r\n"
             f"x-tribe-app-version: 1.0.0\r\nX-Forwarded-For: 10.8.{i // 250}.{i % 250}\r\n"
             "Content-Type: application/json\r\nContent-Length: 200\r\n\r\n{\"label\":").encode())
    await w.drain()
    return r, w


def test_slow_bodies_dont_shed_and_408():
    actors = [acct(f"slow{i}", ["ios"]) for i in range(4)]
    _, [(ns, nt)] = acct("normal", ["ios"])
    _, [(cs, ct)] = acct("chunk", ["ios"])

    async def go():
        socks = await asyncio.gather(*[_slow(actors[i % 4][1][0][1], actors[i % 4][1][0][0], i) for i in range(64)])
        await asyncio.sleep(0.5)
        lat, codes = [], []
        async with httpx.AsyncClient(timeout=10, headers=dh.H) as c:
            for j in range(20):
                t0 = time.perf_counter()
                r = await (c.get(f"{API}/auth/me", headers=dh.auth(nt)) if j % 2 else
                           c.patch(f"{API}/auth/devices/{ns}", json={"label": f"tscheck-n{j}"}, headers=dh.auth(nt)))
                lat.append((time.perf_counter() - t0) * 1000)
                codes.append(r.status_code)
        outs = []
        for r, w in socks:
            try:
                line = await asyncio.wait_for(r.readline(), 10)
                # read the framed response exactly: headers, then content-length bytes
                # (a bare read(800) returns early when the body lands in a later TCP segment)
                hdrs = (await asyncio.wait_for(r.readuntil(b"\r\n\r\n"), 5)).decode(errors="replace")
                clen = next((int(h.split(":", 1)[1]) for h in hdrs.split("\r\n")
                             if h.lower().startswith("content-length:")), 0)
                rest = hdrs + (await asyncio.wait_for(r.readexactly(clen), 5)).decode(errors="replace")
                outs.append((int(line.split()[1]), rest))
            except Exception as e:  # noqa: BLE001
                outs.append((None, repr(e)))
            w.close()
        # chunked near-limit body: 60 KiB label sent in pieces with pauses
        body = ('{"label":"tscheck-chunk","pad":"' + "x" * (60 * 1024) + '"}').encode()
        r, w = await asyncio.open_connection("127.0.0.1", 8001)
        w.write((f"PATCH /api/v1/auth/devices/{cs} HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer {ct}\r\n"
                 "x-tribe-app-version: 1.0.0\r\nContent-Type: application/json\r\n"
                 f"Content-Length: {len(body)}\r\nConnection: close\r\n\r\n").encode())
        for k in range(0, len(body), 8192):
            w.write(body[k:k + 8192])
            await w.drain()
            await asyncio.sleep(0.2)
        resp = (await asyncio.wait_for(r.read(), 10)).decode(errors="replace")
        w.close()
        return lat, codes, outs, resp
    lat, codes, outs, resp = asyncio.run(go())
    n408 = sum(1 for s, b in outs if s == 408 and "request_timeout" in b and "problem+json" in b)
    print(f"normal: codes {sorted(set(codes))} p95 {p95(lat):.0f} ms; slow: {n408}/64 got 408 problem; "
          f"other {sorted({s for s, _ in outs if s != 408}, key=str)}; chunked -> {resp.split(chr(13))[0]}")
    assert all(c == 200 for c in codes), codes
    assert n408 == 64, [(i, o[0], o[1][:200]) for i, o in enumerate(outs) if not (o[0] == 408 and "request_timeout" in o[1])]
    status = int(resp.split()[1])
    # pad field may be rejected as unknown (422) but must not be a 408/413/503
    assert status not in (408, 413, 503), resp[:300]
