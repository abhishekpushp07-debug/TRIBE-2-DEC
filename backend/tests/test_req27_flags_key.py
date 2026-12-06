"""REQ-27: the preview flags key is loaded only when the backend is positively identified as preview."""
import base64
import json
import sys
from pathlib import Path

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives import serialization
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.platform_flags import signing  # noqa: E402

PREVIEW = "https://tribe-campus-1--8mnnzfpi.preview.emergentagent.com"


@pytest.fixture(autouse=True)
def fresh_key(monkeypatch, tmp_path):
    """A stand-in preview key file (generated here), so the test never depends on or reads the real one."""
    sk = Ed25519PrivateKey.generate()
    seed = base64.b64encode(sk.private_bytes(serialization.Encoding.Raw, serialization.PrivateFormat.Raw,
                                             serialization.NoEncryption())).decode()
    f = tmp_path / "flags_signing.preview.env"
    f.write_text(f'FLAGS_SIGNING_KEY="{seed}"\nFLAGS_SIGNING_KID="preview-1"\n')
    monkeypatch.setattr(signing, "PREVIEW_FILE", f)
    monkeypatch.delenv("FLAGS_SIGNING_KEY", raising=False)
    monkeypatch.delenv("FLAGS_SIGNING_KID", raising=False)
    signing._key.cache_clear()
    yield
    signing._key.cache_clear()


@pytest.mark.parametrize("app_url", ["https://billpe.ai", "https://tribe-campus.emergent.host", "", None])
def test_not_positively_preview_never_loads_the_file(monkeypatch, app_url):
    if app_url is None:
        monkeypatch.delenv("APP_URL", raising=False)
    else:
        monkeypatch.setenv("APP_URL", app_url)
    env = signing.sign('{"x":1}')
    assert env == {"signed": False, "alg": None, "kid": None, "payload": '{"x":1}', "signature": None}
    assert signing.public_key_b64() is None


def test_preview_loads_the_file(monkeypatch):
    monkeypatch.setenv("APP_URL", PREVIEW)
    env = signing.sign("{}")
    assert env["signed"] is True and env["kid"] == "preview-1"


def test_environment_key_wins_everywhere(monkeypatch):
    sk = Ed25519PrivateKey.generate()
    seed = base64.b64encode(sk.private_bytes(serialization.Encoding.Raw, serialization.PrivateFormat.Raw,
                                             serialization.NoEncryption())).decode()
    monkeypatch.setenv("APP_URL", "https://billpe.ai")
    monkeypatch.setenv("FLAGS_SIGNING_KEY", seed)
    monkeypatch.setenv("FLAGS_SIGNING_KID", "prod-test")
    env = signing.sign("{}")
    assert env["signed"] is True and env["kid"] == "prod-test"


def test_simulated_production_flags_route_is_unsigned(monkeypatch):
    """End to end through the real /api/v1/flags route: production with the file present serves signed:false."""
    from dotenv import dotenv_values
    from modules.platform_flags import routes as flag_routes, store
    monkeypatch.setenv("APP_URL", "https://billpe.ai")
    monkeypatch.setenv("MONGO_URL", dotenv_values(Path(__file__).resolve().parents[1] / ".env")["MONGO_URL"])
    monkeypatch.setenv("FLAGS_DB_NAME", "tribe_harness_req27_flags_readonly")  # read-only: an empty store = defaults
    monkeypatch.setattr(store, "_client", None)
    store.reset_cache()
    app = FastAPI()
    app.include_router(flag_routes.router)
    with TestClient(app) as c:
        r = c.get("/api/v1/flags", headers={"x-tribe-app-version": "1.0.0"})
    body = r.json()
    assert r.status_code == 200 and body["signed"] is False and body["kid"] is None and body["signature"] is None
    assert json.loads(body["payload"])["context"]["environment"] == "production"
