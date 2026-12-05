import httpx
from t18_world import API, world, aid, mdb

M = f"{API}/mutes"


def test_mute_invisible_to_target_list_scope_and_unmute():
    w = world(); a, c = w["a"], w["c"]
    db = mdb()
    before = httpx.get(f"{API}/profiles/{a['handle']}/card", headers=c["h"], timeout=30)
    ep0 = (db.profile_records.find_one({"_id": aid("c")}) or {}).get("policy_epoch", 0)
    t = httpx.post(M, headers=a["h"], json={"handle": c["handle"], "duration": "8h", "scope": "topic"}, timeout=30)
    assert t.status_code == 422 and t.json()["code"] == "mute_scope_unavailable"
    r = httpx.post(M, headers=a["h"], json={"handle": c["handle"], "duration": "7d"}, timeout=30)
    assert r.status_code == 200 and r.json()["muted"] is True, r.text
    after = httpx.get(f"{API}/profiles/{a['handle']}/card", headers=c["h"], timeout=30)
    assert before.status_code == after.status_code and before.content == after.content
    assert before.headers.get("etag") == after.headers.get("etag")
    assert (db.profile_records.find_one({"_id": aid("c")}) or {}).get("policy_epoch", 0) == ep0
    lst = httpx.get(M, headers=a["h"], timeout=30).json()["mutes"]
    mine = [m for m in lst if m["handle"] == c["handle"]]
    assert mine and 7 * 86400 - 120 < mine[0]["seconds_left"] <= 7 * 86400
    assert c["handle"] not in str(httpx.get(M, headers=c["h"], timeout=30).json())
    assert httpx.delete(f"{M}/{c['handle']}", headers=a["h"], timeout=30).status_code == 200
    assert httpx.delete(f"{M}/{c['handle']}", headers=a["h"], timeout=30).status_code == 404
