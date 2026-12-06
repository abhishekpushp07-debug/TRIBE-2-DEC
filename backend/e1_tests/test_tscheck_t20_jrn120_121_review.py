"""JRN-120/121: decider excluded; other moderator reviews appeal (reverse unhides; uphold)."""
import sys; sys.path.insert(0, "/app/backend/e1_tests")  # noqa: E702
import httpx
import pytest
from t20_world import API, hidden_case, cleanup, notices, appeal, acct, staff, claim, mdb, unknown404

pytestmark = pytest.mark.preview_quiet


def _decide(m, aid, decision):
    g = httpx.get(f"{API}/safety/appeals/{aid}", headers=m["h"], timeout=30)
    assert g.status_code == 200, g.text[:200]
    ev = httpx.post(f"{API}/safety/cases/{aid}/evidence", headers=m["h"], json={"purpose": "appeal_review"}, timeout=30)
    r = httpx.post(f"{API}/safety/appeals/{aid}/decisions", headers={**m["h"], "Idempotency-Key": aid + decision}, timeout=30,
                   json={"decision": decision, "reason_code": "no_violation" if decision == "reverse" else "impersonation", "expected_rev": g.json().get("rev", 0)})
    return g, ev, r


def test_review_reverse_and_uphold():
    try:
        lead, rep, subj, cid, _ = hidden_case("rL", "rS")
        did = notices(subj).json()["notices"][0]["decision_id"]
        aid = appeal(subj, did).json()["appeal_id"]
        assert claim(lead).json()["claim"] is None
        g = httpx.get(f"{API}/safety/appeals/{aid}", headers=lead["h"], timeout=30)
        assert g.status_code == 404 and g.text.replace(f"/api/v1/safety/appeals/{aid}", "P") == unknown404(lead).text.replace("/api/v1/safety/zz-tscheck-unknown-route", "P")
        m2 = acct("rM"); staff(m2["id"], "moderator")
        assert claim(m2).json()["claim"]["case_id"] == aid
        g, ev, r = _decide(m2, aid, "reverse")
        assert ev.status_code == 200, ev.text[:200]
        assert r.status_code == 200, r.text[:300]
        assert mdb().safety_hidden.count_documents({"$or": [{"_id": subj["id"]}, {"account": subj["id"]}]}) == 0
        ap = notices(subj).json()["notices"][0]["appeal"]
        assert ap and ap["status"] == "reversed", ap
        # uphold path
        lead2, rep2, subj2, cid2, _ = hidden_case("uL", "uS")
        aid2 = appeal(subj2, notices(subj2).json()["notices"][0]["decision_id"]).json()["appeal_id"]
        assert claim(m2).json()["claim"]["case_id"] == aid2
        _, _, r2 = _decide(m2, aid2, "uphold")
        assert r2.status_code == 200, r2.text[:300]
        ap2 = notices(subj2).json()["notices"][0]["appeal"]
        assert ap2["status"] == "upheld", ap2
    finally:
        cleanup()
