"""T9-A row 1: JRN-2/JRN-3, REQ-3..7, REQ-12, Q-4."""
import re

import httpx

from devhelp import API, auth, make_account, session_doc

BANDS = {"now", "today", "this_week", "this_month", "earlier"}
ISO = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}")
IP = re.compile(r"\b\d{1,3}(\.\d{1,3}){3}\b")


def _values(o):
    if isinstance(o, dict):
        for k, v in o.items():
            yield k
            yield from _values(v)
    elif isinstance(o, list):
        for v in o:
            yield from _values(v)
    else:
        yield o


def test_list_three_sessions_and_no_leaks():
    acc, ss = make_account("list", ["ios", "android", "web"])
    (s_ios, t_ios), (s_and, _), (s_web, _) = ss
    with httpx.Client(timeout=30) as c:
        r = c.get(f"{API}/auth/devices", headers=auth(t_ios))
        assert r.status_code == 200, r.text[:200]
        body = r.json()
        devs = body["devices"]
        assert [d["id"] for d in devs] and len(devs) == 3, devs
        assert {d["id"] for d in devs} == {s_ios, s_and, s_web}
        assert [d["id"] for d in devs if d["current"]] == [s_ios]
        # newest activity first: web, android, ios (issued in that order; same band so check order by id desc)
        assert [d["id"] for d in devs] == [s_web, s_and, s_ios], [d["id"] for d in devs]
        for d in devs:
            assert set(d) == {"id", "label", "device", "created", "last_active", "current"}, d
            assert d["id"].startswith("ses_") and d["device"] in {"ios", "android", "web"}
            assert d["created"] in BANDS and d["last_active"] in BANDS
        tokens = {t for _, t in ss}
        for v in _values(body):
            if isinstance(v, str):
                assert not ISO.search(v) and not IP.search(v) and v not in tokens, v[:30]
                assert not re.fullmatch(r"[0-9a-f]{64}", v) and "Mozilla" not in v
                assert v.lower() not in {"ip", "token", "digest", "user_agent", "access_token"}


def test_rename_clean_and_refusals():
    acc, ss = make_account("rename", ["ios", "web"])
    (s_cur, tok), (s_other, _) = ss
    with httpx.Client(timeout=30) as c:
        r = c.patch(f"{API}/auth/devices/{s_other}", json={"label": "My\u200b  \u202ePhone "}, headers=auth(tok))
        assert r.status_code == 200, r.text[:200]
        assert r.json()["label"] == "My Phone", r.json()
        assert session_doc(s_other)["label"] == "My Phone"
        for bad in ["", "x" * 41, "   ", "\u200b"]:
            r = c.patch(f"{API}/auth/devices/{s_other}", json={"label": bad}, headers=auth(tok))
            assert r.status_code == 422 and r.headers["content-type"].startswith("application/problem+json"), (bad, r.status_code)
            assert session_doc(s_other)["label"] == "My Phone"
        listed = c.get(f"{API}/auth/devices", headers=auth(tok)).json()["devices"]
        assert next(d for d in listed if d["id"] == s_other)["label"] == "My Phone"
        assert c.patch(f"{API}/auth/devices/{s_other}", json={"label": "x" * 40}, headers=auth(tok)).status_code == 200


def test_paging_55_sessions():
    acc, ss = make_account("page", ["web"] * 55)
    tok = ss[0][1]
    seen, cursor, pages = [], None, 0
    with httpx.Client(timeout=30) as c:
        r = c.get(f"{API}/auth/devices", params={"limit": 500}, headers=auth(tok))
        assert len(r.json()["devices"]) == 50, "cap"
        while True:
            r = c.get(f"{API}/auth/devices", params={"cursor": cursor} if cursor else {}, headers=auth(tok))
            assert r.status_code == 200, r.text[:200]
            b = r.json()
            assert len(b["devices"]) <= 50
            seen += [d["id"] for d in b["devices"]]
            pages += 1
            cursor = b["next_cursor"]
            if not cursor:
                break
            assert pages < 5
        assert pages == 2 and len(seen) == 55 and len(set(seen)) == 55 and set(seen) == {s for s, _ in ss}
        bad = c.get(f"{API}/auth/devices", params={"cursor": "garbage!!"}, headers=auth(tok))
        assert bad.status_code == 400 and bad.json()["code"] == "invalid_cursor"  # T11 REQ-8 (was 422)
