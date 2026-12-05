"""Tribe 9 P1 · CS-004 Devices (REQ-3..REQ-12, JRN-2..JRN-7, Q-2, Q-4, Q-6 for the new routes)."""
import pytest  # noqa: E402  T17-R2: the load_isolated marker
import json
import re
import statistics
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from starlette.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.identity.tests.support import H, MEASURE_DIR, WEB_ORIGIN, app, ident, set_flag  # noqa: E402,F401
from modules.identity.tests.test_signout import bearer, closed_code, open_live, sign_in  # noqa: E402
from tests.not_here import NONEXISTENT, canonical, shape  # noqa: E402

DEV, ME = "/api/v1/auth/devices", "/api/v1/auth/me"
BANDS = {"now", "today", "this_week", "this_month", "earlier"}
KEYS = {"id", "label", "device", "created", "last_active", "current"}
ISO = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}")


def b(r):
    return {**H, **bearer(r["access_token"])}


def test_jrn2_list_bands_order_and_no_private_data(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        ua = {"user-agent": "SyntheticAgent/9.9", "x-forwarded-for": "203.0.113.77"}
        one = sign_in(tc, sink, "list@example.com").json()
        two = tc.post("/api/v1/auth/session", headers=ua, json={"ticket": _ticket(tc, sink, "list@example.com"),
                                                                 "age_confirmed": True, "device": "ios"}).json()
        r = tc.get(DEV, headers={**b(one), **ua})
    body = r.json()
    assert r.status_code == 200 and r.headers["cache-control"] == "no-store" and body["next_cursor"] is None
    ids = [d["id"] for d in body["devices"]]
    assert ids == [two["session_id"], one["session_id"]]  # newest activity first
    for d in body["devices"]:
        assert set(d) == KEYS and d["created"] in BANDS and d["last_active"] == "now"
        assert d["device"] in {"ios", "android", "web", "unknown"} and d["current"] == (d["id"] == one["session_id"])
    text = r.text
    for secret in (one["access_token"], one["refresh_token"], two["access_token"], "203.0.113.77", "SyntheticAgent"):
        assert secret not in text
    assert not ISO.search(text)  # Q-4: no exact time


def _ticket(tc, sink, email):
    from modules.identity.tests.support import code_from
    assert tc.post("/api/v1/auth/email/request", json={"email": email}, headers={"x-forwarded-for": "8.8.4.4"}).status_code == 200
    return tc.post("/api/v1/auth/email/verify", json={"email": email, "code": code_from(sink[-1])},
                   headers={"x-forwarded-for": "8.8.4.4"}).json()["ticket"]


def test_jrn3_rename_cleaned_and_bad_labels_refused(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        me, other = sign_in(tc, sink, "label@example.com").json(), sign_in(tc, sink, "label@example.com").json()
        url = f"{DEV}/{other['session_id']}"
        ok = tc.patch(url, headers=b(me), json={"label": "  My\u200b  Phone\u202e \t\u00a0 e\u0301 "})
        empty = tc.patch(url, headers=b(me), json={"label": " \u200b\u202e "})
        long = tc.patch(url, headers=b(me), json={"label": "x" * 41})
        forty = tc.patch(f"{DEV}/{me['session_id']}", headers=b(me), json={"label": "y" * 40})
        listed = {d["id"]: d["label"] for d in tc.get(DEV, headers=b(me)).json()["devices"]}
    assert ok.status_code == 200 and ok.json()["label"] == "My Phone \u00e9" and ok.json()["current"] is False
    for r in (empty, long):
        assert r.status_code == 422 and r.headers["content-type"] == "application/problem+json"
        assert r.json()["title"] == "Use 1 to 40 characters for the name."
    assert forty.status_code == 200
    assert listed == {other["session_id"]: "My Phone \u00e9", me["session_id"]: "y" * 40}  # the old label stayed


def test_jrn4_end_other_device_refuses_it_and_closes_its_socket(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        me, other = sign_in(tc, sink, "end@example.com").json(), sign_in(tc, sink, "end@example.com").json()
        ws_other, ws_me = open_live(tc, other["access_token"]), open_live(tc, me["access_token"])
        assert ws_other.receive_json()["type"] == "ready" and ws_me.receive_json()["type"] == "ready"
        t0 = time.perf_counter()
        r = tc.delete(f"{DEV}/{other['session_id']}", headers=b(me))
        refused = tc.get(ME, headers=b(other)).status_code
        code, secs = closed_code(ws_other), time.perf_counter() - t0
        assert ws_me.receive_json()["type"] == "epoch"
        mine = tc.get(ME, headers=b(me)).status_code
        ws_me.close()
    assert r.status_code == 200 and r.json() == {"status": "ended"}
    assert refused == 401 and code == 4401 and secs < 5 and mine == 200


def test_jrn5_sign_out_all_others_keeps_only_current(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        s = [sign_in(tc, sink, "three@example.com").json() for _ in range(3)]
        r = tc.post(f"{DEV}/signout-others", headers=b(s[0]))
        left = [d["id"] for d in tc.get(DEV, headers=b(s[0])).json()["devices"]]
        others = [tc.get(ME, headers=b(x)).status_code for x in s[1:]]
    assert r.json() == {"status": "ended", "ended": 2} and left == [s[0]["session_id"]] and others == [401, 401]


def test_jrn6_other_account_session_is_the_canonical_404_and_unchanged(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        a, bb = sign_in(tc, sink, "a@example.com").json(), sign_in(tc, sink, "b@example.com").json()
        listed = [d["id"] for d in tc.get(DEV, headers=b(bb)).json()["devices"]]
        made_up = "ses_01HZZZZZZZZZZZZZZZZZZZZZZZ"
        res = {(m, k): tc.request(m, f"{DEV}/{sid}", headers=b(bb), json={"label": "mine now"} if m == "PATCH" else None)
               for m in ("PATCH", "DELETE") for k, sid in (("a", a["session_id"]), ("none", made_up))}
        a_still = tc.get(ME, headers=b(a)).status_code
    assert listed == [bb["session_id"]]
    for (m, k), r in res.items():  # identical to a made-up ID (this test app has no C2 handler for unknown paths)
        assert r.status_code == 404 and shape(r, strict=True) == shape(res[(m, "none")], strict=True), (m, k, r.text)
        assert r.json() == canonical(r.json()["instance"])
    assert db.identity_sessions.find_one({"_id": a["session_id"]}).get("label") is None and a_still == 200


def test_jrn7_old_data_lists_safely_in_a_stable_order(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        me = sign_in(tc, sink, "old@example.com").json()
        acc = me["account"]["id"]
        now = datetime.now(timezone.utc)
        seeded = [{"_id": "ses_00OLD0000000000000000000A1", "device": "android"},  # no timestamps at all
                  {"_id": "ses_00OLD0000000000000000000A2", "created_at": now - timedelta(days=3), "label": "Old\x07Phone"},
                  {"_id": "ses_00OLD0000000000000000000A3", "last_used_at": "2020-01-01", "device": "toaster",
                   "label": "\u202eevil"},
                  {"_id": "ses_00OLD0000000000000000000A4", "last_used_at": now - timedelta(days=40), "label": 42}]
        db.identity_sessions.insert_many([{**s, "account_id": acc, "revoked_at": None} for s in seeded])
        calls = [tc.get(DEV, headers=b(me)).json() for _ in range(3)]
        pages, cur = [], None
        while True:
            p = tc.get(DEV, headers=b(me), params={"limit": 2, **({"cursor": cur} if cur else {})}).json()
            pages += [d["id"] for d in p["devices"]]
            if not (cur := p["next_cursor"]):
                break
        bad = tc.get(DEV, headers=b(me), params={"cursor": "not-a-cursor"})
    assert calls[0] == calls[1] == calls[2]
    rows = {d["id"]: d for d in calls[0]["devices"]}
    assert len(rows) == 5 and pages == [d["id"] for d in calls[0]["devices"]]  # paging: every row once, same order
    assert [d["id"] for d in calls[0]["devices"]][:2] == [me["session_id"], "ses_00OLD0000000000000000000A4"]
    for sid in ("A1", "A2", "A3"):
        d = rows["ses_00OLD0000000000000000000" + sid]
        assert d["last_active"] == "earlier" and d["label"] is None
    assert rows["ses_00OLD0000000000000000000A1"]["created"] == "earlier"
    assert rows["ses_00OLD0000000000000000000A3"]["device"] == "unknown" and rows["ses_00OLD0000000000000000000A4"]["label"] is None
    assert bad.status_code == 400 and bad.headers["content-type"] == "application/problem+json"  # T11 REQ-8
    assert bad.json()["code"] == "invalid_cursor"


def test_req12_pages_hold_at_most_50(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        me = sign_in(tc, sink, "many@example.com").json()
        now = datetime.now(timezone.utc)
        db.identity_sessions.insert_many([{"_id": f"ses_00MANY{i:020d}", "account_id": me["account"]["id"], "revoked_at": None,
                                           "device": "web", "created_at": now, "last_used_at": now - timedelta(minutes=i)}
                                          for i in range(60)])
        p1 = tc.get(DEV, headers=b(me), params={"limit": 500}).json()
        p2 = tc.get(DEV, headers=b(me), params={"cursor": p1["next_cursor"]}).json()
    assert len(p1["devices"]) == 50 and len(p2["devices"]) == 11 and p2["next_cursor"] is None
    assert len({d["id"] for d in p1["devices"] + p2["devices"]}) == 61


def test_flag_off_new_routes_are_the_canonical_404(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        me = sign_in(tc, sink, "off@example.com").json()
        set_flag(db, "identity.devices", False)
        from modules.platform_flags import store
        store.reset_cache()
        ref = tc.delete(f"{DEV}/ses_made_up", headers=b(me))
        rs = [tc.get(DEV, headers=b(me)), tc.patch(f"{DEV}/{me['session_id']}", headers={**b(me), "content-type": "application/json"},
                                                    content=b"{bad"),
              tc.delete(f"{DEV}/{me['session_id']}", headers=b(me)), tc.post(f"{DEV}/signout-others", headers=b(me))]
        still = tc.get(ME, headers=b(me)).status_code
    for r in rs:
        assert r.status_code == 404 and shape(r, strict=True) == shape(ref, strict=True), r.text
    assert still == 200


def test_cookie_writes_need_csrf(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        r = sign_in(tc, sink, "csrf@example.com", web=True)
        jar = "; ".join(f"{k}={v}" for k, v in r.cookies.items())
        w = {**H, "origin": WEB_ORIGIN, "cookie": jar}
        no = tc.post(f"{DEV}/signout-others", headers=w)
        yes = tc.post(f"{DEV}/signout-others", headers={**w, "x-csrf-token": r.json()["csrf_token"]})
        listed = tc.get(DEV, headers=w)
    assert no.status_code == 403 and yes.status_code == 200 and listed.status_code == 200


@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_q2_device_list_p95_with_20_sessions(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        me = sign_in(tc, sink, "speed@example.com").json()
        now = datetime.now(timezone.utc)
        db.identity_sessions.insert_many([{"_id": f"ses_00SPEED{i:019d}", "account_id": me["account"]["id"], "revoked_at": None,
                                           "device": "ios", "created_at": now, "last_used_at": now - timedelta(hours=i)}
                                          for i in range(19)])
        ms = []
        for _ in range(200):
            t0 = time.perf_counter()
            r = tc.get(DEV, headers=b(me))
            ms.append((time.perf_counter() - t0) * 1000)
            assert r.status_code == 200 and len(r.json()["devices"]) == 20
    ms.sort()
    p50, p95, p99 = statistics.median(ms), ms[189], ms[197]
    MEASURE_DIR.mkdir(exist_ok=True)
    (MEASURE_DIR / "t9_q2_devices.json").write_text(json.dumps({"runs": 200, "p50_ms": round(p50, 1), "p95_ms": round(p95, 1),
                                                                "p99_ms": round(p99, 1)}))
    assert p95 < 300, p95
