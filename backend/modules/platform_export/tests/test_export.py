"""U-01 tests: whitelist-only downloads, byte-identical SHA-256, 404 for everything else, page lists all 5,
existing app unchanged (schema identical, harness still exits 0 / 2)."""
import hashlib
import json
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from modules.platform_export import router as export  # the router.py module (package re-exports nothing)

BACKEND = Path(__file__).resolve().parents[3]
PREVIEW = "https://tribe-campus-1--8mnnzfpi.preview.emergentagent.com"  # a synthetic preview host (U-01c guard)
NAMES = ["tribe-skills-bundle.zip", "START-HERE.md", "PASTE-PROMPT.md", "MANIFEST.md", "ALL-SKILLS-ONE-FILE.md"]


@pytest.fixture(scope="module")
def client():
    app = FastAPI()
    app.include_router(export.router, include_in_schema=False)
    return TestClient(app, base_url=PREVIEW)


def test_whitelist_is_exactly_five_absolute_paths():
    assert list(export.FILES) == NAMES
    assert all(p.is_absolute() and p.is_file() for p, _, _ in export.FILES.values())


@pytest.mark.parametrize("name", NAMES)
def test_download_identical_to_disk(client, name):
    r = client.get(f"/api/v1/export/files/{name}")
    assert r.status_code == 200
    disk = export.FILES[name][0].read_bytes()
    assert hashlib.sha256(r.content).hexdigest() == hashlib.sha256(disk).hexdigest()
    assert r.headers["content-disposition"] == f'attachment; filename="{name}"'
    want = "application/zip" if name.endswith(".zip") else "text/markdown; charset=utf-8"
    assert r.headers["content-type"] == want


@pytest.mark.parametrize("path", [
    "/api/v1/export/files/unknown.md",
    "/api/v1/export/files/README.md",
    "/api/v1/export/files/start-here.md",
    "/api/v1/export/files/../server.py",
    "/api/v1/export/files/..%2Fserver.py",
    "/api/v1/export/files/..%2f..%2fbackend%2f.env",
    "/api/v1/export/files/%2e%2e%2fMANIFEST.md",
    "/api/v1/export/files/%2e%2e",
    "/api/v1/export/files/MANIFEST.md%00",
    "/api/v1/export/files/export%2Ftribe-skills-bundle.zip",
    "/api/v1/export/files/%252e%252e%252fMANIFEST.md",
    "/api/v1/export/files/",
])
def test_everything_else_is_404(client, path):
    r = client.get(path)
    assert r.status_code == 404
    assert b"Tribe" not in r.content[:200]


@pytest.mark.parametrize("raw", ["..", "../MANIFEST.md", "../../backend/.env", "/etc/passwd", "export/../MANIFEST.md",
                                 "MANIFEST.md/", " MANIFEST.md", "manifest.md", "%2e%2e%2fMANIFEST.md"])
def test_raw_names_never_resolve(raw):
    """HTTP clients normalise '..' before sending; call the handler directly with raw names as well."""
    import asyncio

    from fastapi import HTTPException

    from starlette.requests import Request

    req = Request({"type": "http", "method": "GET", "path": "/", "headers": [(b"host", b"tribe-test.preview.emergentagent.com")],
                   "app": FastAPI()})
    with pytest.raises(HTTPException) as e:
        asyncio.run(export.export_file(req, raw))
    assert e.value.status_code == 404


def test_page_lists_all_five(client):
    r = client.get("/api/v1/export/")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/html")
    t = r.text
    assert "<title>Tribe: skills &amp; plan bundle</title>" in t
    assert "Download the zip, then follow START-HERE.md" in t
    for n in NAMES:
        assert f'href="/api/v1/export/files/{n}"' in t
        assert hashlib.sha256(export.FILES[n][0].read_bytes()).hexdigest() in t
    assert t.index("tribe-skills-bundle.zip") < t.index("START-HERE.md\"")
    assert "<script" not in t and "http" not in t and "@import" not in t and "<link" not in t


def test_server_mounts_export_outside_schema():
    import server  # noqa: PLC0415

    paths = {r.path for r in server.app.routes}
    assert {"/api/v1/export/", "/api/v1/export/files/{name}"} <= paths
    schema = server.app.openapi()
    assert not any(p.startswith("/api/v1/export") for p in schema["paths"])
    with TestClient(server.app, base_url=PREVIEW) as c:
        assert c.get("/api/openapi.json").json() == schema
        assert c.get("/api/v1/export/").status_code == 200


@pytest.mark.quiet_db_subprocess  # T14-R1: the harness run takes the exclusive quiet-db lock itself
@pytest.mark.parametrize("args,code", [((), 0), (("--self-test-break-control",), 2)])
def test_harness_unchanged(tmp_path, args, code):
    p = subprocess.run([sys.executable, "tests/harness/run.py", "--profile", "read-only", "--runs-dir",
                        str(tmp_path), *args], cwd=BACKEND, capture_output=True, text=True, timeout=120)
    assert p.returncode == code, p.stdout
    rec = json.loads(next(tmp_path.glob("run_*.json")).read_text())
    by = {c["name"]: c["status"] for c in rec["checks"]}
    if code == 0:
        assert by["api.baseline_route_table_preserved"] == by["api.baseline_schema_unchanged"] == "passed"
