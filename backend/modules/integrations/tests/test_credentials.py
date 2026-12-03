"""Tribe 7 P3 (REQ-7, REQ-8, JRN-4, JRN-5): overlap rotation and degraded startup."""
import asyncio
import secrets
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from modules.integrations import credentials, state
from modules.integrations.tests.test_webhooks import ev, post_all, signed


def iso(dt):
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def test_overlap_accepts_both_then_only_the_new(integ, monkeypatch):
    db, old = integ
    new = secrets.token_hex(32)
    monkeypatch.setenv("INTEG_TEST_WEBHOOK_SECRET_NEXT", new)
    monkeypatch.setenv("INTEG_TEST_WEBHOOK_OVERLAP_UNTIL", iso(datetime.now(timezone.utc) + timedelta(minutes=5)))
    res = asyncio.run(post_all([signed(old, ev("o1", rid="A", seq=1)), signed(new, ev("n1", rid="B", seq=1))]))
    assert [r[0] for r in res] == [200, 200]
    monkeypatch.setenv("INTEG_TEST_WEBHOOK_OVERLAP_UNTIL", iso(datetime.now(timezone.utc) - timedelta(seconds=1)))
    res = asyncio.run(post_all([signed(old, ev("o2", rid="C", seq=1)), signed(new, ev("n2", rid="D", seq=1))]))
    assert [r[0] for r in res] == [401, 200]
    assert db.integ_records.count_documents({"_id": "test.webhook:C"}) == 0


def test_next_without_overlap_end_is_not_trusted_and_degrades(integ, monkeypatch):
    db, old = integ
    monkeypatch.setenv("INTEG_TEST_WEBHOOK_SECRET_NEXT", secrets.token_hex(32))
    assert credentials.accepted_secrets("test.webhook", datetime.now(timezone.utc)) == []
    assert "INTEG_TEST_WEBHOOK_OVERLAP_UNTIL" in credentials.check_all()["test.webhook"]


def test_invalid_credential_at_startup_degrades_but_the_app_starts(integ, monkeypatch):
    db, secret = integ
    monkeypatch.setenv("INTEG_TEST_WEBHOOK_SECRET", "short")  # malformed
    import server
    with TestClient(server.app) as c:  # runs every startup handler
        assert c.get("/api/").status_code == 200
        assert c.get("/api/v1/integrations/status").status_code == 404  # CLI only (Tribe 8 P0)
        import asyncio as _a
        st = {k: _a.run(state.status(k)) for k in ("test.webhook", "emergent.email")}
        assert st["test.webhook"] == "degraded" and st["emergent.email"] == "disabled"
        assert "short" not in str(st) and "short" not in state.DEGRADED["test.webhook"]
        body, h = signed("short", ev("d1"))
        assert c.post("/api/v1/integrations/webhooks/test.webhook", content=body, headers=h).status_code == 404
    assert asyncio.run(state.usable("test.webhook")) is False
    state.DEGRADED.clear()
