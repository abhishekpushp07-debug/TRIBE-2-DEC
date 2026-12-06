"""Tribe 8 P4 (REQ-4..6, REQ-13..18; CS-001, CS-002; JRN-2/3/6/7/8 backend half; Q-2, Q-5)."""
import asyncio
import json
import statistics
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from modules.identity import sessions
from modules.identity.tests.support import WEB_ORIGIN, app, client, code_from, email_ticket, ident, run  # noqa: F401

S, R, ME = "/api/v1/auth/session", "/api/v1/auth/refresh", "/api/v1/auth/me"
MEASURE = Path("/tmp/tribe8_measure")


def bearer(tok):
    return {"authorization": f"Bearer {tok}"}


def test_new_email_account_needs_18_plus_then_signs_in(ident):
    db, sink, _ = ident

    async def go(c):
        v = await email_ticket(c, sink, "Asha@Example.com")
        assert v["needs_age_confirmation"] is True
        need = await c.post(S, json={"ticket": v["ticket"], "device": "ios"})
        ok = await c.post(S, json={"ticket": v["ticket"], "age_confirmed": True, "device": "ios"})
        me = await c.get(ME, headers=bearer(ok.json()["access_token"]))
        return need, ok, me
    need, ok, me = run(go)
    assert need.status_code == 409 and need.json()["needs_age_confirmation"] is True
    body = ok.json()
    assert ok.status_code == 200 and body["created"] is True and body["expires_in"] == 900
    assert len(body["access_token"]) == 43 and len(body["refresh_token"]) == 43  # 256-bit, base64url
    assert body["account"]["id"].startswith("acc_") and body["account"]["email_masked"] == "a…@example.com"
    assert me.status_code == 200 and me.json()["account"] == body["account"] and "csrf_token" not in me.json()
    acc = db.identity_accounts.find_one()
    assert acc["age_state"] == "AGE_DECLARED" and "birth" not in str(acc)
    stored = str(list(db.identity_tokens.find())) + str(list(db.identity_sessions.find()))
    assert body["access_token"] not in stored and body["refresh_token"] not in stored  # digests only
    assert db.identity_sessions.find_one()["device"] == "ios"


def test_declining_18_plus_creates_nothing(ident):
    db, sink, _ = ident

    async def go(c):
        v = await email_ticket(c, sink, "young@example.com")
        no = await c.post(S, json={"ticket": v["ticket"], "age_confirmed": False})
        retry = await c.post(S, json={"ticket": v["ticket"], "age_confirmed": True})
        return no, retry
    no, retry = run(go)
    assert no.status_code == 403 and no.json()["title"] == "Tribe is for students aged 18 and over"
    assert retry.status_code == 400  # the declined ticket is spent
    assert db.identity_accounts.count_documents({}) == 0 and db.identity_sessions.count_documents({}) == 0


def test_google_with_same_email_opens_the_same_account(ident):
    db, sink, users = ident
    users["sid-g"] = {"id": "g-sub-77", "email": "Mira@Example.com"}

    async def go(c):
        v = await email_ticket(c, sink, "mira@example.com")
        first = (await c.post(S, json={"ticket": v["ticket"], "age_confirmed": True})).json()
        g = (await c.post("/api/v1/auth/google/exchange", json={"session_id": "sid-g"})).json()
        second = await c.post(S, json={"ticket": g["ticket"]})  # no 18+ step for an existing account
        return first, g, second
    first, g, second = run(go)
    assert g["needs_age_confirmation"] is False and second.status_code == 200
    assert second.json()["account"]["id"] == first["account"]["id"] and second.json()["created"] is False
    assert db.identity_accounts.count_documents({}) == 1
    assert {i["_id"] for i in db.identity_identities.find()} == {"email_otp:mira@example.com", "google:g-sub-77"}


