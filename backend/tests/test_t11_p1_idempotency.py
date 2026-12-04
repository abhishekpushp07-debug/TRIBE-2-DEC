"""Tribe 11 P1 · CS-157 idempotent mutations (REQ-1-5, JRN-1-3, Q-1)."""
import asyncio
import json
import sys
from pathlib import Path

import httpx
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.identity import devices
from modules.identity.tests.support import MEASURE_DIR, H, app, email_ticket, ident  # noqa: F401
from modules.platform_api import idempotency
from modules.platform_api.idempotency import IdempotencyMiddleware

DEV, S = "/api/v1/auth/devices", "/api/v1/auth/session"
KEY = "jrn1-rename-key-0001"


def _run(fn):
    async def go():
        a = app()
        a.add_middleware(IdempotencyMiddleware)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url="http://t", headers=H) as c:
            return await fn(c)
    return asyncio.run(go())


async def _signed_in(c, sink, email):
    v = await email_ticket(c, sink, email)
    r = await c.post(S, json={"ticket": v["ticket"], "age_confirmed": True, "device": "ios"})
    assert r.status_code == 200, r.text
    return r.json()


def _auth(s):
    return {"authorization": f"Bearer {s['access_token']}"}


def _count(monkeypatch, fail_first=False):
    calls, real = [], devices.rename

    async def counted(*a, **k):
        calls.append(1)
        if fail_first and len(calls) == 1:
            raise RuntimeError("synthetic crash")
        return await real(*a, **k)
    monkeypatch.setattr(devices, "rename", counted)
    return calls


def test_jrn1_q1_concurrent_and_repeated_same_key_one_effect(ident, monkeypatch):  # noqa: F811
    _db, sink, _ = ident
    calls = _count(monkeypatch)

    async def f(c):
        s = await _signed_in(c, sink, "p1-jrn1@example.com")
        h, url = {**_auth(s), "Idempotency-Key": KEY}, f"{DEV}/{s['session_id']}"
        burst = await asyncio.gather(*[c.patch(url, json={"label": "Phone"}, headers=h) for _ in range(50)])
        three = await asyncio.gather(*[c.patch(url, json={"label": "Phone"}, headers=h) for _ in range(3)])
        two = [await c.patch(url, json={"label": "Phone"}, headers=h) for _ in range(2)]
        return burst, three + two
    burst, repeats = _run(f)
    ok = [r for r in burst if r.status_code == 200]
    busy = [r for r in burst if r.status_code == 409]
    assert len(ok) + len(busy) == 50 and ok
    for r in busy:
        assert r.json()["code"] == "idempotency_in_progress" and r.headers["retry-after"] == "1"
        assert r.headers["content-type"] == "application/problem+json"
    first = next(r for r in ok if "idempotent-replayed" not in r.headers)
    for r in [*ok, *repeats]:
        assert r.status_code == 200 and r.content == first.content
    assert all(r.headers["idempotent-replayed"] == "true" for r in repeats)
    assert len(calls) == 1  # Q-1: 0 duplicate effects
    (MEASURE_DIR / "t11_q1.json").write_text(json.dumps({"concurrent": 50, "repeats": 5, "effects": len(calls),
                                                         "duplicates": len(calls) - 1, "served_200": len(ok),
                                                         "in_progress_409": len(busy)}))


def test_jrn2_same_key_different_body_conflicts_and_changes_nothing(ident, monkeypatch):  # noqa: F811
    _db, sink, _ = ident
    calls = _count(monkeypatch)

    async def f(c):
        s = await _signed_in(c, sink, "p1-jrn2@example.com")
        h, url = {**_auth(s), "Idempotency-Key": KEY}, f"{DEV}/{s['session_id']}"
        one = await c.patch(url, json={"label": "First"}, headers=h)
        two = await c.patch(url, json={"label": "Second"}, headers=h)
        listed = await c.get(DEV, headers=_auth(s))
        return one, two, listed.json()
    one, two, listed = _run(f)
    assert one.status_code == 200 and two.status_code == 409 and len(calls) == 1
    body = two.json()
    assert body["code"] == "idempotency_conflict" and body["status"] == 409 and body["type"] == "about:blank"
    assert [d["label"] for d in listed["devices"]] == ["First"]


