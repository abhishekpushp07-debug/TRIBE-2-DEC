import time
import httpx
from conftest import API, sign_in_native, xff


def _refresh(c, rt):
    return c.post(f"{API}/auth/refresh", json={"refresh_token": rt}, headers=xff())


def test_refresh_grace_replay_and_family_revoke():
    a = sign_in_native("rotA")
    b = sign_in_native("rotB")
    with httpx.Client(timeout=30) as c:
        r1 = _refresh(c, a["refresh_token"]); assert r1.status_code == 200, r1.text[:200]
        r2 = _refresh(c, a["refresh_token"]); assert r2.status_code == 200, r2.text[:200]
        assert r1.json()["refresh_token"] == r2.json()["refresh_token"], "immediate replay gave a different pair"
        time.sleep(16)
        late = _refresh(c, a["refresh_token"]); assert late.status_code == 401, late.status_code
        newer = _refresh(c, r1.json()["refresh_token"]); assert newer.status_code == 401, f"family not revoked: {newer.status_code}"
        h = {"Authorization": f"Bearer {r1.json()['access_token']}", "x-tribe-app-version": "1.0.0"}
        assert c.get(f"{API}/auth/me", headers=h).status_code == 401
        other = _refresh(c, b["refresh_token"]); assert other.status_code == 200, f"other family hurt: {other.status_code}"
