"""JRN-113: moderator vocab lacks unhide_profile; lead vocab has hide+unhide."""
import sys; sys.path.insert(0, "/app/backend/e1_tests")  # noqa: E702
import uuid
import httpx
import pytest
from t20_world import API, acct, report, case_for, staff, claim, cleanup

pytestmark = pytest.mark.preview_quiet


def test_vocab_by_role():
    try:
        mod, lead, rep, subj = acct("vM"), acct("vL"), acct("vR"), acct("vS")
        assert report(rep, subj["handle"]).status_code == 201
        c = case_for(subj["id"])
        staff(mod["id"], "moderator")
        assert claim(mod).json()["claim"]["case_id"] == c["_id"]
        vm = httpx.get(f"{API}/safety/cases/{c['_id']}", headers=mod["h"], timeout=30).json()["vocab"]["actions"]
        assert "hide_profile" in vm and "unhide_profile" not in vm, vm
        r = httpx.delete(f"{API}/safety/claims/{c['_id']}", headers={**mod["h"], "Idempotency-Key": uuid.uuid4().hex}, timeout=30)
        assert r.status_code in (200, 204), r.text[:200]
        staff(lead["id"], "lead")
        assert claim(lead).json()["claim"]["case_id"] == c["_id"]
        vl = httpx.get(f"{API}/safety/cases/{c['_id']}", headers=lead["h"], timeout=30).json()["vocab"]["actions"]
        assert "hide_profile" in vl and "unhide_profile" in vl, vl
    finally:
        cleanup()
