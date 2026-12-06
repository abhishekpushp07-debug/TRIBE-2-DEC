"""JRN-95 + JRN-96: dedupe, idempotency, refusals; staff action without Idempotency-Key -> 428."""
import sys; sys.path.insert(0, "/app/backend/e1_tests")  # noqa: E702
import concurrent.futures as cf
import uuid

import httpx

from t19_world import API, acct, report, case_for, staff, cleanup, mdb


def test_dedupe_idempotency_refusals():
    try:
        a, b, s = acct("dA"), acct("dB"), acct("dS")
        k = uuid.uuid4().hex
        r1 = report(a, b["handle"], key=k); r2 = report(a, b["handle"], key=k)
        assert r1.status_code == 201 and r2.json()["receipt_id"] == r1.json()["receipt_id"], r2.text
        r3 = report(a, b["handle"])  # new key, same reporter+subject+category while open
        assert r3.json()["receipt_id"] == r1.json()["receipt_id"], r3.text
        r4 = report(a, b["handle"], key=k, cat="spam")
        assert r4.status_code in (409, 422) and "idempot" in r4.text.lower(), f"{r4.status_code} {r4.text[:200]}"
        k2 = uuid.uuid4().hex
        with cf.ThreadPoolExecutor(2) as ex:
            rs = list(ex.map(lambda _: report(a, b["handle"], cat="hate", key=k2), range(2)))
        assert {r.json().get("receipt_id") for r in rs if r.status_code == 201} and len({r.json().get("receipt_id") for r in rs if r.status_code == 201}) == 1, [r.text for r in rs]
        assert httpx.post(f"{API}/blocks", headers=b["h"], json={"handle": a["handle"]}, timeout=30).status_code in (200, 201)
        assert report(a, b["handle"], cat="other").status_code == 201
        assert mdb().safety_reports.count_documents({"reporter": a["id"], "subject": b["id"], "category": "harassment"}) == 1
        r = report(a, a["handle"]); assert r.status_code == 422 and "report_self" in r.text, r.text
        r = report(a, b["handle"], kind="post"); assert r.status_code == 422 and "report_kind_unavailable" in r.text, r.text
        r = report(a, b["handle"], cat="spam", note="x" * 501); assert r.status_code == 422, r.text
        r = report(a, b["handle"], cat="spam", note="hi\u200bthere"); assert r.status_code == 422, r.text
        # staff action without Idempotency-Key
        staff(s["id"], "lead")
        c = case_for(b["id"])
        r = httpx.post(f"{API}/safety/cases/{c['_id']}/actions", headers=s["h"], timeout=30,
                       json={"action": "dismiss", "reason_code": "no_violation", "expected_rev": c["rev"], "expected_profile_rev": 1})
        assert r.status_code == 428, f"{r.status_code} {r.text[:200]}"
    finally:
        cleanup()
