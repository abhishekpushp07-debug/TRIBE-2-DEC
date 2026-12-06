"""JRN-98 + JRN-101: one case per subject, S0 clock, rev 3; queues view per lane."""
import sys; sys.path.insert(0, "/app/backend/e1_tests")  # noqa: E702
import time
from datetime import datetime, timedelta

import httpx

from t19_world import API, acct, report, staff, cleanup, mdb


def _dt(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)


def test_triage_one_case_s0_clock_queues():
    try:
        b, s = acct("tB"), acct("tS")
        reps = [acct(f"tR{i}") for i in range(3)]
        got = [report(r, b["handle"], cat=c) for r, c in zip(reps, ("spam", "harassment", "intimate_imagery"))]
        assert all(g.status_code == 201 for g in got), [g.text for g in got]
        ncii = _dt(got[2].json()["received_at"])
        d = mdb(); end = time.time() + 25; c = None
        while time.time() < end:
            c = d.safety_cases.find_one({"subject": b["id"], "open": True})
            if c and c.get("rev") == 3:
                break
            time.sleep(0.5)
        assert d.safety_cases.count_documents({"subject": b["id"], "open": True}) == 1
        assert c["severity"] == "S0" and c["rev"] == 3, {k: c[k] for k in ("severity", "rev")}
        assert abs(c["due_at"] - (ncii + timedelta(hours=2))) < timedelta(milliseconds=2), (c["due_at"], ncii)
        assert d.safety_case_versions.count_documents({"case_id": c["_id"]}) == 3
        staff(s["id"], "moderator")
        q = httpx.get(f"{API}/safety/queues", headers=s["h"], timeout=30)
        assert q.status_code == 200, q.text
        qs = q.json()["queues"]
        assert list(qs) == ["L", "S0", "S1", "S2", "S3", "A"], list(qs)  # T20 P2a2-1: + lane A
        assert qs["S0"]["open"] >= 1 and qs["S0"]["oldest_age_s"] is not None
        assert all({"open", "oldest_age_s", "due_within_1h", "past_due"} <= set(v) for v in qs.values())
    finally:
        cleanup()
