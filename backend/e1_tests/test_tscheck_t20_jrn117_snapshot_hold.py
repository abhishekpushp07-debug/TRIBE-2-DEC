"""JRN-117: hide decision snapshot + case_evidence retain hold ~44d; owner still loads own photo."""
import sys; sys.path.insert(0, "/app/backend/e1_tests")  # noqa: E702
import uuid
import httpx
import pytest
from t20_world import API, hidden_case, cleanup, mdb, acct

pytestmark = pytest.mark.preview_quiet


def test_snapshot_and_hold():
    try:
        lead, rep, subj, cid, asset = hidden_case("hL", "hS", photo=True)
        other = acct("hO")
        d = mdb(); dec = d.safety_decisions.find_one({"case_id": cid, "action": "hide_profile"})
        assert dec and dec.get("evidence"), dec and list(dec)
        h = d.storage_holds.find_one({"_id": dec["hold_id"]})
        assert h["reason"] == "case_evidence" and h["kind"] == "retain" and h["target"] == asset, h
        days = (h["until"] - dec["at"]).total_seconds() / 86400
        assert 43.9 < days < 44.1, days
        g = httpx.post(f"{API}/storage/assets/{asset}/read-grant", headers={**subj["h"], "Idempotency-Key": uuid.uuid4().hex}, timeout=30)
        assert g.status_code == 201, g.text[:200]
        m = httpx.get(f"{API}/storage/media/{asset}", headers={**subj["h"], "x-read-grant": g.json()["read_grant"]}, timeout=30)
        mo = httpx.get(f"{API}/storage/media/{asset}", headers=other["h"], timeout=30)
        assert mo.status_code == 404
        assert m.status_code == 200 and len(m.content) > 0, m.status_code
    finally:
        cleanup()
