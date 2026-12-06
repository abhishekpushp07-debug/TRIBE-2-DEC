import httpx
from conftest import API, fresh_email, sink_code, xff


def test_never_requested_code_distinct_message():
    with httpx.Client(timeout=30) as c:
        r = c.post(f"{API}/auth/email/verify", json={"email": fresh_email("noreq"), "code": "123456"}, headers=xff())
        print("never-requested:", r.status_code, r.text[:200])
        assert r.status_code in (400, 410)
        assert "new" in r.text.lower(), r.text[:200]
        e = fresh_email("wrong"); code = sink_code(e)
        w = c.post(f"{API}/auth/email/verify", json={"email": e, "code": "000000" if code != "000000" else "111111"}, headers=xff())
        print("wrong:", w.status_code, w.text[:200])
        assert w.text != r.text, "same message for wrong and missing code"


def test_under18_decline_creates_no_account():
    e = fresh_email("u18")
    with httpx.Client(timeout=30) as c:
        v = c.post(f"{API}/auth/email/verify", json={"email": e, "code": sink_code(e)}, headers=xff())
        assert v.status_code == 200 and v.json()["needs_age_confirmation"] is True
        d = c.post(f"{API}/auth/session", json={"ticket": v.json()["ticket"], "age_confirmed": False}, headers=xff())
        print("decline:", d.status_code, d.text[:200])
        assert d.status_code in (400, 403, 422)
        v2 = c.post(f"{API}/auth/email/verify", json={"email": e, "code": sink_code(e)}, headers=xff())
        assert v2.status_code == 200 and v2.json()["needs_age_confirmation"] is True, "account persisted after decline"
