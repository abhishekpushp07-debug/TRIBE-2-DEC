"""T17-A row 1 (flag off: a campus-scoped override on a tscheck-only campus header; the flag context has no account) · JRN-65 + JRN-67: profile edit, text rules, Public gating, avatar refusal, flag off (live :8001)."""
import json
import sys
import time
from datetime import datetime, timedelta, timezone

import pytest

sys.path.insert(0, "/app/backend/e1_tests")
import t17  # noqa: E402

from modules.policy import providers  # noqa: E402
from modules.profile import store  # noqa: E402


@pytest.fixture(scope="module")
def acct():
    us = t17.users("e65", 1)
    yield us[0]
    t17.cleanup([u[0] for u in us])


def test_owner_edit_bumps_revs_and_profile_changed_ids_only(acct):
    acc, h = acct
    with t17.client() as c:
        g = c.get(t17.ME, headers=h)
        assert g.status_code == 200, g.text[:200]
        rev0, ep0 = g.json()["profile_rev"], g.json()["policy_epoch"]
        r = c.patch(t17.ME, headers=h, json={"expected_rev": rev0, "fields": {
            "display_name": {"value": "Tscheck Name65", "audience": "campus"},
            "headline": {"value": "TSCHECK_HEAD_65", "audience": "owner"}}})
        print("PATCH /profile/me", r.status_code, r.text[:300])
        assert r.status_code == 200
        b = r.json()
        assert b["fields"]["display_name"] == {"value": "Tscheck Name65", "audience": "campus"}
        assert b["fields"]["headline"] == {"value": "TSCHECK_HEAD_65", "audience": "owner"}
        assert b["profile_rev"] == rev0 + 1 and b["policy_epoch"] == ep0 + 1
        assert b["handle"].startswith("pf_") and len(b["handle"]) == 23
    d = t17.sdb()
    end = time.time() + 30
    rows = []
    while time.time() < end:
        rows = list(d.events_outbox.find({"entity_id": acc, "type": "profile.changed"}))
        if rows and all("todo" not in x for x in rows):
            break
        time.sleep(0.5)
    print("OUTBOX", len(rows), [sorted(x.keys()) for x in rows][:1])
    assert rows, "no profile.changed in events_outbox"
    assert all("todo" not in x for x in rows), "todo still present after 30s"
    blob = json.dumps(rows, default=str)
    assert "Tscheck Name65" not in blob and "TSCHECK_HEAD_65" not in blob


@pytest.mark.parametrize("field,value,rule", [
    ("headline", "see https://x.example.com", "no_links_or_emails"),
    ("headline", "visit tscheck.com now", "no_links_or_emails"),
    ("headline", "mail me a@b.co", "no_links_or_emails"),
    ("display_name", "Tsc\u200bheck", "forbidden_character"),
    ("display_name", "Tsc\x07heck", "forbidden_character"),
    ("display_name", "x" * 41, "length"),
    ("pronouns", "y" * 21, "length"),
])
def test_text_rules_422_name_field_never_value(acct, field, value, rule):
    _, h = acct
    with t17.client() as c:
        rev = c.get(t17.ME, headers=h).json()["profile_rev"]
        r = c.patch(t17.ME, headers=h, json={"expected_rev": rev, "fields": {field: {"value": value}}})
    print(field, rule, r.status_code, r.text[:200])
    assert r.status_code == 422
    j = r.json()
    assert j.get("code") == "profile_invalid" and j.get("field") == field and j.get("rule") == rule
    assert value not in r.text


def test_public_ineligible_audience_unavailable_avatar_refused(acct):
    _, h = acct
    with t17.client() as c:
        rev = c.get(t17.ME, headers=h).json()["profile_rev"]
        out = {}
        for k, body in {
            "public": {"headline": {"audience": "public", "public_assent": True}},
            "tribe": {"headline": {"audience": "tribe"}},
            "recipients": {"headline": {"audience": "recipients"}},
            "avatar": {"avatar": {"value": "as_tscheck"}},
        }.items():
            r = c.patch(t17.ME, headers=h, json={"expected_rev": rev, "fields": body})
            out[k] = (r.status_code, r.json().get("code"), r.json().get("rule"))
        after = c.get(t17.ME, headers=h).json()["profile_rev"]
    print("GATING", out)
    assert out["public"][:2] == (403, "profile_public_ineligible")
    assert out["tribe"][:2] == (422, "profile_audience_unavailable")
    assert out["recipients"][:2] == (422, "profile_audience_unavailable")
    assert out["avatar"] == (422, "profile_invalid", "avatar_via_upload")
    assert after == rev


def test_eligible_fixture_needs_public_assent(acct):
    acc, _ = acct
    w = t17.World(acc)

    async def go(d):
        doc = await store.get(d, acc)
        rev = (doc or {}).get("profile_rev", 0)
        res = {}
        for assent in (False, True):
            try:
                v = await store.patch(d, acc, rev, {"pronouns": {"value": "tscheck", "audience": "public",
                                                                  "public_assent": assent}}, p=w.providers())
                res[assent] = ("ok", v["fields"]["pronouns"]["audience"])
                rev = v["profile_rev"]
            except store.Problem as e:
                res[assent] = (e.status, e.code)
        # restore owner audience
        await store.patch(d, acc, rev, {"pronouns": {"audience": "owner"}}, p=w.providers())
        return res
    res = t17.arun(go)
    print("ASSENT", res)
    assert res[False] == (422, "profile_public_assent_required")
    assert res[True] == ("ok", "public")
    assert providers.current() is providers.REAL


@pytest.mark.preview_quiet
def test_flag_off_canonical_404(acct):
    acc, h = acct
    d = t17.sdb()
    now = datetime.now(timezone.utc)
    from modules.platform_flags.cli import _match
    camp = _match("campus", "TSCHECK_T17_OFF")
    h = {**h, "x-tribe-campus": "TSCHECK_T17_OFF"}
    d.flags_rules.insert_one({"key": "profile.cards", "scope": "campus", "match": camp, "value": False,
                              "created_at": now, "expires_at": now + timedelta(minutes=30),
                              "operator": "tscheck-t17", "reason": "tscheck flag off probe"})
    d.flags_meta.update_one({"_id": "epoch"}, {"$inc": {"n": 1}}, upsert=True)
    try:
        time.sleep(2.5)
        with t17.client() as c:
            r = c.get(t17.ME, headers=h)
            p = c.patch(t17.ME, headers=h, json={"expected_rev": 0, "fields": {"headline": {"value": "z"}}})
            nx = c.get("http://localhost:8001/api/v1/tscheck-no-such-route", headers=h)
    finally:
        d.flags_rules.delete_many({"key": "profile.cards", "scope": "campus", "match": camp})
        d.flags_meta.update_one({"_id": "epoch"}, {"$inc": {"n": 1}})
    print("FLAGOFF", r.status_code, r.text[:200], p.status_code)
    assert r.status_code == 404 and p.status_code == 404
    assert r.json() == {"type": "about:blank", "title": "Not Found", "status": 404, "instance": "/api/v1/profile/me"}
    assert r.headers["cache-control"] == "no-store"
    print("UNKNOWN ROUTE", nx.status_code, nx.text[:200])
