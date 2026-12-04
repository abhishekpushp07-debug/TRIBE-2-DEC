"""T12 JRN-1/2 REQ-1..5: client build policy (live + in-process test registry) and old payload shapes."""
import sys
from datetime import date

import httpx
import pytest

sys.path.insert(0, "/app/backend/e1_tests")
import devhelp as dh  # noqa: E402
from modules.platform_api import builds  # noqa: E402

API = dh.API
ACC = []


@pytest.fixture(scope="module")
def tok():
    aid, sess = dh.make_account("t12b", ["ios"])
    ACC.append(aid)
    yield sess[0]
    dh.delete_accounts(ACC)


def test_registry_shipped_only_current():
    assert {(b.version, b.stage) for b in builds.REGISTRY} == {("1.0.0", "current")}
    assert {b.platform for b in builds.REGISTRY} == {"ios", "android", "web"}


def test_live_current_unknown_missing(tok):
    sid, t = tok
    with httpx.Client(timeout=15) as c:
        r = c.get(f"{API}/auth/me", headers=dh.auth(t))
        assert r.status_code == 200 and "deprecation" not in r.headers, r.status_code
        for hdr in ({"Authorization": f"Bearer {t}"}, {"Authorization": f"Bearer {t}", "x-tribe-app-version": "0.1.0"},
                    {"Authorization": f"Bearer {t}", "x-tribe-app-version": "garbage!!"}):
            r = c.get(f"{API}/auth/me", headers=hdr)
            # identity flags are version gated: unknown/missing -> canonical 404, never 426/5xx
            assert r.status_code == 404, (hdr.get("x-tribe-app-version"), r.status_code)
            assert r.headers["content-type"].startswith("application/problem+json")
            assert "deprecation" not in r.headers
            w = c.post(f"{API}/auth/signout", headers=hdr)
            assert w.status_code in (404, 401) and w.status_code != 426


def _scope(m, p):
    return {"method": m, "path": p}


def test_inprocess_deprecated_and_blocked(monkeypatch):
    reg = (*builds._all("1.0.0", "current", date(2027, 12, 31)),
           *builds._all("0.9.0", "deprecated", date(2027, 3, 1), date(2026, 6, 1)),
           *builds._all("0.8.0", "blocked", date(2026, 1, 1)))
    builds.validate(reg)
    monkeypatch.setattr(builds, "REGISTRY", reg)
    import modules.identity.routes  # noqa: F401  registers EXEMPT
    pre = "/api/v1/auth"
    v = lambda x: {"x-tribe-app-version": x}  # noqa: E731
    assert builds.policy(_scope("POST", pre + "/session"), v("1.0.0")) is None
    kind, hdrs = builds.policy(_scope("GET", pre + "/me"), v("0.9.0"))
    names = {k for k, _ in hdrs}
    assert kind == "headers" and names == {b"deprecation", b"sunset"}
    assert builds.policy(_scope("POST", pre + "/session"), v("0.9.0"))[0] == "headers"
    # blocked: writes refused 426, reads served (with headers), exempt security routes open
    for m, p in (("POST", pre + "/session"), ("PATCH", pre + "/devices/abc"), ("POST", pre + "/methods/email/request")):
        assert builds.policy(_scope(m, p), v("0.8.0"))[0] == "refuse", p
    assert builds.policy(_scope("GET", pre + "/devices"), v("0.8.0"))[0] == "headers"
    for m, p in (("POST", pre + "/signout"), ("DELETE", pre + "/devices/abc"),
                 ("POST", pre + "/devices/signout-others"), ("DELETE", pre + "/methods/m1")):
        assert builds.policy(_scope(m, p), v("0.8.0"))[0] != "refuse", p
    # unknown / missing
    assert builds.policy(_scope("POST", pre + "/session"), v("0.0.1")) is None
    assert builds.policy(_scope("POST", pre + "/session"), {}) is None


def test_old_garbled_payloads_typed_4xx_no_partial_write(tok):
    sid, t = tok
    A = dh.auth(t)
    with httpx.Client(timeout=15) as c:
        before = c.get(f"{API}/auth/devices", headers=A).json()
        bodies = [None, "", "not json", "[]", "123", "null", '{"label":5}', '{"label":null}', '{"name":"old"}',
                  '{"label":["a"]}', '{"label":{"x":1}}', '{"label":""}', '{"label":"' + "x" * 5000 + '"}',
                  '{"device":"ios","label":7,"extra":{"deep":[1,2]}}', '{"label":true}', "{", '{"label":"\\u0000"}']
        cases = [("PATCH", f"/auth/devices/{sid}", b) for b in bodies]
        for path in ("/auth/session", "/auth/refresh", "/auth/email/request", "/auth/email/verify",
                     "/auth/google/exchange", "/auth/methods/email/request", "/auth/methods/email/verify"):
            for b in (None, "[]", '{"ticket":5,"refresh_token":[1],"email":{"a":1},"id_token":null}', "garbage"):
                cases.append(("POST", path, b))
        assert len(cases) >= 20
        bad = []
        for ver in ("1.0.0", "0.5.0", None):
            h = {**A, "content-type": "application/json"}
            if ver:
                h["x-tribe-app-version"] = ver
            else:
                h.pop("x-tribe-app-version")
            for m, p, b in cases:
                r = c.request(m, API + p, headers=h, content=b)
                ok = 400 <= r.status_code < 500 and r.headers.get("content-type", "").startswith("application/problem+json")
                if not ok:
                    bad.append((ver, m, p, (b or "")[:20], r.status_code))
        assert not bad, bad[:10]
        after = c.get(f"{API}/auth/devices", headers=A).json()
        assert after == before, "partial write"
