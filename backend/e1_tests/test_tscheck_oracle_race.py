import asyncio
import re

import httpx

from conftest import API, fresh_email, sink_code, xff

ACC = re.compile(r"^acc_[0-9A-HJKMNP-TV-Z]{26}$")


def _norm(r):
    b = re.sub(r'"(request_id|instance|trace_id|timestamp)"\s*:\s*"[^"]*"', '"\\1":"X"', r.text)
    return r.status_code, b


def test_email_request_no_account_oracle():
    import os
    existing = os.environ.get("EXISTING_EMAIL")
    if not existing:
        existing = fresh_email("oracle-has")
        code = sink_code(existing)
        with httpx.Client(timeout=30) as c:
            v = c.post(f"{API}/auth/email/verify", json={"email": existing, "code": code}, headers=xff())
            assert v.status_code == 200
            s = c.post(f"{API}/auth/session", json={"ticket": v.json()["ticket"], "age_confirmed": True}, headers=xff())
            assert s.status_code == 200
    with httpx.Client(timeout=30) as c:
        a = c.post(f"{API}/auth/email/request", json={"email": existing}, headers=xff())
        b = c.post(f"{API}/auth/email/request", json={"email": fresh_email("oracle-none")}, headers=xff())
    print("HAS", a.status_code, a.text[:120], "NONE", b.status_code, b.text[:120])
    assert a.status_code not in (429, 503) and b.status_code not in (429, 503), "provider throttle (env wait)"
    assert _norm(a) == _norm(b)


async def _race():
    email = fresh_email("race10")
    code = sink_code(email)
    async with httpx.AsyncClient(timeout=30) as c:
        v = await c.post(f"{API}/auth/email/verify", json={"email": email, "code": code}, headers=xff())
        assert v.status_code == 200
        t = v.json()["ticket"]
        rs = await asyncio.gather(*[c.post(f"{API}/auth/session", json={"ticket": t, "age_confirmed": True}, headers=xff()) for _ in range(10)])
        ids = []
        for r in rs:
            if r.status_code == 200:
                me = await c.get(f"{API}/auth/me", headers={"x-tribe-app-version": "1.0.0", "Authorization": f"Bearer {r.json()['access_token']}"})
                assert me.status_code == 200
                j = me.json()
                ids.append(j.get("account_id") or j.get("id") or (j.get("account") or {}).get("id"))
    return sorted(r.status_code for r in rs), ids


def test_concurrent_completion_one_account():
    statuses, ids = asyncio.run(_race())
    print("STATUSES", statuses, "IDS", ids)
    assert len(ids) >= 1 and len(set(ids)) == 1, ids
    assert ACC.match(ids[0]), ids[0]


def test_google_exchange_bogus():
    with httpx.Client(timeout=30) as c:
        r = c.post(f"{API}/auth/google/exchange", json={"session_id": "tscheck-bogus-session"}, headers=xff())
    print("GOOGLE", r.status_code, r.text[:200], "set-cookie" in r.headers)
    assert r.status_code == 400 and "Google sign-in didn't finish. Try again." in r.text
    assert "set-cookie" not in r.headers and "ticket" not in r.text and "access_token" not in r.text
