"""T13 JRN-10: served /api/openapi.json == docs/contracts/openapi.json (minus the T12-R2 `x-hidden` snapshot section,
which is by design never served), contract check 0 findings, routes_digest unchanged, read-only harness exit 0, and
identity operations (email request/verify, devices, methods, lock) byte-equal to the T12-C1 (43fabda) contract."""
import json
import subprocess

import httpx
import pytest

from modules.platform_evidence.history import HISTORY_BASE

import t13

API = "http://localhost:8001/api"
BASE_DIGEST = "sha256:640c1631ad46403a5286fa2ad18d12454fca8f30c339d104c1f35fe4b6787fed"  # T9-C1 .. T15-C1
# T16 P1 (CS-175) and P2 (CS-176), approved contract changes: the storage routes are added; nothing else changes.
# T16 P1 alone was sha256:6728402a31b8c0628b0e5b3fe03ce24bdc33df5f108151e54552e70066a8df4d.
# T16-C1 (storage routes only) was sha256:89f56c9ca8e2ba92e0cfcaec170c14e5a421ca7e8839db7cf33123e14b560ac4.
# T17 P1 (CS-019): + GET/PATCH /api/v1/profile/me (sha256:f7ba757…5ce9). T17 P2 (CS-020): + GET
# /api/v1/profile/me/preview and GET /api/v1/profiles/{handle}/card; nothing else changes.
# T17 P3 (CS-021): + POST and DELETE /api/v1/profile/me/avatar (P2: sha256:ca2dcfba…0f7a).
# T17-C1 was sha256:899895d9ab566845c4aaf74142f9aced5e26f7283a4c3e7dcd2a2d8b532c8b42.
# T18 P1 (CS-022), approved contract change: + the 3 block routes (sha256:1a31747e1d1dcadd42bd05cd0bfa666f64f4dd5be6d941f9504f0d021bdb3624).
# T18 P2 (CS-023): + the 3 mute routes (sha256:8f9b1a474502c5832ce3eb5c912b9ea4af251f2f908b98f0bbd34dba8fc84316).
# T18 P3a (CS-024): + the 4 account deletion routes (T18-C1 sha256:a0b2ff38b0639898555db67cfc96844730f97ba6cc6a9d0eff7ff70580e64e28).
# T19 P1a (CS-133): + POST /api/v1/reports and GET /api/v1/reports/mine (sha256:aa469d0a…1511).
# T19 P3a-1 (CS-135): + the 6 safety staff routes (sha256:89b22060…e50a).
# T19 P3a-2 (CS-135): + POST /api/v1/safety/cases/{case_id}/actions (sha256:424e3c54…3332).
# T20 P1 (CS-136): + POST /api/v1/safety/cases/{case_id}/evidence; nothing else changes in the route table.
# T20 P2a2-1 (CS-137): + GET /api/v1/safety/notices/mine and POST /api/v1/safety/appeals.
# T20 P2a2-2 (CS-137): + GET /api/v1/safety/appeals/{case_id} and POST /api/v1/safety/appeals/{case_id}/decisions.
# T21 P1 (CS-139): + POST /api/v1/safety/restrictions/{restriction_id}/lift (a lead lifts a restriction).
DIGEST = "sha256:cecd41c6037308f73f82d7c57799563ec39d68e5586c5c5efc067eda91510af2"
STORAGE_ROUTES = ["GET /api/v1/storage/media/{asset_id}", "POST /api/v1/storage/assets/{asset_id}/read-grant",
                  "POST /api/v1/storage/assets/{asset_id}/revoke", "POST /api/v1/storage/uploads",
                  "PUT /api/v1/storage/uploads/{upload_id}"]
PROFILE_ROUTES = ["DELETE /api/v1/profile/me/avatar", "GET /api/v1/profile/me", "GET /api/v1/profile/me/preview",
                  "PATCH /api/v1/profile/me", "POST /api/v1/profile/me/avatar",
                  "GET /api/v1/profiles/{handle}/card"]  # T17 P1, P2, P3
