"""JRN-118/119: notices shape; appeal idempotency; conflict; one appeal per decision; non-subject 404."""
import sys; sys.path.insert(0, "/app/backend/e1_tests")  # noqa: E702
import uuid
import pytest
from t20_world import hidden_case, cleanup, notices, appeal, acct

pytestmark = pytest.mark.preview_quiet


def test_notices_and_appeal():
    try:
        lead, rep, subj, cid, _ = hidden_case("nL", "nS")
        stranger = acct("nX")
        n = notices(subj); assert n.status_code == 200
        it = n.json()["notices"][0]
        assert it["action"] == "hide_profile" and it["reason_code"] == "impersonation" and it["decided_at"] and it["appeal_window_ends_at"], it
        for bad in (rep["id"], rep["handle"], "reporter", "note", "report_count", "tscheck evidence note"):
            assert bad not in n.text, bad
        did = it["decision_id"]; k = uuid.uuid4().hex
        a1 = appeal(subj, did, "tscheck stmt", key=k); a2 = appeal(subj, did, "tscheck stmt", key=k)
        assert a1.status_code == 201 and a2.status_code in (200, 201) and a1.json()["appeal_id"] == a2.json()["appeal_id"], (a1.text[:200], a2.text[:200])
        c = appeal(subj, did, "tscheck different", key=k)
        assert c.status_code == 409 or c.status_code == 422, (c.status_code, c.text[:200])
        a3 = appeal(subj, did, "tscheck another")
        assert a3.status_code in (200, 201) and a3.json()["appeal_id"] == a1.json()["appeal_id"], a3.text[:200]
        x = appeal(stranger, did)
        assert x.status_code == 404, x.text[:200]
        assert notices(subj).json()["notices"][0]["appeal"], "appeal not surfaced on notice"
        print("conflict", c.status_code, c.text[:120])
    finally:
        cleanup()
