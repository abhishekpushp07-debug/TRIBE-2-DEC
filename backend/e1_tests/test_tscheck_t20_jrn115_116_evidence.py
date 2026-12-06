"""JRN-115/116: notes hidden on read; evidence POST purpose=review returns notes + 1 access row; canonical 404s."""
import sys; sys.path.insert(0, "/app/backend/e1_tests")  # noqa: E702
import httpx
import pytest
from t20_world import API, acct, report, case_for, staff, claim, cleanup, mdb, unknown404
import t19_world as w

pytestmark = pytest.mark.preview_quiet


def norm(r, path):
    return r.text.replace(path, "P")


def test_evidence_access():
    try:
        lead, other, rep, subj = acct("eL"), acct("eO"), acct("eR"), acct("eS")
        assert report(rep, subj["handle"], note="tscheck evidence note text").status_code == 201
        c = case_for(subj["id"]); cid = c["_id"]
        staff(lead["id"], "lead"); staff(other["id"], "moderator")
        assert claim(lead).json()["claim"]["case_id"] == cid
        j = httpx.get(f"{API}/safety/cases/{cid}", headers=lead["h"], timeout=30).json()
        assert j["note_count"] == 1 and j["notes"] == [], (j["note_count"], j["notes"])
        d = mdb(); before = d.safety_access.count_documents({"case_id": cid})
        p = f"/api/v1/safety/cases/{cid}/evidence"
        e = httpx.post(f"{API}/safety/cases/{cid}/evidence", headers=lead["h"], json={"purpose": "review"}, timeout=30)
        assert e.status_code == 200 and "tscheck evidence note text" in e.text, e.text[:300]
        assert d.safety_access.count_documents({"case_id": cid}) == before + 1
        unk = unknown404(lead); ub = unk.text.replace("/api/v1/safety/zz-tscheck-unknown-route", "P")
        r1 = httpx.post(f"{API}/safety/cases/{cid}/evidence", headers=other["h"], json={"purpose": "review"}, timeout=30)
        r2 = httpx.post(f"{API}/safety/cases/{cid}/evidence", headers=lead["h"], json={"purpose": "curiosity"}, timeout=30)
        w.revoke(lead["id"])
        r3 = httpx.post(f"{API}/safety/cases/{cid}/evidence", headers=lead["h"], json={"purpose": "review"}, timeout=30)
        for name, r in (("unclaimed", r1), ("wrong_purpose", r2), ("revoked", r3)):
            assert r.status_code == 404 and norm(r, p) == ub, (name, r.status_code, r.text[:200], ub)
        assert d.safety_access.count_documents({"case_id": cid}) == before + 1
    finally:
        cleanup()
