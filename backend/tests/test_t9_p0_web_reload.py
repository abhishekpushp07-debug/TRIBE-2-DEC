"""Tribe 9 P0 (REQ-1, REQ-2, JRN-1 API lines): a web session survives a reload after the access cookie expires."""
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.identity.tests.support import WEB_ORIGIN, email_ticket, ident, run  # noqa: E402,F401

S, R, ME, OUT = "/api/v1/auth/session", "/api/v1/auth/refresh", "/api/v1/auth/me", "/api/v1/auth/signout"
W = {"x-tribe-transport": "cookie", "origin": WEB_ORIGIN}


def cookies(resp) -> dict:
    out = {}
    for h in resp.headers.get_list("set-cookie"):
        name, _, rest = h.partition("=")
        out[name] = (rest.split(";")[0], h)
    return out


def jar(ck) -> dict:
    return {"cookie": "; ".join(f"{k}={v[0]}" for k, v in ck.items() if v[0])}


def test_reload_after_access_expiry_restores_session_and_csrf(ident):
    db, sink, _ = ident

    async def go(c):
        v = await email_ticket(c, sink, "reload@example.com")
        s = await c.post(S, json={"ticket": v["ticket"], "age_confirmed": True, "device": "web"}, headers=W)
        first = cookies(s)
        db.identity_tokens.update_many({"kind": "access"}, {"$set": {"expires_at": datetime.now(timezone.utc) - timedelta(seconds=1)}})
        reload_me = await c.get(ME, headers={**W, **jar(first)})  # the reloaded page: no CSRF token in memory
        r = await c.post(R, headers={**W, **jar(first)})  # cookie refresh, allowlisted Origin, no CSRF header
        fresh = cookies(r)
        me = await c.get(ME, headers={**W, **jar(fresh)})
        no_csrf = await c.post(OUT, headers={**W, **jar(fresh)})
        signout = await c.post(OUT, headers={**W, **jar(fresh), "x-csrf-token": r.json()["csrf_token"]})
        return s, reload_me, r, fresh, me, no_csrf, signout
    s, reload_me, r, fresh, me, no_csrf, signout = run(go)
    assert reload_me.status_code == 401  # the expired access cookie alone is signed out
    body = r.json()
    assert r.status_code == 200 and body["csrf_token"] and body["session_id"] == s.json()["session_id"]
    assert "access_token" not in body and "refresh_token" not in body  # REQ-2: never readable by JS
    for name in ("tribe_at", "tribe_rt"):
        assert "HttpOnly" in fresh[name][1] and "Secure" in fresh[name][1], name
    assert me.status_code == 200 and me.json()["csrf_token"] == body["csrf_token"]
    assert me.json()["account"]["email_masked"] == "r…@example.com"
    assert no_csrf.status_code == 403  # JRN-1: a state-changing request without the CSRF token is still 403
    assert signout.status_code == 200


def test_cookie_refresh_needs_an_allowlisted_origin_and_a_matching_csrf_if_sent(ident):
    db, sink, _ = ident

    async def go(c):
        v = await email_ticket(c, sink, "origin@example.com")
        s = await c.post(S, json={"ticket": v["ticket"], "age_confirmed": True, "device": "web"}, headers=W)
        j = jar(cookies(s))
        no_origin = await c.post(R, headers={"x-tribe-transport": "cookie", **j})
        evil = await c.post(R, headers={**W, **j, "origin": "https://evil.example.invalid"})
        null = await c.post(R, headers={**W, **j, "origin": "null"})
        wrong = await c.post(R, headers={**W, **j, "x-csrf-token": "wrong"})
        return no_origin, evil, null, wrong, db.identity_tokens.count_documents({"kind": "refresh", "used_at": {"$ne": None}})
    no_origin, evil, null, wrong, used = run(go)
    for r in (no_origin, evil, null, wrong):
        assert r.status_code == 403 and r.headers["content-type"] == "application/problem+json"
        assert "set-cookie" not in r.headers
    assert used == 0  # nothing rotated
