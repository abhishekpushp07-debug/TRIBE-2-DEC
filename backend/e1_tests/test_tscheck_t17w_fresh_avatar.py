"""T17w: a brand-new account (never saved a profile) sets its first photo with the profile_rev from GET /profile/me."""
import io

import httpx
from PIL import Image

from conftest import API, sign_in_native, xff


def png() -> bytes:
    b = io.BytesIO()
    Image.new("RGB", (64, 64), (20, 100, 80)).save(b, "PNG")
    return b.getvalue()


def test_fresh_account_first_avatar():
    tok = sign_in_native("t17wav")
    h = {**xff(), "authorization": f"Bearer {tok['access_token']}"}
    with httpx.Client(timeout=30) as c:
        me = c.get(f"{API}/profile/me", headers=h)
        assert me.status_code == 200, me.text[:200]
        rev = me.json()["profile_rev"]
        data = png()
        g = c.post(f"{API}/storage/uploads", json={"purpose": "avatar", "content_type": "image/png", "size": len(data)}, headers=h)
        assert g.status_code in (200, 201), g.text[:200]
        g = g.json()
        p = c.put(f"{API}/storage/uploads/{g['upload_id']}", content=data,
                  headers={**h, "content-type": "image/png", "x-upload-grant": g["upload_grant"]})
        assert p.status_code in (200, 201, 204), p.text[:200]
        a = c.post(f"{API}/profile/me/avatar", json={"upload_id": g["upload_id"], "profile_rev": rev}, headers=h)
        assert a.status_code == 200, f"POST /profile/me/avatar rev={rev} -> {a.status_code} {a.text[:200]}"
        assert rev == 0, rev
        new_rev = a.json()["profile_rev"]
        assert new_rev == 1, a.text[:200]
        m2 = c.get(f"{API}/profile/me", headers=h).json()
        assert m2["profile_rev"] == 1
        assert (m2["fields"]["avatar"]["value"] or {}).get("asset_id"), str(m2)[:300]
        d = c.delete(f"{API}/profile/me/avatar", params={"profile_rev": new_rev}, headers=h)
        assert d.status_code == 200, d.text[:200]


def test_fresh_account_remove_noop():
    tok = sign_in_native("t17wrm")
    h = {**xff(), "authorization": f"Bearer {tok['access_token']}"}
    with httpx.Client(timeout=30) as c:
        rev = c.get(f"{API}/profile/me", headers=h).json()["profile_rev"]
        d = c.delete(f"{API}/profile/me/avatar", params={"profile_rev": rev}, headers=h)
        print("REMOVE", d.status_code, d.text[:200])
        assert d.status_code == 200, d.text[:200]
