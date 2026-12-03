"""Pause-for-deploy guarantee (root, Tribe 8): in a production build every Tribe 8 route is inert.

The identity flags are on only through preview environment rules. In production they fall back to the registry
default, which is off, so each auth route answers 404 and the socket closes with 4404.
"""
from starlette.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from modules.identity.tests.support import H, app, ident  # noqa: F401
from modules.platform_flags.registry import BY_KEY

POSTS = ("/api/v1/auth/email/request", "/api/v1/auth/email/verify", "/api/v1/auth/google/exchange",
         "/api/v1/auth/session", "/api/v1/auth/refresh", "/api/v1/auth/signout")


def test_identity_flags_default_off():
    for k in ("identity.email_otp", "identity.google"):
        assert BY_KEY[k].default is False, k


def test_all_tribe8_routes_inert_in_production(ident, monkeypatch):
    monkeypatch.setenv("APP_URL", "https://tribe.example.invalid")  # a production URL: preview rules do not match
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        for p in POSTS:
            assert tc.post(p, json={}).status_code == 404, p
        assert tc.get("/api/v1/auth/me").status_code == 404
        ws = tc.websocket_connect("/api/v1/auth/live", headers=H).__enter__()
        try:
            ws.receive_json()
            code = None
        except WebSocketDisconnect as e:
            code = e.code
        assert code == 4404
    assert sink == [] and db.identity_accounts.count_documents({}) == 0
