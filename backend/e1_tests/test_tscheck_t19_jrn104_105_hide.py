"""JRN-104 + JRN-105: claimant case read privacy; hide_profile cascade (card/ETag/avatar 404, owner sees, Reviewed)."""
import sys; sys.path.insert(0, "/app/backend/e1_tests")  # noqa: E702
import io
import time

import httpx
from PIL import Image

from t19_world import API, acct, report, case_for, staff, claim, act, cleanup, mdb

import pytest  # noqa: E402

# T19-C1 housekeeping: the T19 live checks share preview's one global claim queue, so two of them on different xdist
# workers would claim each other's cases; `preview_quiet` (exclusive) runs each with nothing else (T14-R1 precedent).
pytestmark = pytest.mark.preview_quiet


def _avatar(b):
    buf = io.BytesIO(); Image.new("RGB", (64, 64), (20, 100, 80)).save(buf, "PNG"); data = buf.getvalue()
    rev = httpx.get(f"{API}/profile/me", headers=b["h"], timeout=30).json()["profile_rev"]
    g = httpx.post(f"{API}/storage/uploads", json={"purpose": "avatar", "content_type": "image/png", "size": len(data)}, headers=b["h"], timeout=30).json()
    httpx.put(f"{API}/storage/uploads/{g['upload_id']}", content=data, timeout=30,
              headers={**b["h"], "content-type": "image/png", "x-upload-grant": g["upload_grant"]})
    a = httpx.post(f"{API}/profile/me/avatar", json={"upload_id": g["upload_id"], "profile_rev": rev}, headers=b["h"], timeout=30)
    assert a.status_code == 200, a.text[:200]
    return httpx.get(f"{API}/profile/me", headers=b["h"], timeout=30).json()["fields"]["avatar"]["value"]["asset_id"]


def test_case_read_privacy_and_hide_cascade():
    try:
        lead, rep, b, other = acct("hL"), acct("hR"), acct("hB"), acct("hO")
        asset = _avatar(b)
        assert report(rep, b["handle"], cat="impersonation", note="tscheck impersonation note").status_code == 201
        c = case_for(b["id"])
        staff(lead["id"], "lead")
        cl = claim(lead).json()["claim"]; assert cl["case_id"] == c["_id"], cl
        cr = httpx.get(f"{API}/safety/cases/{c['_id']}", headers=lead["h"], timeout=30)
        assert cr.status_code == 200, cr.text[:200]
        j = cr.json(); txt = cr.text
        assert j["severity"] == "S2" and j["categories"] == {"impersonation": 1} and j["notes"][0]["note"] == "tscheck impersonation note"
        assert "profile_rev" in j["subject"] and "vocab" in j and "display_name" in j["subject"]["fields"]
        assert rep["id"] not in txt and rep["handle"] not in txt and "resend.dev" not in txt and "reporter" not in txt, txt[:300]
        assert "headline" not in j["subject"]["fields"], j["subject"]  # owner-only field absent
        assert mdb().safety_access.count_documents({"case_id": c["_id"]}) >= 1
        pre_card = httpx.get(f"{API}/profiles/{b['handle']}/card", headers=other["h"], timeout=30)
        r = act(lead, c["_id"], "hide_profile", j["rev"], j["subject"]["profile_rev"], reason="impersonation")
        assert r.status_code == 200 and r.json()["state"] != "open", r.text[:200]
        unk = httpx.get(f"{API}/profiles/tscheckzzunknown/card", headers=other["h"], timeout=30)
        card = httpx.get(f"{API}/profiles/{b['handle']}/card", headers={**other["h"], "If-None-Match": pre_card.headers.get("etag") or '"x"'}, timeout=30)
        assert card.status_code == 404 and card.text.replace(b["handle"], "H") == unk.text.replace("tscheckzzunknown", "H"), (card.status_code, card.text[:150], unk.text[:150])
        g = httpx.post(f"{API}/storage/assets/{asset}/read-grant", headers={**other["h"], "Idempotency-Key": "tscheck" + c["_id"][-10:]}, timeout=30)
        assert g.status_code == 404, g.text[:150]
        m = httpx.get(f"{API}/storage/media/{asset}", headers=other["h"], timeout=30)
        assert m.status_code == 404
        assert httpx.get(f"{API}/profile/me", headers=b["h"], timeout=30).status_code == 200
        assert mdb().safety_decisions.count_documents({"case_id": c["_id"]}) == 1
        end = time.time() + 15; st = None
        while time.time() < end:
            st = httpx.get(f"{API}/reports/mine", headers=rep["h"], timeout=30).json()["reports"][0]["state"]
            if st == "reviewed":
                break
            time.sleep(0.5)
        assert st == "reviewed", st
        assert pre_card.status_code == 404  # D-64 no campus: other member's card unavailable even before (note)
    finally:
        cleanup()
