"""JRN-93 + JRN-112: neutral receipt and resolution (unknown / blocked either way / closing)."""
import sys; sys.path.insert(0, "/app/backend/e1_tests")  # noqa: E702
import time
import uuid

import httpx

from t19_world import API, acct, report, case_for, mdb, cleanup, IDS

SHAPE_HEADERS = ("content-type", "cache-control", "content-length")


def _shape(r):
    j = r.json()
    return r.status_code, sorted(j), j["status"], j["receipt_id"][:4], {k: r.headers.get(k) for k in SHAPE_HEADERS}


def test_receipt_neutral_and_resolution():
    try:
        a, b, bl1, bl2, cl = (acct(x) for x in ("rA", "rB", "rBl1", "rBl2", "rCl"))
        assert httpx.post(f"{API}/blocks", headers=bl1["h"], json={"handle": a["handle"]}, timeout=30).status_code in (200, 201)
        assert httpx.post(f"{API}/blocks", headers=a["h"], json={"handle": bl2["handle"]}, timeout=30).status_code in (200, 201)
        dl = httpx.post(f"{API}/account/deletion", headers=cl["h"], json={}, timeout=30)
        assert dl.status_code == 200, f"closing fixture: {dl.status_code} {dl.text[:200]}"
        unknown = f"tscheckzz{uuid.uuid4().hex[:8]}"
        real = report(a, b["handle"], note="tscheck harassment note SECRETNOTE")
        assert real.status_code == 201, real.text
        assert real.json()["receipt_id"].startswith("rpt_") and real.json()["status"] == "received"
        assert real.json()["received_at"].endswith("+00:00") or real.json()["received_at"].endswith("Z")
        base = _shape(real)
        others = {n: report(a, h) for n, h in (("unknown", unknown), ("blocked_by", bl1["handle"]),
                                               ("blocker", bl2["handle"]), ("closing", cl["handle"]))}
        for n, r in others.items():
            assert r.status_code == 201, (n, r.text)
            assert _shape(r)[:4] == base[:4], (n, _shape(r), base)
            assert set(r.headers.keys()) == set(real.headers.keys()), (n, r.headers.keys())
        d = mdb()
        end = time.time() + 15; evt = None
        while time.time() < end and not evt:
            evt = d.events_outbox.find_one({"entity_id": real.json()["receipt_id"]}) or \
                d.events_staged.find_one({"entity_id": real.json()["receipt_id"]})
            time.sleep(0.3)
        assert evt and evt["type"] == "moderation.report_received" and "SECRETNOTE" not in str(evt), str(evt)[:300]
        time.sleep(4)
        u = d.safety_reports.find_one({"_id": others["unknown"].json()["receipt_id"]})
        assert u and u["resolved"] is False, str(u)[:200]
        assert d.safety_cases.count_documents({"subject": u["subject"]}) == 0
        for n, who in (("blocked_by", bl1), ("blocker", bl2), ("closing", cl)):
            c = case_for(who["id"])
            assert c and c.get("open"), f"{n}: no case"
        dlr = httpx.get(f"{API}/account/deletion", headers=cl["h"], timeout=30).json()
        httpx.delete(f"{API}/account/deletion", params={"rev": dlr["rev"]}, headers=cl["h"], timeout=30)
    finally:
        cleanup()
