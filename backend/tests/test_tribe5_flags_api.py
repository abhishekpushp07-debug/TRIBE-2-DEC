# Tribe 5 flags: public API journeys (JRN-1, JRN-2 schema, JRN-4, JRN-6, JRN-7 off-path), written by the Tribe 5
# testing agent and folded into the suite in Tribe 6 P0 (REQ-3). Read-only except the guarded POST, which must be
# refused without a write. The command-line journeys are covered by modules/platform_flags/tests/test_changes.py.
# Assumes the preview flags are at their defaults (no operator rule on platform.flag_probe while the suite runs).
import base64
import json
import os
import re
import time
from pathlib import Path
# Tribe 8: sign-in methods and their providers are on in preview by root's ruling; every other lane stays off.
PREVIEW_ON = {"identity.email_otp", "identity.google", "integrations.emergent_email", "integrations.google_signin",
              "identity.devices", "identity.backup_email",  # Tribe 9
              "platform.schema_runner",  # Tribe 10 REQ-23: on in preview, off in production
              "platform.events_workers",  # Tribe 13 CS-163 (D-44): on in preview, off in production
              "platform.contracts_projection",  # Tribe 15 P5 CS-221: on in preview, off in production
              "platform.storage_uploads",  # Tribe 16 P1 CS-175: on in preview, off in production
              "platform.storage_reads",  # Tribe 16 P2 CS-176: on in preview, off in production
              "profile.cards",  # Tribe 17 P1 CS-019: on in preview, off in production
              "relationships.blocks",  # Tribe 18 P1 CS-022: on in preview, off in production
              "relationships.mutes",  # Tribe 18 P2 CS-023: on in preview, off in production
              "identity.erasure",  # Tribe 18 P3a CS-024: on in preview, off in production
              "safety.triage",  # Tribe 19 P2 CS-134: on in preview, off in production (server-only)
              "safety.console",  # Tribe 19 P3a-1 CS-135: on in preview, off in production (server-only)
              "trust.revocation_fanout"}  # Tribe 21 P3 CS-141: on in preview, off in production (server-only)

import pytest
import requests
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[2]
import sys  # noqa: E402
sys.path.insert(0, str(ROOT / "backend"))
BASE_URL = (os.environ.get("EXPO_PUBLIC_BACKEND_URL") or dotenv_values(ROOT / "mobile/.env")["EXPO_PUBLIC_BACKEND_URL"]).rstrip("/")
V = {"x-tribe-app-version": "1.0.0"}
SHELL = {"shell.home", "shell.colleges", "shell.tribes", "shell.connections", "shell.create"}


def trusted_key(kid):
    src = (ROOT / "mobile/src/flags/trusted_keys.ts").read_text()
    m = re.search(r'"%s":\s*"([^"]+)"' % re.escape(kid), src)
    return base64.b64decode(m.group(1)) if m else None


def get_flags(headers):
    r = requests.get(f"{BASE_URL}/api/v1/flags", headers=headers, timeout=15)
    assert r.status_code == 200
    return r


# JRN-1: signed body, 24 keys, shell + safety on only, signature verifies with trusted public key
class TestFlagsEndpoint:
    def test_signed_shape_and_values(self):
        b = get_flags(V).json()
        assert b["signed"] is True and b["alg"] == "Ed25519" and b["kid"] == "preview-1"
        assert isinstance(b["payload"], str) and isinstance(b["signature"], str)
        p = json.loads(b["payload"])
        from modules.platform_flags.registry import BY_KEY
        assert set(p["flags"]) == set(BY_KEY) and len(p["flags"]) == len(BY_KEY)  # 32 since Tribe 7 P1
        on = {k for k, v in p["flags"].items() if v}
        assert SHELL | {"safety.reporting"} <= on <= SHELL | {"safety.reporting"} | PREVIEW_ON, on
        assert p["context"]["environment"] == "preview"
        assert p["context"]["app_version"] == "1.0.0"
        assert "registry_version" in p and "issued_at" in p

    def test_signature_verifies_with_trusted_key(self):
        b = get_flags(V).json()
        pk = Ed25519PublicKey.from_public_bytes(trusted_key(b["kid"]))
        pk.verify(base64.b64decode(b["signature"]), b["payload"].encode())  # raises if invalid

    def test_tampered_payload_fails_verification(self):
        b = get_flags(V).json()
        pk = Ed25519PublicKey.from_public_bytes(trusted_key(b["kid"]))
        bad = b["payload"].replace('"platform.flag_probe":false', '"platform.flag_probe":true')
        assert bad != b["payload"]
        with pytest.raises(Exception):
            pk.verify(base64.b64decode(b["signature"]), bad.encode())

    def test_cache_control_no_store(self):
        assert "no-store" in get_flags(V).headers.get("cache-control", "")

    @pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
    def test_p95_latency(self):
        s, ts = requests.Session(), []
        for _ in range(40):
            t = time.perf_counter()
            s.get(f"{BASE_URL}/api/v1/flags", headers=V, timeout=15)
            ts.append((time.perf_counter() - t) * 1000)
        ts.sort()
        p95 = ts[int(len(ts) * 0.95) - 1]
        print(f"p95={p95:.1f}ms")
        assert p95 < 600  # through public ingress; Q-4 target measured server-side in evidence


