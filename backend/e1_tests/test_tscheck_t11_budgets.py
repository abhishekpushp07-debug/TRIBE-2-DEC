"""T11-A · JRN-7..9 / REQ-12..15, Q-4..7: class budgets, shedding, priority lane, campus NAT (live :8001, 1 worker).

D-42: budgets are per worker in-process; the pod runs one uvicorn worker, so the protected cap (64) is the pod's cap.
Holders are protected PATCHes whose body never finishes arriving: each holds one protected slot until we close it.
"""
import asyncio
import statistics
import time
import uuid

import httpx
import pytest

import devhelp as dh
from t9b import acc_email, lock, make_ticket
from modules.platform_api import budgets

API = dh.API
CREATED = []
CAP = budgets.CLASSES["protected"].cap


@pytest.fixture(scope="module", autouse=True)
def _cleanup():
    yield
    dh.delete_accounts(CREATED)


def acct(label, devs):
    aid, ss = dh.make_account(f"t11b-{label}", devs)
    CREATED.append(aid)
    return aid, ss


def p95(xs):
    xs = sorted(xs)
    return xs[max(0, int(round(0.95 * len(xs))) - 1)]


async def _holder(tok, sid, ip):
    r, w = await asyncio.open_connection("127.0.0.1", 8001)
    w.write((f"PATCH /api/v1/auth/devices/{sid} HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer {tok}\r\n"
             f"x-tribe-app-version: 1.0.0\r\nX-Forwarded-For: {ip}\r\nContent-Type: application/json\r\n"
             "Content-Length: 200\r\n\r\n{\"label\":").encode())
    await w.drain()
    return r, w


async def _maybe_status(r, t=0.3):
    try:
        line = await asyncio.wait_for(r.readline(), t)
        rest = await asyncio.wait_for(r.read(600), t)
        return int(line.split()[1]), rest.decode(errors="replace")
    except asyncio.TimeoutError:
        return None, ""


@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_saturate_protected_priority_stays_fast():
    pytest.skip("superseded: slot-holding saturation cannot be produced from outside; covered by builder in-process backend/tests/test_t11_p3_budgets.py")
    budgets_actor = [acct(f"sat{i}", ["ios"]) for i in range(4)]
    pri = [acct(f"pri{i}", ["ios", "web"]) for i in range(20)]  # 20 x (session start + signout)
    tickets = [make_ticket(acc_email(a)) for a, _ in pri]
    victim, _ = acct("lockme", ["ios"])

    async def go():
        holders = await asyncio.gather(*[_holder(budgets_actor[i % 4][1][0][1], budgets_actor[i % 4][1][0][0],
                                                 f"10.9.{i // 250}.{i % 250}") for i in range(2 * CAP)])
        await asyncio.sleep(1.0)
        sts = await asyncio.gather(*[_maybe_status(r) for r, _ in holders])
        shed = [s for s, body in sts if s == 503]
        retry_after_ok = all("retry-after" in body.lower() and "overloaded" in body for s, body in sts if s == 503)
        held = sum(1 for s, _ in sts if s is None)
        async with httpx.AsyncClient(timeout=10, headers=dh.H) as c:
            t0 = time.perf_counter()
            extra = await c.get(f"{API}/auth/me", headers=dh.auth(pri[0][1][0][1]))
            extra_ms = (time.perf_counter() - t0) * 1000
            sess, outs = [], []
            for (a, ss), tk in zip(pri, tickets):
                t0 = time.perf_counter()
                r = await c.post(f"{API}/auth/session", json={"ticket": tk, "age_confirmed": True, "device": "web"})
                sess.append(((time.perf_counter() - t0) * 1000, r.status_code))
                t0 = time.perf_counter()
                r = await c.post(f"{API}/auth/signout", headers=dh.auth(ss[1][1]))
                outs.append(((time.perf_counter() - t0) * 1000, r.status_code))
            t0 = time.perf_counter()
            rc, _, err = await asyncio.to_thread(lock, victim)
            lock_ms = (time.perf_counter() - t0) * 1000
        for _, w in holders:
            w.close()
        return shed, retry_after_ok, held, extra, extra_ms, sess, outs, rc, lock_ms
    shed, ra_ok, held, extra, extra_ms, sess, outs, rc, lock_ms = asyncio.run(go())
    s95, o95 = p95([m for m, _ in sess]), p95([m for m, _ in outs])
    print(f"holders {2 * CAP}: held {held}, shed 503 {len(shed)} (Retry-After ok {ra_ok}); extra protected GET /me "
          f"-> {extra.status_code} in {extra_ms:.0f} ms retry-after={extra.headers.get('retry-after')}; "
          f"session p95 {s95:.0f} ms statuses {sorted({s for _, s in sess})}; signout p95 {o95:.0f} ms "
          f"{sorted({s for _, s in outs})}; operator lock CLI rc={rc} {lock_ms:.0f} ms (incl. python start)")
    assert held == CAP and len(shed) == CAP and ra_ok
    assert extra.status_code == 503 and extra.headers.get("retry-after") and extra_ms < 500
    assert extra.json()["code"] == "overloaded" and extra.headers["content-type"].startswith("application/problem+json")
    assert all(s == 200 for _, s in sess) and all(s == 200 for _, s in outs), (sess, outs)
    assert s95 < 500 and o95 < 500 and rc == 0


