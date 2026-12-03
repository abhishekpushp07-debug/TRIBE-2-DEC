"""Tribe 5 P2: evaluation order, fail-closed matrix (Q-2), guard 404 with zero writes, signature."""
import base64
import json
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from dotenv import dotenv_values
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pymongo import MongoClient

from tests.harness.quiet_db import quiet_db

from modules.platform_flags import registry, signing, store
from modules.platform_flags.evaluate import Context, evaluate
from modules.platform_flags.routes import router

NOW = datetime(2026, 12, 3, 12, 0, tzinfo=timezone.utc)
CTX = Context(environment="preview", campus="CAMPUS_A", app_version="1.0.0")
K = "platform.flag_probe"
ENV = dotenv_values(store.__file__.rsplit("/modules/", 1)[0] + "/.env")


def rule(scope, match, value, minutes=None, at=0, key=K):
    return {"key": key, "scope": scope, "match": match, "value": value, "created_at": NOW + timedelta(seconds=at),
            "expires_at": None if minutes is None else NOW + timedelta(minutes=minutes)}


def snap(*rules, emergency=()):
    return {"rules": list(rules), "emergency": [{"target": t, "active": True} for t in emergency]}


# ---------------------------------------------------------------- order (REQ-8)
def test_default_off_and_environment_on():
    assert evaluate(K, CTX, snap(), NOW) is False
    assert evaluate(K, CTX, snap(rule("environment", "preview", True)), NOW) is True


def test_app_version_beats_environment():
    s = snap(rule("environment", "preview", True), rule("app_version", "1.0.0", False))
    assert evaluate(K, CTX, s, NOW) is False


def test_campus_beats_app_version_and_only_for_that_campus():
    s = snap(rule("app_version", "1.0.0", False), rule("campus", "CAMPUS_A", True))
    assert evaluate(K, CTX, s, NOW) is True
    assert evaluate(K, Context("preview", "CAMPUS_B", "1.0.0"), s, NOW) is False


def test_account_beats_campus():
    s = snap(rule("campus", "CAMPUS_A", True), rule("account", "ACC_1", False))
    assert evaluate(K, Context("preview", "CAMPUS_A", "1.0.0", "ACC_1"), s, NOW) is False


def test_expired_override_ignored():
    s = snap(rule("campus", "CAMPUS_A", True, minutes=2))
    assert evaluate(K, CTX, s, NOW + timedelta(minutes=1)) is True
    assert evaluate(K, CTX, s, NOW + timedelta(minutes=3)) is False


def test_emergency_beats_everything_except_exempt():
    s = snap(rule("account", "ACC_1", True), rule("campus", "CAMPUS_A", True), emergency=[f"key:{K}"])
    assert evaluate(K, Context("preview", "CAMPUS_A", "1.0.0", "ACC_1"), s, NOW) is False
    assert evaluate("safety.reporting", CTX, snap(emergency=["key:safety.reporting", "risk:standard"]), NOW) is True


def test_risk_class_emergency_never_hides_shell_tabs_but_key_emergency_can():
    s = snap(emergency=["risk:standard"])
    assert all(evaluate(k, CTX, s, NOW) for k in registry.BY_KEY if k.startswith("shell."))
    assert evaluate("shell.tribes", CTX, snap(emergency=["key:shell.tribes"]), NOW) is False


def test_safety_reporting_on_for_old_clients():
    assert evaluate("safety.reporting", Context("preview", None, "0.9.0"), snap(), NOW) is True
    assert evaluate("safety.reporting", Context("preview", None, None), snap(), NOW) is True


def test_emergency_by_risk_class():
    s = snap(rule("environment", "preview", True, key="confessions.anonymous"), emergency=["risk:protected"])
    assert evaluate("confessions.anonymous", CTX, s, NOW) is False


def test_latest_rule_wins_within_scope():
    s = snap(rule("campus", "CAMPUS_A", True, at=0), rule("campus", "CAMPUS_A", False, at=5))
    assert evaluate(K, CTX, s, NOW) is False


# ---------------------------------------------------------------- fail closed (Q-2): 0 feature-on results
LANES = [e.key for e in registry.ENTRIES if e.audience not in ("shell", "safety")]
ALL_ON = snap(*[rule("environment", "preview", True, key=k) for k in LANES])


def _cases():
    cases = []
    broken = [None, {"rules": None}, {"rules": [{"key": K}]}, {"rules": [rule("campus", "CAMPUS_A", True) | {"created_at": None}] * 2},
              {"rules": "x", "emergency": []}, {"rules": [], "emergency": [{"nope": 1}]}]
    for i, b in enumerate(broken):
        for k in LANES[:6]:
            cases.append((f"error[{i}] {k}", k, CTX, b))
    for i in range(20):
        cases.append((f"unknown key {i}", f"unknown.key_{i}", CTX, ALL_ON))
    for v in ["0.9.9", "0.0.1", "", None, "abc", "1.0", "1.0.0.0", "v1.0.0"]:
        for k in LANES[:6]:
            cases.append((f"old/invalid client {v!r} {k}", k, Context("preview", "CAMPUS_A", v), ALL_ON))
    off_parent = snap(*ALL_ON["rules"], emergency=["key:platform.flag_probe", "key:posts.campus_post",
                                                   "key:files.campus_files"])
    for k in ["platform.flag_probe_child", "events.campus_event", "photos.campus_photo", "video.campus_video",
              "drive.campus_drive"]:
        cases.append((f"prerequisite off {k}", k, CTX, off_parent))
    return cases


