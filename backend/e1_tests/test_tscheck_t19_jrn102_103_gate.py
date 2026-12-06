"""JRN-102 + JRN-103: canonical 404 staff gate (non-staff, signed-out, after revoke) and claim order S0 before S3."""
import sys; sys.path.insert(0, "/app/backend/e1_tests")  # noqa: E702
import uuid

import httpx

from t19_world import API, acct, report, case_for, staff, revoke, claim, cleanup

import pytest  # noqa: E402

# T19-C1 housekeeping: the T19 live checks share preview's one global claim queue, so two of them on different xdist
# workers would claim each other's cases; `preview_quiet` (exclusive) runs each with nothing else (T14-R1 precedent).
pytestmark = pytest.mark.preview_quiet

ROUTES = [("GET", "/safety/staff/me"), ("GET", "/safety/queues"), ("POST", "/safety/claims"),
          ("POST", "/safety/claims/case_x/renew"), ("DELETE", "/safety/claims/case_x"),
          ("GET", "/safety/cases/case_x"), ("POST", "/safety/cases/case_x/actions")]


def _norm(r, path):
    return r.status_code, r.text.replace(path, "<p>"), r.headers.get("content-type")


def test_staff_gate_and_claim_order():
    try:
        m, b3, b0, rep = acct("gM"), acct("gB3"), acct("gB0"), acct("gR")
        for who, h in (("member", m["h"]), ("signed_out", {"x-tribe-app-version": "1.0.0"})):
            for meth, p in ROUTES:
                hh = {**h, "Idempotency-Key": uuid.uuid4().hex}
                r = httpx.request(meth, f"{API}{p}", headers=hh, json={} if meth == "POST" else None, timeout=30)
                u = httpx.request(meth, f"{API}/zz-unknown-{uuid.uuid4().hex[:6]}", headers=hh, json={} if meth == "POST" else None, timeout=30)
                assert r.status_code == 404, (who, meth, p, r.status_code, r.text[:150])
                assert _norm(r, f"/api/v1{p}")[0::2] == _norm(u, u.request.url.path)[0::2], (who, p)
                assert _norm(r, f"/api/v1{p}")[1] == _norm(u, u.request.url.path)[1], (who, p, r.text[:150], u.text[:150])
        assert report(rep, b3["handle"], cat="spam").status_code == 201
        assert report(rep, b0["handle"], cat="child_safety").status_code == 201
        case_for(b3["id"]); c0 = case_for(b0["id"])
        staff(m["id"], "moderator")
        assert httpx.get(f"{API}/safety/staff/me", headers=m["h"], timeout=30).status_code == 200
        first = claim(m).json()["claim"]
        assert first["case_id"] == c0["_id"] and first["severity"] == "S0", first
        second = claim(m).json()["claim"]
        assert second and second["severity"] == "S3", second
        revoke(m["id"])
        r = httpx.get(f"{API}/safety/queues", headers=m["h"], timeout=30)
        assert r.status_code == 404, r.text[:150]
    finally:
        cleanup()