def test_jrn3_no_header_unchanged_and_bad_key_refused(ident, monkeypatch):  # noqa: F811
    _db, sink, _ = ident
    calls = _count(monkeypatch)

    async def f(c):
        s = await _signed_in(c, sink, "p1-jrn3@example.com")
        url = f"{DEV}/{s['session_id']}"
        plain = [await c.patch(url, json={"label": "Same"}, headers=_auth(s)) for _ in range(2)]
        bad = await c.patch(url, json={"label": "Same"}, headers={**_auth(s), "Idempotency-Key": "short"})
        return plain, bad
    plain, bad = _run(f)
    assert [r.status_code for r in plain] == [200, 200] and len(calls) == 2
    assert all("idempotent-replayed" not in r.headers for r in plain)
    assert bad.status_code == 400 and bad.json()["code"] == "invalid_idempotency_key" and len(calls) == 2


def test_anonymous_session_replays_tokens_encrypted_at_rest_kept_24h(ident):  # noqa: F811
    db, sink, _ = ident

    async def f(c):
        v = await email_ticket(c, sink, "p1-anon@example.com")
        h = {"Idempotency-Key": "anon-session-key-0001"}
        body = {"ticket": v["ticket"], "age_confirmed": True}
        one = await c.post(S, json=body, headers=h)
        two = await c.post(S, json=body, headers=h)
        sid = one.json()["session_id"]
        n = await idempotency_db(db).identity_sessions.count_documents({"_id": sid})
        doc = await idempotency_db(db)[idempotency.COLLECTION].find_one({"route": "identity.session.start"})
        await idempotency.ensure_indexes(idempotency_db(db))  # what the identity router's startup runs
        idx = await idempotency_db(db)[idempotency.COLLECTION].index_information()
        return one, two, n, doc, idx
    one, two, n, doc, idx = _run(f)
    assert one.status_code == 200 and two.status_code == 200 and two.content == one.content and n == 1
    assert two.headers["idempotent-replayed"] == "true"
    raw = json.dumps(doc, default=str)
    for secret in (one.json()["access_token"], one.json()["refresh_token"], "p1-anon"):
        assert secret not in raw  # tokens encrypted, subject only hashed
    assert doc["_id"] and doc["state"] == "done"
    assert round((doc["expires_at"] - doc["claimed_at"]).total_seconds()) == 24 * 3600
    assert any(v.get("expireAfterSeconds") == 0 and v["key"] == [("expires_at", 1)] for v in idx.values())


def test_scope_is_per_actor_and_crash_frees_the_key(ident, monkeypatch):  # noqa: F811
    _db, sink, _ = ident
    calls = _count(monkeypatch, fail_first=True)

    async def f(c):
        a = await _signed_in(c, sink, "p1-a@example.com")
        b = await _signed_in(c, sink, "p1-b@example.com")
        with pytest.raises(RuntimeError):
            await c.patch(f"{DEV}/{a['session_id']}", json={"label": "A"}, headers={**_auth(a), "Idempotency-Key": KEY})
        ra = await c.patch(f"{DEV}/{a['session_id']}", json={"label": "A"}, headers={**_auth(a), "Idempotency-Key": KEY})
        rb = await c.patch(f"{DEV}/{b['session_id']}", json={"label": "A"}, headers={**_auth(b), "Idempotency-Key": KEY})
        return ra, rb
    ra, rb = _run(f)
    assert ra.status_code == 200 and rb.status_code == 200 and len(calls) == 3
    assert "idempotent-replayed" not in ra.headers and "idempotent-replayed" not in rb.headers


def test_code_request_ignores_the_header(ident):  # noqa: F811
    _db, sink, _ = ident

    async def f(c):
        h = {"Idempotency-Key": "code-request-key-001", "x-forwarded-for": "9.9.9.8"}
        return [await c.post("/api/v1/auth/email/request", json={"email": "p1-code@example.com"}, headers=h)
                for _ in range(2)]
    rs = _run(f)
    assert all(r.status_code == 200 and "idempotent-replayed" not in r.headers for r in rs) and len(sink) == 2


def idempotency_db(_db):
    from modules.identity.routes import db
    return db()
