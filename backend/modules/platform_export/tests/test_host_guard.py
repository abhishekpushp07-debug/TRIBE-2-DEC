"""U-01c tests: the export routes serve only on preview hosts and fail closed on anything else.

Header facts these tests encode (observed through the preview edge, docs/evidence/utility/U-01c/evidence.md):
- the edge sets X-Forwarded-Host to the public preview host and overwrites any client value;
- the pod sees Host = <app>.cluster-N.preview.emergentcf.cloud;
- client-sent Forwarded / X-Original-Host pass through untouched, so their presence means "ambiguous".
"""
import asyncio
import hashlib
import os

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.requests import Request

from modules.platform_export import router as export

PUBLIC = "tribe-campus--4ho1yjy0.preview.emergentagent.com"
INTERNAL = "tribe-campus--4ho1yjy0.cluster-2.preview.emergentcf.cloud"
NAMES = list(export.FILES)
PATHS = ["/api/v1/export/"] + [f"/api/v1/export/files/{n}" for n in NAMES]


def _app(allow_local: bool = False) -> FastAPI:
    app = FastAPI()
    app.include_router(export.router, include_in_schema=False)
    if allow_local:
        setattr(app.state, export.TEST_LOCAL_FLAG, True)
    return app


@pytest.fixture(scope="module")
def client():
    return TestClient(_app())


def _get(client, path, host=None, **extra):
    headers = dict(extra)
    if host is not None:
        headers["host"] = host
    return client.get(path, headers=headers)


def _unknown_404(client):
    return client.get("/api/route-that-does-not-exist", headers={"host": "billpe.ai"})


# ---- served on preview
@pytest.mark.parametrize("headers", [
    {"host": INTERNAL, "x-forwarded-host": PUBLIC},  # the real preview shape
    {"host": PUBLIC},  # direct, no proxy header
    {"host": INTERNAL, "x-forwarded-host": PUBLIC.upper() + ":443"},  # case and port are normalised
])
def test_preview_serves_page_and_all_files_byte_identical(client, headers):
    page = client.get("/api/v1/export/", headers=headers)
    assert page.status_code == 200 and "Tribe: skills &amp; plan bundle" in page.text
    for n in NAMES:
        r = client.get(f"/api/v1/export/files/{n}", headers=headers)
        assert r.status_code == 200
        assert hashlib.sha256(r.content).digest() == hashlib.sha256(export.FILES[n][0].read_bytes()).digest()


# ---- refused everywhere else, with the same 404 as an unknown route
REFUSED = [
    ("production emergent.host", {"host": "tribe-campus.emergent.host"}),
    ("production custom domain", {"host": "billpe.ai"}),
    ("production via proxy", {"host": "tribe-campus.emergent.host", "x-forwarded-host": "billpe.ai"}),
    ("localhost without test flag", {"host": "localhost:8001"}),
    ("127.0.0.1 without test flag", {"host": "127.0.0.1"}),
    ("suffix spoof", {"host": "preview.emergentagent.com.evil.com"}),
    ("label spoof", {"host": "xpreview.emergentagent.com"}),
    ("bare preview apex", {"host": "preview.emergentagent.com"}),
    ("trailing dot", {"host": PUBLIC + "."}),
    ("empty host", {"host": ""}),
    ("XFH spoof on production Host", {"host": "billpe.ai", "x-forwarded-host": PUBLIC}),
    ("XFH spoof on emergent.host", {"host": "tribe-campus.emergent.host", "x-forwarded-host": PUBLIC}),
    ("XFH spoof on localhost", {"host": "localhost", "x-forwarded-host": PUBLIC}),
    ("internal host, production XFH", {"host": INTERNAL, "x-forwarded-host": "billpe.ai"}),
    ("internal host without XFH", {"host": INTERNAL}),
    ("XFH list", {"host": INTERNAL, "x-forwarded-host": f"{PUBLIC}, billpe.ai"}),
    ("XFH empty", {"host": INTERNAL, "x-forwarded-host": ""}),
    ("Forwarded present", {"host": INTERNAL, "x-forwarded-host": PUBLIC, "forwarded": "host=billpe.ai"}),
    ("X-Original-Host present", {"host": INTERNAL, "x-forwarded-host": PUBLIC, "x-original-host": "billpe.ai"}),
    ("bad port", {"host": PUBLIC + ":http"}),
    ("userinfo trick", {"host": f"{PUBLIC}@billpe.ai"}),
]


@pytest.mark.parametrize("label,headers", REFUSED, ids=[r[0] for r in REFUSED])
def test_non_preview_is_plain_404(client, label, headers):
    unknown = _unknown_404(client)
    for path in PATHS:
        r = client.get(path, headers=headers)
        assert r.status_code == 404, (label, path)
        assert r.content == unknown.content and r.headers["content-type"] == unknown.headers["content-type"]
        assert "content-disposition" not in r.headers and "cache-control" not in r.headers


def test_missing_host_header_fails_closed():
    req = Request({"type": "http", "method": "GET", "path": "/api/v1/export/", "headers": [], "app": _app()})
    assert export.preview_host_allowed(req) is False


def test_duplicate_host_or_xfh_headers_fail_closed():
    for raw in ([(b"host", PUBLIC.encode()), (b"host", b"billpe.ai")],
                [(b"host", INTERNAL.encode()), (b"x-forwarded-host", PUBLIC.encode()),
                 (b"x-forwarded-host", PUBLIC.encode())]):
        req = Request({"type": "http", "method": "GET", "path": "/", "headers": raw, "app": _app()})
        assert export.preview_host_allowed(req) is False


@pytest.mark.parametrize("method", ["HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"])
def test_other_methods_are_plain_404_even_on_preview(client, method):
    for headers in ({"host": INTERNAL, "x-forwarded-host": PUBLIC}, {"host": "billpe.ai"}):
        r = client.request(method, "/api/v1/export/files/MANIFEST.md", headers=headers)
        assert r.status_code == 404  # never 405, which would reveal the route


def test_localhost_only_with_explicit_test_flag(monkeypatch):
    for k in ("EXPORT_ALLOW_LOCAL", "EXPORT_ALLOW_LOCAL_FOR_TESTS", export.TEST_LOCAL_FLAG, "ALLOW_LOCALHOST"):
        monkeypatch.setenv(k, "1")
    plain = TestClient(_app())
    assert plain.get("/api/v1/export/", headers={"host": "localhost:8001"}).status_code == 404  # env never enables it
    local = TestClient(_app(allow_local=True))
    for h in ("localhost", "localhost:8001", "127.0.0.1:8001"):
        assert local.get("/api/v1/export/", headers={"host": h}).status_code == 200
    assert local.get("/api/v1/export/", headers={"host": "billpe.ai"}).status_code == 404
    assert local.get("/api/v1/export/", headers={"host": "localhost", "x-forwarded-host": "billpe.ai"}).status_code == 404
    assert os.environ.get(export.TEST_LOCAL_FLAG) == "1"


def test_guard_is_called_by_both_handlers():
    req = Request({"type": "http", "method": "GET", "path": "/", "headers": [(b"host", b"billpe.ai")], "app": _app()})
    from fastapi import HTTPException

    for coro in (export.export_page(req), export.export_file(req, "MANIFEST.md")):
        with pytest.raises(HTTPException) as e:
            asyncio.run(coro)
        assert e.value.status_code == 404