def test_q2_one_account_under_50_identical_completions_20_rounds(ident):
    """Q-2 / CS-001 / JRN-7: 50 clients send the same completion at once, 20 rounds."""
    db, sink, _ = ident
    rounds = []

    async def go(c):
        for n in range(20):
            v = await email_ticket(c, sink, f"race{n}@example.com", ip=f"10.0.{n}.1")
            rs = await asyncio.gather(*[c.post(S, json={"ticket": v["ticket"], "age_confirmed": True}) for _ in range(50)])
            assert all(r.status_code == 200 for r in rs), [r.status_code for r in rs]
            mes = await asyncio.gather(*[c.get(ME, headers=bearer(r.json()["access_token"])) for r in rs])
            rounds.append({"accounts": len({r.json()["account"]["id"] for r in rs}),
                           "created_flags": sum(r.json()["created"] for r in rs),
                           "sessions_valid_for_it": sum(m.status_code == 200 and m.json()["account"]["id"] == rs[0].json()["account"]["id"] for m in mes)})
    run(go)
    assert all(r == {"accounts": 1, "created_flags": 1, "sessions_valid_for_it": 50} for r in rounds), rounds
    assert db.identity_accounts.count_documents({}) == 20 and db.identity_sessions.count_documents({}) == 1000
    MEASURE.mkdir(exist_ok=True)
    (MEASURE / "q2.json").write_text(json.dumps({"rounds": 20, "concurrent": 50, "accounts_per_identity": [r["accounts"] for r in rounds],
                                                 "sessions_valid": sum(r["sessions_valid_for_it"] for r in rounds)}))


def test_ticket_window_closes_after_grace(ident, monkeypatch):
    db, sink, _ = ident
    monkeypatch.setattr(sessions, "GRACE", timedelta(milliseconds=200))

    async def go(c):
        v = await email_ticket(c, sink, "late@example.com")
        a = await c.post(S, json={"ticket": v["ticket"], "age_confirmed": True})
        await asyncio.sleep(0.4)
        b = await c.post(S, json={"ticket": v["ticket"], "age_confirmed": True})  # a mismatched, late retry
        return a, b
    a, b = run(go)
    assert a.status_code == 200 and b.status_code == 400 and db.identity_sessions.count_documents({}) == 1


def test_refresh_rotation_grace_and_reuse_revokes_family(ident, monkeypatch):
    """CS-002 / JRN-8: rotate; immediate replay returns the same pair; a later replay ends the family."""
    db, sink, _ = ident
    monkeypatch.setattr(sessions, "GRACE", timedelta(milliseconds=300))

    async def go(c):
        v = await email_ticket(c, sink, "rot@example.com")
        s1 = (await c.post(S, json={"ticket": v["ticket"], "age_confirmed": True})).json()
        r1, r1_again = await asyncio.gather(c.post(R, json={"refresh_token": s1["refresh_token"]}),
                                            c.post(R, json={"refresh_token": s1["refresh_token"]}))
        rows = db.identity_tokens.count_documents({})
        me_new = await c.get(ME, headers=bearer(r1.json()["access_token"]))
        await asyncio.sleep(0.5)
        late = await c.post(R, json={"refresh_token": s1["refresh_token"]})
        after = [await c.get(ME, headers=bearer(t)) for t in (s1["access_token"], r1.json()["access_token"])]
        nxt = await c.post(R, json={"refresh_token": r1.json()["refresh_token"]})
        return s1, r1, r1_again, rows, me_new, late, after, nxt
    s1, r1, r1_again, rows, me_new, late, after, nxt = run(go)
    assert r1.status_code == r1_again.status_code == 200
    p1 = (r1.json()["access_token"], r1.json()["refresh_token"])
    assert p1 == (r1_again.json()["access_token"], r1_again.json()["refresh_token"])  # REQ-15: the same pair
    assert p1[1] != s1["refresh_token"] and rows == 4  # 2 durable rows per rotation (first pair + one rotation)
    assert me_new.status_code == 200
    assert late.status_code == 401 and [a.status_code for a in after] == [401, 401] and nxt.status_code == 401
    sess = db.identity_sessions.find_one()
    assert sess["revoke_reason"] == "refresh_reuse" and db.identity_tokens.count_documents({}) == 0
    assert db.identity_accounts.find_one()["policy_epoch"] == 1