CASES = _cases()


def test_fail_closed_matrix_has_100_cases_and_zero_on():
    assert len(CASES) >= 100
    on = [name for name, k, ctx, s in CASES if evaluate(k, ctx, s, NOW)]
    print(f"fail-closed cases {len(CASES)}, feature-on results {len(on)}")
    assert on == []


def test_control_all_on_snapshot_really_turns_lanes_on():
    assert all(evaluate(k, CTX, ALL_ON, NOW) for k in LANES)


# ---------------------------------------------------------------- guard + /flags through the router
@pytest.fixture()
def client(monkeypatch):
    name = f"tribe_harness_flags_{uuid.uuid4().hex[:8]}"
    monkeypatch.setenv("FLAGS_DB_NAME", name)
    monkeypatch.setenv("MONGO_URL", ENV["MONGO_URL"])
    store._client = None
    store.reset_cache()
    app = FastAPI()
    app.include_router(router)
    m = MongoClient(ENV["MONGO_URL"], tz_aware=True)
    with quiet_db(), TestClient(app) as c:
        yield c, m[name]
        m.drop_database(name)
    store._client = None
    store.reset_cache()


H = {"x-tribe-app-version": "1.0.0", "x-tribe-campus": "CAMPUS_A"}


def test_guard_off_is_problem_404_with_zero_writes(client):
    c, d = client
    before = sorted(d.list_collection_names())
    for method in ("get", "post"):
        r = getattr(c, method)("/api/v1/flags/test/guarded", headers=H)
        assert r.status_code == 404 and r.headers["content-type"].startswith("application/problem+json")
        assert r.json() == {"type": "about:blank", "title": "Not Found", "status": 404, "instance": "/api/v1/flags/test/guarded"}
    assert sorted(d.list_collection_names()) == before and d.flags_probe_writes.count_documents({}) == 0


def test_guard_on_runs_handler_and_writes_once(client):
    c, d = client
    d.flags_rules.insert_one(rule("campus", "CAMPUS_A", True))
    assert c.post("/api/v1/flags/test/guarded", headers=H).json() == {"ok": True, "wrote": 1}
    assert c.post("/api/v1/flags/test/guarded", headers={**H, "x-tribe-campus": "CAMPUS_B"}).status_code == 404
    assert d.flags_probe_writes.count_documents({}) == 1


def test_db_unreachable_means_off(monkeypatch, client):
    c, _ = client
    monkeypatch.setenv("MONGO_URL", "mongodb://127.0.0.1:1/?serverSelectionTimeoutMS=200")
    store._client = None
    store.reset_cache()
    assert c.get("/api/v1/flags/test/guarded", headers=H).status_code == 404
    assert c.get("/api/v1/flags/test/safety", headers=H).status_code == 200  # Tribe 6 REQ-1: never guarded
    r = c.get("/api/v1/flags", headers=H)  # never a signed all-off guess: 503 problem, the client keeps its copy
    assert r.status_code == 503 and "signature" not in r.json()


def test_flags_payload_signed_and_tamper_detected(client, monkeypatch, request):
    """Signs with a key generated here (REQ-27: the preview file is not loaded outside positive preview)."""
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
    raw = Ed25519PrivateKey.generate().private_bytes(serialization.Encoding.Raw, serialization.PrivateFormat.Raw,
                                                     serialization.NoEncryption())
    monkeypatch.setenv("FLAGS_SIGNING_KEY", base64.b64encode(raw).decode())
    monkeypatch.setenv("FLAGS_SIGNING_KID", "test-1")
    signing._key.cache_clear()
    request.addfinalizer(signing._key.cache_clear)  # never leak the test key into later tests
    c, _ = client
    body = c.get("/api/v1/flags", headers=H).json()
    assert body["signed"] is True and body["kid"] == "test-1"
    p = json.loads(body["payload"])
    assert set(p["flags"]) == set(registry.BY_KEY) and p["registry_version"] == registry.REGISTRY_VERSION
    assert [k for k, v in p["flags"].items() if v] == sorted(k for k, e in registry.BY_KEY.items() if e.default)
    pub = Ed25519PublicKey.from_public_bytes(base64.b64decode(signing.public_key_b64()))
    pub.verify(base64.b64decode(body["signature"]), body["payload"].encode())
    tampered = body["payload"].replace('"platform.flag_probe":false', '"platform.flag_probe":true')
    assert tampered != body["payload"]
    with pytest.raises(Exception):
        pub.verify(base64.b64decode(body["signature"]), tampered.encode())
