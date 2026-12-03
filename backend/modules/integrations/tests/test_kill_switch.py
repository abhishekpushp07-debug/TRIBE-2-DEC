"""Tribe 7 P5 (REQ-11, REQ-12, JRN-7): kill switch disables cleanly; custody report has names, never values."""
import asyncio
import json

import httpx
from fastapi import FastAPI

from modules.integrations import client, ops, state
from modules.integrations.routes import router
from modules.integrations.tests.test_client import Fake
from modules.integrations.tests.test_webhooks import URL, ev, signed
from modules.platform_flags import store
from tests.worker_db import install_small_app_clients  # noqa: E402  REQ-30


def test_disable_then_custody(integ):
    db, secret = integ
    app = FastAPI()
    app.include_router(router)

    async def phase(expect_on):
        state.reset()
        install_small_app_clients()
        store.reset_cache()
        client.reset()
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
            body, h = signed(secret, ev(f"k{expect_on}", rid="R9", seq=1 if expect_on else 2))
            hook = await c.post(URL, content=body, headers=h)
            ref = (await c.get("/api/v1/integrations/refs/test.webhook/R9")).json()
            assert (await c.get("/api/v1/integrations/status")).status_code == 404  # CLI only (Tribe 8 P0)
        st = await state.status("test.webhook")
        f = Fake()
        out = await client.call("test.webhook", "refresh", f.refresh, fallback="unavailable", deadline_ms=200)
        return hook.status_code, ref, st, out.outcome, f.calls

    on = asyncio.run(phase(True))
    assert on == (200, {"status": "available", "state": "active"}, "enabled", "ok", 1)
    ops.disable(db, "test.webhook", "owner", "exit drill")
    off = asyncio.run(phase(False))
    assert off == (404, {"status": "unavailable"}, "disabled", "disabled", 0)
    assert db.integ_records.find_one({"_id": "test.webhook:R9"})["seq"] == 1  # the 404 webhook changed nothing
    assert db.flags_audit.find_one({"action": "emergency-off", "operator": "owner"})

    rep = ops.custody(db, "test.webhook")
    text = json.dumps(rep)
    assert secret not in text
    assert rep["kill_switch"] == {"flag": "integrations.test_webhook", "emergency_off": True}
    assert rep["stored_references"] == [{"collection": "integ_records", "count": 1}]
    assert {c["env"]: c["set"] for c in rep["credentials_to_revoke"]} == {
        "INTEG_TEST_WEBHOOK_SECRET": True, "INTEG_TEST_WEBHOOK_SECRET_NEXT": False, "INTEG_TEST_WEBHOOK_OVERLAP_UNTIL": False}
    assert "Delete integ_records" in rep["data_to_delete"]
    ops.enable(db, "test.webhook", "owner", "drill over")
    assert asyncio.run(phase(True))[0] == 200
