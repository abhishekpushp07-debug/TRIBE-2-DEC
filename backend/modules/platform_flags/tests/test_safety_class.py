"""Tribe 6 P0 (REQ-1, JRN-1): safety and reporting routes are never flag-guarded."""

import pytest
from dotenv import dotenv_values
from fastapi import FastAPI
from fastapi.testclient import TestClient

from modules.platform_flags import registry, store
from modules.platform_flags.guard import require_flag
from modules.platform_flags.routes import router
from tests.harness.quiet_db import quiet_db
from tests.worker_db import install_small_app_clients, worker_db, worker_name

ENV = dotenv_values(__import__("pathlib").Path(__file__).resolve().parents[3] / ".env")
H = {"x-tribe-app-version": "1.0.0", "x-tribe-campus": "CAMPUS_A"}


def test_require_flag_refuses_every_safety_class_key():
    safety = [k for k, f in registry.BY_KEY.items() if f.risk == "safety"]
    assert safety == ["safety.reporting"]
    for k in safety:
        with pytest.raises(registry.RegistryError, match="never flag-guarded"):
            require_flag(k)


def test_registry_refuses_a_safety_class_lane():
    bad = registry.ENTRIES + (registry._f("posts.sneaky", "x", "t", risk="safety"),)
    with pytest.raises(registry.RegistryError, match="safety class"):
        registry.validate(bad)


def test_no_mounted_route_depends_on_a_safety_key():
    import server

    names = set()

    def walk(dep):
        for d in dep.dependencies:
            names.add(getattr(d.call, "__name__", ""))
            walk(d)

    for r in server.app.routes:
        if getattr(r, "dependant", None) is not None:
            walk(r.dependant)
    # AR DR SF40: no route may depend on a safety-class key. T19 P3a-1: `safety.console` (the staff console, REQ-148)
    # is a standard-risk key in the safety area, so the check is on the class, not the name.
    keyed = [n[len("require_flag["):-1] for n in names if n.startswith("require_flag[")]
    assert not [k for k in keyed if registry.BY_KEY[k].risk == "safety"], names
    assert "safety.console" in keyed and registry.BY_KEY["safety.reporting"].risk == "safety"


def _app():
    app = FastAPI()
    app.include_router(router)
    return app


@pytest.fixture()
def flags_db(monkeypatch):
    name = worker_name()
    monkeypatch.setenv("FLAGS_DB_NAME", name)
    monkeypatch.setenv("MONGO_URL", ENV["MONGO_URL"])
    install_small_app_clients()
    store.reset_cache()
    with quiet_db(), worker_db(ENV["MONGO_URL"], tz_aware=True) as d:
        yield d
    install_small_app_clients()
    store.reset_cache()


def test_reporting_answers_during_every_emergency(flags_db):
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc)
    flags_db.flags_rules.insert_one({"key": "platform.flag_probe", "scope": "campus", "match": "CAMPUS_A", "value": True,
                                     "operator": "t", "reason": "t", "created_at": now, "expires_at": None})
    with TestClient(_app()) as c:
        assert c.get("/api/v1/flags/test/guarded", headers=H).status_code == 200
        targets = [f"risk:{r}" for r in registry.RISK_CLASSES] + ["key:safety.reporting"]  # even a raw safety write
        flags_db.flags_emergency.insert_many([{"target": t, "active": True} for t in targets])
        flags_db.flags_meta.update_one({"_id": "epoch"}, {"$inc": {"n": 1}}, upsert=True)
        store.reset_cache()
        assert c.get("/api/v1/flags/test/guarded", headers=H).status_code == 404
        assert c.get("/api/v1/flags/test/safety", headers=H).json() == {"ok": True, "feature": "safety.reporting"}


def test_reporting_answers_during_a_flag_store_outage(monkeypatch):
    monkeypatch.setenv("FLAGS_DB_NAME", "tribe_harness_flags_outage")
    monkeypatch.setenv("MONGO_URL", "mongodb://127.0.0.1:1/?serverSelectionTimeoutMS=300")
    install_small_app_clients()
    store.reset_cache()
    try:
        with TestClient(_app()) as c:
            assert c.get("/api/v1/flags/test/guarded", headers=H).status_code == 404
            assert c.get("/api/v1/flags", headers=H).status_code == 503
            r = c.get("/api/v1/flags/test/safety", headers=H)
            assert r.status_code == 200 and r.json()["feature"] == "safety.reporting"
    finally:
        install_small_app_clients()
        store.reset_cache()
