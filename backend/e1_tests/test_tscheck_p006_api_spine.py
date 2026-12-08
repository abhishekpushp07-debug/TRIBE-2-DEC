import httpx

B = "http://localhost:8001/api"


def test_health():
    r = httpx.get(f"{B}/health")
    assert r.status_code == 200 and r.json() == {"ok": True, "db": True}
    assert r.headers.get("x-correlation-id")
    assert "no-store" in r.headers.get("cache-control", "")


def test_openapi_31():
    r = httpx.get(f"{B}/openapi.json")
    assert r.status_code == 200 and r.json()["openapi"].startswith("3.1")


def test_404_problem():
    r = httpx.get(f"{B}/does-not-exist")
    assert r.status_code == 404
    assert r.headers["content-type"].startswith("application/problem+json")
    j = r.json()
    for k in ("type", "title", "status", "code", "correlationId"):
        assert k in j, k


def test_413_problem():
    r = httpx.post(f"{B}/health", content=b"x" * (70 * 1024), headers={"content-type": "application/json"})
    assert r.status_code == 413, (r.status_code, r.text[:200])
    assert r.headers["content-type"].startswith("application/problem+json")
