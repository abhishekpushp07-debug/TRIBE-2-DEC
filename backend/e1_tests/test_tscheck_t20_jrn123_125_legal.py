"""JRN-123/125/124: legal intake (legal lead only), lane L due received+3h IST, non-legal 404, restriction blocks
unhide + appeal reversal (409 restricted_by_policy) until legal release; watcher sets the L escalation flags."""
import sys; sys.path.insert(0, "/app/backend/e1_tests")  # noqa: E702
import datetime as dt
import json
import time
import uuid
import httpx
import pytest
from t20_world import (API, hidden_case, cleanup, notices, appeal, acct, staff, claim, mdb, act, intake, release,
                       report, unknown404)

pytestmark = pytest.mark.preview_quiet


def test_legal_channel_and_watcher():
    legal_case = None; ll = None
    try:
        nl, rep, subj, cid, _ = hidden_case("gN", "gS")
        aid = appeal(subj, notices(subj).json()["notices"][0]["decision_id"]).json()["appeal_id"]
        ll = acct("gLL"); staff(ll["id"], "lead", legal=True)
        recv = dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=150)
        bad = intake(nl["id"], subj["handle"], recv.isoformat())
        assert bad.returncode == 2 and "legal" in bad.stdout, bad.stdout[-200:]
        r = intake(ll["id"], subj["handle"], recv.isoformat())
        assert r.returncode == 0, r.stderr[-300:]
        out = json.loads(r.stdout); legal_case = out["case_id"]
        assert out["severity"] == "L" and out["due_at_ist"].endswith("IST")
        g = httpx.get(f"{API}/safety/cases/{legal_case}", headers=nl["h"], timeout=30)
        assert g.status_code == 404 and g.text.replace(f"/api/v1/safety/cases/{legal_case}", "P") == unknown404(nl).text.replace("/api/v1/safety/zz-tscheck-unknown-route", "P")
        assert claim(ll).json()["claim"]["case_id"] == legal_case
        j = httpx.get(f"{API}/safety/cases/{legal_case}", headers=ll["h"], timeout=30).json()
        due = dt.datetime.fromisoformat(j["due_at"]); rcv = dt.datetime.fromisoformat(j["legal"]["received_at"])
        assert abs((due - rcv).total_seconds() - 3 * 3600) < 2 and "IST" in j["due_at_ist"], (j["due_at"], j["legal"])
        assert "tscheck-ref" not in json.dumps(j)  # reference not on the default read
        # watcher: past 80% of the 3h clock
        end = time.time() + 90; q = None
        while time.time() < end:
            q = httpx.get(f"{API}/safety/queues", headers=ll["h"], timeout=30).json()["queues"]["L"]
            if q["escalated_p50"] and q["escalated_p80"]:
                break
            time.sleep(3)
        assert q["escalated_p50"] >= 1 and q["escalated_p80"] >= 1, q
        # reversal blocked
        m = acct("gM"); staff(m["id"], "moderator")
        assert claim(m).json()["claim"]["case_id"] == aid
        ga = httpx.get(f"{API}/safety/appeals/{aid}", headers=m["h"], timeout=30).json()
        rv = httpx.post(f"{API}/safety/appeals/{aid}/decisions", headers={**m["h"], "Idempotency-Key": uuid.uuid4().hex}, timeout=30,
                        json={"decision": "reverse", "reason_code": "no_violation", "expected_rev": ga.get("rev", 0)})
        assert rv.status_code == 409 and "restricted_by_policy" in rv.text, rv.text[:200]
        # unhide blocked on a fresh moderation case
        rep2 = acct("gR2"); assert report(rep2, subj["handle"], cat="spam").status_code == 201
        end = time.time() + 20; c2 = None
        while time.time() < end and not c2:
            c2 = mdb().safety_cases.find_one({"subject": subj["id"], "open": True, "_id": {"$ne": legal_case}, "severity": {"$in": ["S0", "S1", "S2", "S3"]}})
            time.sleep(0.5)
        assert c2, "no moderation case for second report"
        cl = claim(nl).json()["claim"]; assert cl and cl["case_id"] == c2["_id"], cl
        k = httpx.get(f"{API}/safety/cases/{c2['_id']}", headers=nl["h"], timeout=30).json()
        u = act(nl, c2["_id"], "unhide_profile", k["rev"], k["subject"]["profile_rev"], reason="no_violation")
        assert u.status_code == 409 and "restricted_by_policy" in u.text, u.text[:200]
        rl = release(ll["id"], legal_case); assert rl.returncode == 0, rl.stdout[-200:]
        k = httpx.get(f"{API}/safety/cases/{c2['_id']}", headers=nl["h"], timeout=30).json()
        u2 = act(nl, c2["_id"], "unhide_profile", k["rev"], k["subject"]["profile_rev"], reason="no_violation")
        assert u2.status_code == 200, u2.text[:200]
        legal_case = None
    finally:
        if legal_case and ll:
            release(ll["id"], legal_case)
        cleanup()
