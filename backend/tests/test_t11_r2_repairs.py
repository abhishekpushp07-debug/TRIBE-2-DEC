"""Tribe 11 R2 · self-revoking replays (REQ-2) and slow bodies (CS-159)."""
import pytest  # noqa: E402  T17-R2: the load_isolated marker
import asyncio
import json
import statistics
import sys
import time
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.identity import devices, sessions
from modules.identity.tests.support import MEASURE_DIR, H, app, email_ticket, ident  # noqa: F401
from modules.platform_api import budgets
from modules.platform_api.budgets import BudgetMiddleware
from modules.platform_api.idempotency import IdempotencyMiddleware

A, S, ME, DEV = "/api/v1/auth", "/api/v1/auth/session", "/api/v1/auth/me", "/api/v1/auth/devices"


def _run(fn):
    async def go():
        budgets.reset()
        stack = BudgetMiddleware(IdempotencyMiddleware(app()))
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=stack), base_url="http://t", headers=H) as c:
            return await fn(c, stack)
    return asyncio.run(go())


async def _session(c, sink, email, ip):
    v = await email_ticket(c, sink, email, ip)
    r = await c.post(S, json={"ticket": v["ticket"], "age_confirmed": True}, headers={"x-forwarded-for": ip})
    assert r.status_code == 200, r.text
    return r.json()


def _h(s, key=None):
    return {"authorization": f"Bearer {s['access_token']}", **({"Idempotency-Key": key} if key else {})}


def _count_revokes(monkeypatch):
    calls, real = [], sessions.revoke_family

    async def counted(d, session_id, reason):
        calls.append(session_id)
        await asyncio.sleep(0.05)  # keep the first try in flight while the concurrent ones arrive
        return await real(d, session_id, reason)
    monkeypatch.setattr(sessions, "revoke_family", counted)
    monkeypatch.setattr(devices, "revoke_family", counted)  # devices imports it by name
    return calls


def _check_self_revoking(ident, monkeypatch, label, request):  # noqa: F811
    _db, sink, _ = ident
    calls = _count_revokes(monkeypatch)
    key = f"r2-{label}-key-000001"

    async def f(c, _stack):
        s = await _session(c, sink, f"r2-{label}@example.com", "9.8.1.1")
        burst = await asyncio.gather(*[request(c, s, _h(s, key)) for _ in range(3)])
        seq = [await request(c, s, _h(s, key)) for _ in range(2)]
        fresh = await request(c, s, _h(s, f"r2-{label}-other-0001"))
        return s, burst, seq, fresh
    _s, burst, seq, fresh = _run(f)
    statuses = [r.status_code for r in burst + seq]
    assert 401 not in statuses and set(statuses) <= {200, 409}, statuses
    for r in burst + seq:
        if r.status_code == 409:
            assert r.json()["code"] == "idempotency_in_progress" and r.headers["retry-after"] == "1"
    first = next(r for r in burst if r.status_code == 200 and "idempotent-replayed" not in r.headers)
    assert all(r.status_code == 200 and r.headers["idempotent-replayed"] == "true" and r.content == first.content
               for r in seq)
    assert len(calls) == 1  # one effect
    assert fresh.status_code == 401  # a revoked token with a new key: exactly as before
    return {"statuses": statuses, "effects": len(calls), "new_key_after_revoke": fresh.status_code}


def test_signout_replays_after_it_revoked_its_own_token(ident, monkeypatch):  # noqa: F811
    out = _check_self_revoking(ident, monkeypatch, "signout", lambda c, s, h: c.post(f"{A}/signout", headers=h))
    (MEASURE_DIR / "t11_r2_signout.json").write_text(json.dumps(out))


def test_ending_own_current_device_replays(ident, monkeypatch):  # noqa: F811
    out = _check_self_revoking(ident, monkeypatch, "devend",
                               lambda c, s, h: c.delete(f"{DEV}/{s['session_id']}", headers=h))
    (MEASURE_DIR / "t11_r2_device_end.json").write_text(json.dumps(out))


