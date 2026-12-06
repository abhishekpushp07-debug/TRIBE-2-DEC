"""U-01d: /api/v1/export (no slash) is an unknown route everywhere except preview hosts."""
import pytest
from fastapi.testclient import TestClient

from modules.platform_export import router as export
from tests.not_here import shape

PUBLIC = "tribe-campus--4ho1yjy0.preview.emergentagent.com"
INTERNAL = "tribe-campus--4ho1yjy0.cluster-2.preview.emergentcf.cloud"


@pytest.fixture(scope="module")
def client():
    import server  # noqa: PLC0415  the real app, so the framework's slash redirect is in play

    return TestClient(server.app, follow_redirects=False)


@pytest.mark.parametrize("headers", [{"host": "billpe.ai"}, {"host": "tribe-campus.emergent.host"}, {"host": ""},
                                     {"host": "localhost:8001"}, {"host": "billpe.ai", "x-forwarded-host": PUBLIC},
                                     {"host": INTERNAL, "x-forwarded-host": PUBLIC, "forwarded": "host=x"}])
@pytest.mark.parametrize("method", ["GET", "HEAD", "POST", "OPTIONS"])
def test_no_slash_is_unknown_route_off_preview(client, headers, method):
    r = client.request(method, "/api/v1/export", headers=headers)
    unknown = client.request(method, "/api/v1/nothing-here", headers=headers)
    assert r.status_code == unknown.status_code == 404
    assert shape(r, strict=True) == shape(unknown, strict=True) and "location" not in r.headers  # T8-C2: instance = path


def test_no_slash_redirects_on_preview(client):
    r = client.get("/api/v1/export", headers={"host": INTERNAL, "x-forwarded-host": PUBLIC})
    assert r.status_code == 307 and r.headers["location"] == "/api/v1/export/"
    page = client.get(r.headers["location"], headers={"host": INTERNAL, "x-forwarded-host": PUBLIC})
    assert page.status_code == 200 and export.TITLE.replace("&", "&amp;") in page.text


def test_schema_still_has_no_export_paths(client):
    assert not any(p.startswith("/api/v1/export") for p in client.app.openapi()["paths"])
