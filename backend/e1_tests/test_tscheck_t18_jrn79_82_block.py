import httpx
from t18_world import API, world, aid, mdb

B = f"{API}/blocks"


def card(h, handle):
    return httpx.get(f"{API}/profiles/{handle}/card", headers=h, timeout=30)


def norm(r, real, fake):
    return r.content.replace(real.encode(), fake.encode())


def test_block_unavailable_both_ways_epochs_outbox_list_and_initiator_only():
    w = world(); a, b, c = w["a"], w["b"], w["c"]
    db = mdb()
    ep0 = {k: (db.profile_records.find_one({"_id": aid(k)}) or {}).get("policy_epoch", 0) for k in ("a", "b")}
    assert httpx.post(B, headers=a["h"], json={"handle": a["handle"]}, timeout=30).status_code == 422
    assert httpx.post(B, headers=a["h"], json={"handle": "pf_tscheck_nobody"}, timeout=30).status_code == 404
    r = httpx.post(B, headers=a["h"], json={"handle": b["handle"]}, timeout=30)
    assert r.status_code == 200 and r.json() == {"handle": b["handle"], "blocked": True}, r.text
    ep1 = {k: (db.profile_records.find_one({"_id": aid(k)}) or {}).get("policy_epoch", 0) for k in ("a", "b")}
    assert all(ep1[k] > ep0[k] for k in ep0), (ep0, ep1)
    pair = db.relationships_blocks.find_one({"pair": {"$all": [aid("a"), aid("b")]}})
    assert pair and pair["rev"] >= 1
    for ev in pair.get("pending_events", []):
        assert "@" not in str(ev) and b["handle"] not in str(ev)
    # both directions: canonical 404, byte-identical to unknown handle
    fake = "pf_zz" + b["handle"][5:]
    ab, unk = card(a["h"], b["handle"]), card(a["h"], fake)
    assert ab.status_code == 404 and norm(ab, b["handle"], fake) == unk.content
    ba, unk2 = card(b["h"], a["handle"]), card(b["h"], "pf_zz" + a["handle"][5:])
    assert ba.status_code == 404 and norm(ba, a["handle"], "pf_zz" + a["handle"][5:]) == unk2.content
    # blocked side cannot unblock; third party neither
    for who in (b, c):
        d = httpx.delete(f"{B}/{a['handle']}", headers=who["h"], timeout=30)
        assert d.status_code == 404, d.text
    # lists: only mine
    la = httpx.get(B, headers=a["h"], timeout=30).json()
    lb = httpx.get(B, headers=b["h"], timeout=30).json()
    assert b["handle"] in str(la) and a["handle"] not in str(lb)
    # initiator unblocks
    u = httpx.delete(f"{B}/{b['handle']}", headers=a["h"], timeout=30)
    assert u.status_code == 200, u.text
    assert httpx.delete(f"{B}/{b['handle']}", headers=a["h"], timeout=30).status_code == 404