def test_one_actor_never_replays_anothers_receipt(ident, monkeypatch):  # noqa: F811
    _db, sink, _ = ident
    calls = _count_revokes(monkeypatch)
    key = "r2-shared-key-000001"

    async def f(c, _stack):
        a = await _session(c, sink, "r2-a@example.com", "9.8.2.1")
        b = await _session(c, sink, "r2-b@example.com", "9.8.2.2")
        a_dead = await _session(c, sink, "r2-a@example.com", "9.8.2.3")
        await c.post(f"{A}/signout", headers=_h(a_dead))  # a revoked token of A's, no key
        rb = await c.post(f"{A}/signout", headers=_h(b, key))  # B's receipt under the key
        ra = await c.post(f"{A}/signout", headers=_h(a, key))  # A, live, the same key
        rdead = await c.post(f"{A}/signout", headers=_h(a_dead, key))  # A's revoked token, the same key
        return rb, ra, rdead
    rb, ra, rdead = _run(f)
    assert rb.status_code == 200 and ra.status_code == 200
    assert "idempotent-replayed" not in ra.headers and len(calls) == 3  # A ran its own sign-out, no replay of B's
    assert rdead.status_code == 401 and "idempotent-replayed" not in rdead.headers


# ------------------------------------------------------------------------------------------------- slow bodies
async def _slow_body(stack, token, path=f"{DEV}/signout-others"):
    sent = []

    async def receive():
        await asyncio.sleep(3600)  # the body never arrives

    async def send(m):
        sent.append(m)
    scope = {"type": "http", "method": "POST", "path": path, "raw_path": path.encode(), "query_string": b"",
             "headers": [(b"content-type", b"application/json"), (b"content-length", b"64"),
                         (b"authorization", f"Bearer {token}".encode()), (b"x-forwarded-for", b"203.0.113.9")],
             "client": ("203.0.113.9", 1), "server": ("t", 80), "scheme": "http", "http_version": "1.1",
             "root_path": ""}
    await stack(scope, receive, send)
    body = json.loads(b"".join(m.get("body", b"") for m in sent if m["type"] == "http.response.body"))
    return sent[0]["status"], body.get("code"), dict(sent[0]["headers"]).get(b"content-type")


@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_slow_bodies_hold_no_slot_and_end_with_408(ident, monkeypatch):  # noqa: F811
    _db, sink, _ = ident
    monkeypatch.setattr(budgets, "BODY_DEADLINE", 1.0)  # 5 s in production; 1 s keeps the test short

    async def f(c, stack):
        attacker = await _session(c, sink, "r2-slow@example.com", "9.8.3.1")
        user = await _session(c, sink, "r2-user@example.com", "9.8.3.2")
        cap = budgets.CLASSES["protected"].cap
        slow = [asyncio.ensure_future(_slow_body(stack, attacker["access_token"])) for _ in range(cap)]
        await asyncio.sleep(0.1)
        lat, codes = [], []
        for _ in range(40):  # normal protected traffic while 64 slow bodies are open
            t = time.perf_counter()
            r = await c.get(ME, headers=_h(user))
            lat.append((time.perf_counter() - t) * 1000)
            codes.append(r.status_code)
        t0 = time.perf_counter()
        ended = await asyncio.gather(*slow)
        waited = time.perf_counter() - t0
        pad = "x" * (budgets.CLASSES["protected"].body - 200)

        async def chunks():  # a near-limit body that arrives in pieces within the deadline
            yield b'{"label": "Near limit", "pad": "'
            for i in range(0, len(pad), 16000):
                await asyncio.sleep(0.05)
                yield pad[i:i + 16000].encode()
            yield b'"}'
        near = await c.patch(f"{DEV}/{user['session_id']}", content=chunks(),
                             headers={**_h(user), "content-type": "application/json"})
        return cap, lat, codes, ended, waited, near
    cap, lat, codes, ended, waited, near = _run(f)
    p95 = statistics.quantiles(lat, n=20)[18]
    assert codes == [200] * 40  # 0 shed: slow bodies hold no class slot
    assert p95 < 200
    assert all(e == (408, "request_timeout", b"application/problem+json") for e in ended)
    assert near.status_code not in (408, 413, 503, 504), near.status_code  # reached the handler as before
    (MEASURE_DIR / "t11_r2_slow.json").write_text(json.dumps({
        "slow_body_sockets": cap, "normal_requests": len(codes), "normal_served": codes.count(200),
        "normal_shed_503": codes.count(503), "normal_p95_ms": round(p95, 1), "slow_answer": "408 request_timeout",
        "slow_released_within_s": round(waited, 2), "near_limit_body_status": near.status_code}))
