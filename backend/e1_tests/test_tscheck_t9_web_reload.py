import httpx

from devhelp import API, H, make_account
from t9b import ORIGIN, acc_email, lock, make_ticket

WEB = {**H, "x-tribe-transport": "cookie"}


def _web_session():
    acc, _ = make_account("web", [])
    c = httpx.Client(timeout=20)
    s = c.post(f"{API}/auth/session", json={"ticket": make_ticket(acc_email(acc)), "age_confirmed": True},
               headers={**WEB, "Origin": ORIGIN})
    assert s.status_code == 200, s.status_code
    assert "access_token" not in s.json() and "refresh_token" not in s.json()
    sc = s.headers.get_list("set-cookie")
    assert all("HttpOnly" in x and "Secure" in x for x in sc) and len(sc) == 2
    rt = next(x.split(";")[0].split("=", 1)[1] for x in sc if x.startswith("tribe_rt="))
    c.close()
    return acc, rt


def _refresh(rt, origin=ORIGIN):
    h = dict(WEB)
    if origin:
        h["Origin"] = origin
    with httpx.Client(timeout=20, cookies={"tribe_rt": rt}) as c:  # no tribe_at: access cookie deleted
        return c.post(f"{API}/auth/refresh", headers=h)


def test_restore_with_refresh_cookie_only():
    acc, rt = _web_session()
    with httpx.Client(timeout=20, cookies={"tribe_rt": rt}) as c:
        assert c.get(f"{API}/auth/me", headers=WEB).status_code == 401
    r = _refresh(rt)
    assert r.status_code == 200, r.text[:200]
    b = r.json()
    assert b.get("csrf_token") and b.get("session_id")
    assert not {"access_token", "refresh_token"} & set(b)
    sc = r.headers.get_list("set-cookie")
    assert any(x.startswith("tribe_at=") for x in sc) and all("HttpOnly" in x and "Secure" in x for x in sc)
    at = next(x.split(";")[0].split("=", 1)[1] for x in sc if x.startswith("tribe_at="))
    with httpx.Client(timeout=20, cookies={"tribe_at": at}) as c:
        assert c.get(f"{API}/auth/me", headers=WEB).status_code == 200
        no_csrf = c.post(f"{API}/auth/signout", headers={**WEB, "Origin": ORIGIN})
        assert no_csrf.status_code == 403, no_csrf.status_code
        assert c.get(f"{API}/auth/me", headers=WEB).status_code == 200


def test_foreign_or_missing_origin_refused():
    _, rt = _web_session()
    assert _refresh(rt, "https://evil.example.com").status_code == 403
    assert _refresh(rt, None).status_code == 403
    assert _refresh(rt).status_code == 200  # token wasn't consumed by the refused calls


def test_locked_account_cannot_restore():
    acc, rt = _web_session()
    assert lock(acc)[0] == 0
    r = _refresh(rt)
    assert r.status_code == 401, r.status_code
    assert "csrf_token" not in r.text
