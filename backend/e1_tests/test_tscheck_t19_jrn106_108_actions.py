"""JRN-106 + JRN-107 + JRN-108: case_changed / subject_changed races, precedence, dismiss/clear_fields/escalate."""
import sys; sys.path.insert(0, "/app/backend/e1_tests")  # noqa: E702
import concurrent.futures as cf

import httpx

from t19_world import API, acct, report, case_for, staff, claim, act, cleanup, mdb

import pytest  # noqa: E402

# T19-C1 housekeeping: the T19 live checks share preview's one global claim queue, so two of them on different xdist
# workers would claim each other's cases; `preview_quiet` (exclusive) runs each with nothing else (T14-R1 precedent).
pytestmark = pytest.mark.preview_quiet


def _open(lead, rep, b, cat="harassment"):
    assert report(rep, b["handle"], cat=cat).status_code == 201
    c = case_for(b["id"])
    cl = claim(lead).json()["claim"]; assert cl and cl["case_id"] == c["_id"], cl
    return httpx.get(f"{API}/safety/cases/{c['_id']}", headers=lead["h"], timeout=30).json()


def _prof(b):
    return httpx.get(f"{API}/profile/me", headers=b["h"], timeout=30).json()


def test_races_precedence_actions():
    try:
        lead, mod, rep = acct("aL"), acct("aM"), acct("aR")
        b1, b2, b3, b4, b5 = (acct(f"aB{i}") for i in range(1, 6))
        staff(lead["id"], "lead"); staff(mod["id"], "moderator")
        # stale expected_rev -> case_changed
        j = _open(lead, rep, b1)
        r = act(lead, j["case_id"], "dismiss", j["rev"] - 1, j["subject"]["profile_rev"], reason="no_violation")
        assert r.status_code == 409 and "case_changed" in r.text, r.text[:200]
        # prepared before author edit -> subject_changed, nothing applied
        prev = j["subject"]["profile_rev"]
        e = httpx.patch(f"{API}/profile/me", headers=b1["h"], timeout=30, json={"expected_rev": prev, "fields": {"display_name": {"value": "tscheck edited"}}})
        assert e.status_code == 200, e.text[:200]
        r = act(lead, j["case_id"], "clear_fields", j["rev"], prev, fields=["display_name"])
        assert r.status_code == 409 and "subject_changed" in r.text, r.text[:200]
        assert _prof(b1)["fields"]["display_name"]["value"] == "tscheck edited"
        # small live race: 3 concurrent dismisses at the same rev -> at most one applies. D-107: a racer that runs after
        # the winner closed the case gets the designed T20 P1 live-access 404 (the canonical no-oracle 404, D-33)
        import secrets  # D-107: the race block only
        with cf.ThreadPoolExecutor(3) as ex:
            rs = list(ex.map(lambda _: act(lead, j["case_id"], "dismiss", j["rev"], prev + 1, reason="no_violation"), range(3)))
        codes = [x.status_code for x in rs]
        assert codes.count(200) <= 1 and all(cd in (200, 404, 409) for cd in codes), codes
        assert 404 not in codes or codes.count(200) == 1, codes  # a 404 only once one racer has won
        unknown = act(lead, "case_01" + secrets.token_hex(12).upper(), "dismiss", j["rev"], prev + 1, reason="no_violation")
        assert unknown.status_code == 404, unknown.text[:200]
        rid = ("request_id", "instance")
        for x in (x for x in rs if x.status_code == 404):  # byte-identical to an unknown case's 404 (bar a request id)
            if any(k in x.json() for k in rid) or any(k in unknown.json() for k in rid):
                assert {k: v for k, v in x.json().items() if k not in rid} == \
                    {k: v for k, v in unknown.json().items() if k not in rid}, "a racer's 404 is not the unknown-case 404"
            else:
                assert x.content == unknown.content, "a racer's 404 is not the unknown-case 404"
        states = [r["state"] for r in mdb().safety_decisions.find({"case_id": j["case_id"]}, {"state": 1})]
        print("JRN-106 race decision rows:", len(states), "applied:", states.count("applied"))
        # one decision is logged (a loser that passed the rev check leaves only an `aborted` intent, actions.apply)
        assert states.count("applied") == 1 == codes.count(200) and set(states) <= {"applied", "aborted"}, codes
        assert _prof(b1)["profile_rev"] == prev + 1  # the winner is a dismiss: the profile rev does not move
        # dismiss with no profile change
        if codes.count(200) == 0:
            pass
        assert _prof(b1)["profile_rev"] == prev + 1
        # clear_fields -> Tribe member, rev bump
        j = _open(lead, rep, b2)
        p0 = j["subject"]["profile_rev"]
        r = act(lead, j["case_id"], "clear_fields", j["rev"], p0, fields=["display_name"])
        assert r.status_code == 200 and r.json()["profile_rev"] > p0, r.text[:200]
        assert _prof(b2)["fields"]["display_name"]["value"] == "Tribe member"
        # escalate -> stricter lane, stays open
        j = _open(lead, rep, b3, cat="spam")
        r = act(lead, j["case_id"], "escalate", j["rev"], j["subject"]["profile_rev"], reason="needs_senior_review", lane="S0")
        assert r.status_code == 200 and r.json()["state"] == "open", r.text[:200]
        c = mdb().safety_cases.find_one({"_id": j["case_id"]})
        assert c["open"] and c["severity"] == "S0", {k: c.get(k) for k in ("open", "severity")}
        httpx.delete(f"{API}/safety/claims/{j['case_id']}", headers=lead["h"], timeout=30)
        act(lead, j["case_id"], "dismiss", c["rev"], j["subject"]["profile_rev"], reason="no_violation")  # may 404 after release
        # moderator never gets unhide_profile (T20 H1: hide_profile yes); lead unhide on closing member -> restricted_by_policy
        jm = None
        assert report(rep, b4["handle"], cat="hate").status_code == 201
        c4 = case_for(b4["id"])
        # drain any escalated S0 left: claim with mod until we get b4's case
        for _ in range(3):
            cl = claim(mod).json()["claim"]
            if cl and cl["case_id"] == c4["_id"]:
                jm = httpx.get(f"{API}/safety/cases/{c4['_id']}", headers=mod["h"], timeout=30).json(); break
            if cl:
                act(mod, cl["case_id"], "dismiss", cl["rev"], 0, reason="no_violation")
        assert jm, "could not claim b4 case"
        assert "unhide_profile" not in jm["vocab"]["actions"] and "hide_profile" in jm["vocab"]["actions"], jm["vocab"]  # T20 H1
        r = act(mod, jm["case_id"], "unhide_profile", jm["rev"], jm["subject"]["profile_rev"], reason="no_violation")
        assert r.status_code in (403, 404, 409, 422), r.text[:200]
        r = act(mod, jm["case_id"], "dismiss", jm["rev"], jm["subject"]["profile_rev"], reason="no_violation")
        assert r.status_code == 200, r.text[:200]
        p4 = _prof(b4)["profile_rev"]; assert p4 == jm["subject"]["profile_rev"]  # dismiss: no profile change
        j = _open(lead, rep, b5)
        assert httpx.post(f"{API}/account/deletion", headers=b5["h"], json={}, timeout=30).status_code == 200
        j = httpx.get(f"{API}/safety/cases/{j['case_id']}", headers=lead["h"], timeout=30).json()
        r = act(lead, j["case_id"], "unhide_profile", j["rev"], j["subject"]["profile_rev"], reason="no_violation")
        assert r.status_code == 409 and "restricted_by_policy" in r.text, r.text[:200]
        dl = httpx.get(f"{API}/account/deletion", headers=b5["h"], timeout=30).json()
        httpx.delete(f"{API}/account/deletion", params={"rev": dl["rev"]}, headers=b5["h"], timeout=30)
    finally:
        cleanup()