def test_actor_rate_429_others_unaffected_and_413():
    (_, [(_, ta)]), (_, [(_, tb)]) = acct("rateA", ["ios"]), acct("rateB", ["ios"])
    burst = budgets.CLASSES["protected"].actor_burst

    async def go():
        async with httpx.AsyncClient(timeout=20, headers=dh.H, limits=httpx.Limits(max_connections=20)) as c:
            sem = asyncio.Semaphore(20)

            async def one():
                async with sem:
                    return await c.get(f"{API}/auth/me", headers=dh.auth(ta))
            rs = await asyncio.gather(*[one() for _ in range(burst + 60)])
            other = await c.get(f"{API}/auth/me", headers=dh.auth(tb))
            big = await c.patch(f"{API}/auth/devices/x", content=b'{"label":"' + b"x" * (70 * 1024) + b'"}',
                                headers={**dh.auth(tb), "content-type": "application/json"})
            return rs, other, big
    rs, other, big = asyncio.run(go())
    lim = [r for r in rs if r.status_code == 429]
    print(f"actor A {len(rs)} reads: 200={sum(r.status_code == 200 for r in rs)} 429={len(lim)} "
          f"retry-after={lim[0].headers.get('retry-after') if lim else None}; actor B -> {other.status_code}; "
          f"70 KiB body -> {big.status_code} {big.text[:80]}")
    assert lim and all(r.headers.get("retry-after") and r.json()["code"] == "rate_limited" for r in lim)
    assert lim[0].headers["content-type"].startswith("application/problem+json")
    assert other.status_code == 200
    assert big.status_code == 413 and big.json()["code"] == "body_too_large"


def test_campus_nat_300_actors_one_ip_and_me_overhead():
    nat_ip = f"198.51.100.{uuid.uuid4().int % 200 + 20}"
    actors = dh.make_accounts("t11b-nat", 300)
    CREATED.extend(a for a, _ in actors)

    async def go():
        async with httpx.AsyncClient(timeout=20, headers=dh.H, limits=httpx.Limits(max_connections=30)) as c:
            sem = asyncio.Semaphore(30)

            async def one(tok):
                async with sem:
                    rs = [await c.get(f"{API}/auth/me", headers={**dh.auth(tok), "X-Forwarded-For": nat_ip})
                          for _ in range(3)]
                    return [r.status_code for r in rs]
            out = await asyncio.gather(*[one(ss[0][1]) for _, ss in actors])
            lat = []
            for _ in range(200):
                t0 = time.perf_counter()
                await c.get(f"{API}/auth/me", headers=dh.auth(actors[0][1][0][1]))
                lat.append((time.perf_counter() - t0) * 1000)
            return out, lat
    out, lat = asyncio.run(go())
    served = sum(1 for o in out if o == [200, 200, 200])
    print(f"campus NAT {nat_ip}: {served}/300 actors served 3/3; /auth/me 200 calls p50 {statistics.median(lat):.1f} "
          f"ms p95 {p95(lat):.1f} ms (end-to-end incl. middleware; no 'before' build to diff on this pod)")
    assert served == 300, [o for o in out if o != [200, 200, 200]][:5]