def test_expired_access_is_anonymous_and_require_actor_is_401_problem(ident):
    db, sink, _ = ident

    async def go(c):
        v = await email_ticket(c, sink, "exp@example.com")
        s = (await c.post(S, json={"ticket": v["ticket"], "age_confirmed": True})).json()
        db.identity_tokens.update_many({"kind": "access"}, {"$set": {"expires_at": datetime.now(timezone.utc) - timedelta(seconds=1)}})
        return [await c.get(ME, headers=h) for h in (bearer(s["access_token"]), bearer("garbage"), {})]
    for r in run(go):
        assert r.status_code == 401 and r.headers["content-type"].startswith("application/problem+json")


def _cookies(resp) -> dict:
    out = {}
    for h in resp.headers.get_list("set-cookie"):
        name, _, rest = h.partition("=")
        out[name] = (rest.split(";")[0], h)
    return out


def test_web_transport_cookie_flags_origin_and_csrf(ident):
    db, sink, _ = ident
    W = {"x-tribe-transport": "cookie", "origin": WEB_ORIGIN}

    async def go(c):
        v = await email_ticket(c, sink, "web@example.com")
        s = await c.post(S, json={"ticket": v["ticket"], "age_confirmed": True, "device": "web"}, headers=W)
        ck = _cookies(s)
        jar = {"cookie": f"tribe_at={ck['tribe_at'][0]}; tribe_rt={ck['tribe_rt'][0]}"}
        me = await c.get(ME, headers={**W, **jar})
        evil = await c.get(ME, headers={**jar, "origin": "https://evil.example.invalid"})
        no_csrf = await c.post(R, headers={**W, **jar})
        ok = await c.post(R, headers={**W, **jar, "x-csrf-token": s.json()["csrf_token"]})
        return s, ck, me, evil, no_csrf, ok
    s, ck, me, evil, no_csrf, ok = run(go)
    body = s.json()
    assert s.status_code == 200 and "access_token" not in body and "refresh_token" not in body and body["csrf_token"]
    for name, path in (("tribe_at", "Path=/api"), ("tribe_rt", "Path=/api/v1/auth")):
        h = ck[name][1]
        assert "HttpOnly" in h and "Secure" in h and "SameSite=lax" in h and path in h, h
    assert me.status_code == 200 and me.json()["csrf_token"] == body["csrf_token"]
    assert evil.status_code == 401  # a foreign origin never rides the cookie
    # T9-P0: refresh from an allowlisted Origin works without the (lost-on-reload) CSRF token and hands out a new one
    assert no_csrf.status_code == 200 and no_csrf.json()["csrf_token"] and ok.status_code == 200 and "tribe_at" in _cookies(ok)


def test_flags_off_close_session_routes(ident):
    from modules.identity.tests.support import set_flag
    db, _, _ = ident
    for k in ("identity.email_otp", "identity.google"):
        set_flag(db, k, False)
    assert run(lambda c: c.post(S, json={"ticket": "x" * 43})).status_code == 404


@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_q5_verify_to_session_p95(ident):
    """Q-5: server-side ms from code verify to session issued, 200 synthetic runs."""
    db, sink, _ = ident
    ms = []

    async def go(c):
        for n in range(200):
            email, ip = f"speed{n}@example.com", f"10.9.{n // 10}.{n % 10}"
            assert (await c.post("/api/v1/auth/email/request", json={"email": email}, headers={"x-forwarded-for": ip})).status_code == 200
            code = code_from(sink[-1])
            t0 = time.perf_counter()
            v = await c.post("/api/v1/auth/email/verify", json={"email": email, "code": code}, headers={"x-forwarded-for": ip})
            s = await c.post(S, json={"ticket": v.json()["ticket"], "age_confirmed": True})
            ms.append((time.perf_counter() - t0) * 1000)
            assert s.status_code == 200
    run(go)
    q = statistics.quantiles(ms, n=100)
    out = {"runs": len(ms), "p50_ms": round(q[49], 2), "p95_ms": round(q[94], 2), "p99_ms": round(q[98], 2), "max_ms": round(max(ms), 2)}
    MEASURE.mkdir(exist_ok=True)
    (MEASURE / "q5.json").write_text(json.dumps(out))
    assert out["p95_ms"] <= 300, out


@pytest.mark.parametrize("bad", [0, -1])
def test_lifetimes_are_positive(bad):
    assert sessions.ACCESS_TTL.total_seconds() > bad and sessions.REFRESH_IDLE.total_seconds() > bad