# JRN-2: schema lists /api/v1/flags only; hidden test/probe/export routes absent
class TestSchema:
    def test_openapi(self):
        paths = requests.get(f"{BASE_URL}/api/openapi.json", timeout=15).json()["paths"]
        assert "/api/v1/flags" in paths
        assert not [p for p in paths if "/test/" in p or "probe" in p or "export" in p], list(paths)


# JRN-4: guarded routes off -> RFC 9457 404, POST writes nothing
class TestGuardOff:
    @pytest.mark.parametrize("method", ["GET", "POST"])
    def test_problem_404(self, method):
        r = requests.request(method, f"{BASE_URL}/api/v1/flags/test/guarded", headers=V, timeout=15)
        assert r.status_code == 404
        assert r.headers["content-type"].startswith("application/problem+json")
        assert r.json() == {"type": "about:blank", "title": "Not Found", "status": 404, "instance": "/api/v1/flags/test/guarded"}

    def test_post_no_write(self):
        from pymongo import MongoClient
        env = dotenv_values(ROOT / "backend/.env")
        col = MongoClient(env["MONGO_URL"])[env["DB_NAME"]].flags_probe_writes
        before = col.count_documents({})
        for _ in range(3):
            assert requests.post(f"{BASE_URL}/api/v1/flags/test/guarded", headers=V, timeout=15).status_code == 404
        assert col.count_documents({}) == before


# JRN-6 / REQ-14 (iteration 8): old / missing / invalid version -> shell + safety.reporting on, everything else off
class TestOldClient:
    @pytest.mark.parametrize("hdr", [{"x-tribe-app-version": "0.9.0"}, {}, {"x-tribe-app-version": "garbage"},
                                     {"x-tribe-app-version": "1.0"}])
    def test_non_shell_off(self, hdr):
        p = json.loads(get_flags(hdr).json()["payload"])
        assert {k for k, v in p["flags"].items() if v} - PREVIEW_ON == SHELL | {"safety.reporting"}

    @pytest.mark.parametrize("hdr", [{"x-tribe-app-version": "0.9.0"}, {}, {"x-tribe-app-version": "garbage"}])
    def test_old_client_safety_route(self, hdr):
        r = requests.get(f"{BASE_URL}/api/v1/flags/test/safety", headers=hdr, timeout=15)
        assert r.status_code == 200  # REQ-14: reporting stays reachable on old clients

    @pytest.mark.parametrize("hdr", [{"x-tribe-app-version": "0.9.0"}, {}])
    def test_old_client_guarded_404(self, hdr):
        assert requests.get(f"{BASE_URL}/api/v1/flags/test/guarded", headers=hdr, timeout=15).status_code == 404

    def test_new_client_safety_route(self):
        assert requests.get(f"{BASE_URL}/api/v1/flags/test/safety", headers=V, timeout=15).status_code == 200


# JRN-7 (off path): child off while parent off
def test_child_off_when_parent_off():
    assert requests.get(f"{BASE_URL}/api/v1/flags/test/child", headers=V, timeout=15).status_code == 404
