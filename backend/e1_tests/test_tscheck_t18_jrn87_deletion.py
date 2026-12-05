import concurrent.futures as cf
from datetime import datetime, timedelta, timezone

import httpx
from t18_world import API, world, aid, mdb, erasure_code

D = f"{API}/account/deletion"


def test_deletion_proof_grace_closing_404_and_cas_cancel():
    w = world(); a, c = w["a"], w["c"]
    db = mdb()
    # make C's own synthetic session stale (>10 min) so only the erasure code proves
    db.identity_sessions.update_one({"_id": c["s"]["session_id"]},
                                    {"$set": {"created_at": datetime.now(timezone.utc) - timedelta(minutes=30)}})
    st = httpx.post(D, headers=c["h"], json={}, timeout=30)
    assert st.status_code == 403 and st.json()["code"] == "erasure_proof_required", st.text
    code = erasure_code(c["email"], aid("c"))
    v = httpx.post(f"{API}/auth/email/verify", json={"email": c["email"], "code": code}, timeout=30)
    assert v.status_code != 200, v.text
    r = httpx.post(D, headers=c["h"], json={"code": code}, timeout=30)
    assert r.status_code == 200 and r.json()["state"] == "pending", r.text
    j = r.json()
    eff = datetime.fromisoformat(j["effective_at"].replace("Z", "+00:00"))
    req = datetime.fromisoformat(j["requested_at"].replace("Z", "+00:00"))
    assert abs((eff - req) - timedelta(days=14)) < timedelta(minutes=1)
    assert httpx.get(D, headers=c["h"], timeout=30).status_code == 200  # current session stays
    # closing account: block/mute target is 404
    assert httpx.post(f"{API}/blocks", headers=a["h"], json={"handle": c["handle"]}, timeout=30).status_code == 404
    assert httpx.post(f"{API}/mutes", headers=a["h"], json={"handle": c["handle"], "duration": "8h"}, timeout=30).status_code == 404
    assert httpx.get(f"{API}/profiles/{c['handle']}/card", headers=a["h"], timeout=30).status_code == 404
    rev = j["rev"]
    with cf.ThreadPoolExecutor(4) as ex:
        res = list(ex.map(lambda _: httpx.delete(D, params={"rev": rev}, headers=c["h"], timeout=30).status_code, range(4)))
    assert res.count(200) == 1 and all(s in (200, 409) for s in res), res
    assert httpx.get(D, headers=c["h"], timeout=30).json()["state"] == "cancelled"
    # restored: C is mutable again
    m = httpx.post(f"{API}/mutes", headers=a["h"], json={"handle": c["handle"], "duration": "8h"}, timeout=30)
    assert m.status_code == 200, m.text
    httpx.delete(f"{API}/mutes/{c['handle']}", headers=a["h"], timeout=30)
