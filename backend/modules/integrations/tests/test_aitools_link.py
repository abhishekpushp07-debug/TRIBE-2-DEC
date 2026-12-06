"""Tribe 7 P6 (REQ-13, JRN-8, JRN-9): the AItools link endpoint. A synthetic URL is used in tests only."""
import dataclasses

from fastapi import FastAPI
from fastapi.testclient import TestClient

from modules.integrations import registry, routes
from modules.platform_flags import cli as flags_cli
from modules.platform_flags import store
from tests.worker_db import install_small_app_clients  # noqa: E402  REQ-30

H = {"x-tribe-app-version": "1.0.0"}
SYNTHETIC = "https://aitools.example.invalid/start"


def client():
    install_small_app_clients()  # motor is bound to one event loop; each TestClient runs its own
    store.reset_cache()
    a = FastAPI()
    a.include_router(routes.router)
    return TestClient(a)


def test_off_by_default_then_on_returns_only_the_registry_url(integ, monkeypatch):
    db, _ = integ
    assert registry.BY_KEY["aitools.link"].settings["destination_url"] == ""  # empty for now (root ruling)
    with client() as c:
        assert c.get("/api/v1/integrations/aitools-link", headers=H).status_code == 404
    flags_cli.set_rule(db, "aitools.link", "environment", "preview", True, "tests", "show the row")
    store.reset_cache()
    with client() as c:
        assert c.get("/api/v1/integrations/aitools-link", headers=H).json() == {"url": None}  # nothing set: row hidden
    patched = dataclasses.replace(registry.BY_KEY["aitools.link"], settings={"destination_url": SYNTHETIC})
    monkeypatch.setitem(registry.BY_KEY, "aitools.link", patched)
    with client() as c:
        r = c.get("/api/v1/integrations/aitools-link", headers=H)
        assert r.json() == {"url": SYNTHETIC}
        assert c.get("/api/v1/integrations/aitools-link", headers={"x-tribe-app-version": "0.9.0"}).status_code == 404


def test_only_plain_https_destinations():
    ok = routes.safe_destination
    assert ok(SYNTHETIC) == SYNTHETIC
    for bad in ("", "http://aitools.example.invalid", "javascript:alert(1)", "https://user:pw@aitools.example.invalid",
                "https://", "ftp://x.example.invalid", "https://u@aitools.example.invalid/x"):
        assert ok(bad) is None, bad