BLOCK_ROUTES = ["DELETE /api/v1/blocks/{handle}", "GET /api/v1/blocks", "POST /api/v1/blocks",  # T18 P1
                "DELETE /api/v1/mutes/{handle}", "GET /api/v1/mutes", "POST /api/v1/mutes",  # T18 P2
                "DELETE /api/v1/account/deletion", "GET /api/v1/account/deletion", "POST /api/v1/account/deletion",
                "POST /api/v1/account/deletion/code",  # T18 P3a
                "GET /api/v1/reports/mine", "POST /api/v1/reports",  # T19 P1a
                "DELETE /api/v1/safety/claims/{case_id}", "GET /api/v1/safety/cases/{case_id}",
                "GET /api/v1/safety/queues", "GET /api/v1/safety/staff/me", "POST /api/v1/safety/claims",
                "POST /api/v1/safety/claims/{case_id}/renew",  # T19 P3a-1
                "POST /api/v1/safety/cases/{case_id}/actions",  # T19 P3a-2
                "POST /api/v1/safety/cases/{case_id}/evidence",  # T20 P1
                "GET /api/v1/safety/notices/mine", "POST /api/v1/safety/appeals",  # T20 P2a2-1
                "GET /api/v1/safety/appeals/{case_id}", "POST /api/v1/safety/appeals/{case_id}/decisions",  # T20 P2a2-2
                "POST /api/v1/safety/restrictions/{restriction_id}/lift"]  # T21 P1


def digest_without_storage() -> tuple[str, list[str]]:
    """The served route table's digest with the T16 storage routes taken out, and those routes."""
    import hashlib
    from server import app
    from modules.platform_release import info
    table = info.route_table(app)
    rest = [line for line in table if not line.split(" ", 1)[1].startswith(("/api/v1/storage/", "/api/v1/profile/", "/api/v1/profiles/", "/api/v1/blocks", "/api/v1/mutes", "/api/v1/account/deletion", "/api/v1/reports", "/api/v1/safety/"))]
    return "sha256:" + hashlib.sha256("\n".join(rest).encode()).hexdigest(), sorted(set(table) - set(rest))


def test_routes_digest_changes_only_by_storage_routes():
    base, added = digest_without_storage()
    assert base == BASE_DIGEST and added == sorted(PROFILE_ROUTES + STORAGE_ROUTES + BLOCK_ROUTES), (base, added)
IDENT = ("/auth/email/request", "/auth/email/verify", "/auth/devices", "/auth/methods", "/auth/lock")


def _served():
    return httpx.get(f"{API}/openapi.json", timeout=20).json()


def test_openapi_parity_and_digest():
    s = _served()
    snap = json.load(open("/app/docs/contracts/openapi.json"))
    snap.pop("x-hidden", None)
    assert s == snap
    r = httpx.get(f"{API}/v1/release", timeout=20)
    assert r.status_code == 200 and r.json()["routes_digest"] == DIGEST, r.text[:200]


@pytest.mark.quiet_db_subprocess  # T14-R1: the harness run takes the exclusive quiet-db lock itself
def test_contract_check_zero_findings_and_harness():
    r = subprocess.run([t13.PY, "-m", "modules.platform_api.contract", "check"], cwd=t13.CWD, capture_output=True,
                       text=True, timeout=120)
    assert r.returncode == 0 and json.loads(r.stdout)["findings"] == [], r.stdout[-400:]
    # The read-only proof needs a quiet database, and mongod's `top` counts every client. Inside the parallel full
    # suite another worker may be writing, so look for a quiet window (T14 P1): retry only that one check.
    import time  # noqa: PLC0415
    for _ in range(6):
        h = subprocess.run([t13.PY, "tests/harness/run.py", "--profile", "read-only", "--runs-dir",
                            "/tmp/t13_harness"], cwd=t13.CWD, capture_output=True, text=True, timeout=150)
        noisy = "db.writes_confined" in h.stdout and h.stdout.count("test failure  ") == 2
        if h.returncode == 0 or not noisy:
            break
        time.sleep(3)
    assert h.returncode == 0, h.stdout[-400:]


def _resolve(spec, node, depth=0):
    if depth > 12:
        return node
    if isinstance(node, dict):
        if "$ref" in node:
            cur = spec
            for p in node["$ref"].lstrip("#/").split("/"):
                cur = cur[p]
            return _resolve(spec, cur, depth + 1)
        return {k: _resolve(spec, v, depth + 1) for k, v in node.items()}
    if isinstance(node, list):
        return [_resolve(spec, v, depth + 1) for v in node]
    return node


def test_identity_shapes_equal_t12_c1():
    old = json.loads(subprocess.run(["git", "show", f"{HISTORY_BASE}:docs/contracts/openapi.json"], cwd="/app",
                                    capture_output=True, text=True, check=True).stdout)
    new = _served()
    paths = [p for p in old["paths"] if any(k in p for k in IDENT)]
    assert len(paths) >= 5, paths
    diff = [p for p in paths if _resolve(old, old["paths"][p]) != _resolve(new, new["paths"].get(p, {}))]
    print("identity paths compared:", len(paths), "diff:", diff)
    assert not diff, diff
