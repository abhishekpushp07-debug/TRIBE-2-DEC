"""Tribe 6 P6 (REQ-8, REQ-16, JRN-9): close-out decisions, with a fake target served by httpx.MockTransport."""
import json

import httpx

from modules.platform_release import closeout
from modules.platform_release.common import git

HEAD = git("rev-parse", "HEAD")


def manifest(commit=HEAD):
    from modules.platform_release.candidate import lockfiles
    return {"id": "T6-T", "source_commit": commit, "lockfiles": lockfiles(commit),
            "flags": {"registry_version": 2, "registry_digest": "d"},
            "declared_routes": {"schema_paths": ["/api/", "/api/v1/release"], "file_sha256": routes_sha(commit),
                                "route_digest": DIGEST}}


def table_digest(lines) -> str:
    import hashlib
    return "sha256:" + hashlib.sha256("\n".join(sorted(set(lines))).encode()).hexdigest()


TABLE = ["GET /api/", "GET /api/v1/release", "GET /api/v1/export", "WS /api/v1/auth/live"]  # hidden ones included
DIGEST = table_digest(TABLE)


def routes_sha(commit):
    import subprocess
    from modules.platform_release.common import REPO, sha256_bytes
    return sha256_bytes(subprocess.run(["git", "show", f"{commit}:backend/tests/harness/added_routes.py"], cwd=REPO,
                                       capture_output=True, check=True).stdout)


def target(commit=HEAD[:7], mid="T6-T", digest="d", paths=("/api/", "/api/v1/release"), neg=404, release_status=200,
           routes_digest=DIGEST, schema=True):
    def handler(req: httpx.Request):
        p = req.url.path
        if p == "/api/v1/release":
            body = {"commit": commit, "manifest_id": mid, "build_time": "t"}
            if routes_digest is not None:
                body["routes_digest"] = routes_digest
            return httpx.Response(release_status, json=body)
        if p == "/api/openapi.json" and not schema:
            return httpx.Response(404)
        if p == "/api/v1/flags":
            return httpx.Response(200, json={"payload": json.dumps({"registry_version": 2, "registry_digest": digest})})
        if p == "/api/openapi.json":
            return httpx.Response(200, json={"paths": {x: {} for x in paths}})
        if p == "/api/v1/flags/test/guarded":
            return httpx.Response(neg, json={"status": neg}, headers={"content-type": "application/problem+json"})
        return httpx.Response(404)
    return httpx.Client(base_url="http://t", transport=httpx.MockTransport(handler))


def test_released_when_everything_matches():
    assert closeout.evaluate(manifest(), "http://t", target())["status"] == "Released"


def test_each_drift_is_reported_and_the_release_stays_pending():
    first = git("rev-list", "--max-parents=0", "HEAD").splitlines()[0]
    cases = [
        (target(commit="unknown"), "drift: serving commit unknown"),
        (target(commit="fffffff"), "drift: serving commit fffffff is not in this repository"),
        (target(commit=first[:7]), "drift: serving commit"),
        (target(digest="other"), "drift: flags registry"),
        (target(paths=("/api/", "/api/v1/release", "/api/v1/secret")), "drift: undeclared route /api/v1/secret"),
        (target(paths=("/api/",)), "drift: missing route /api/v1/release"),
        (target(neg=200), "negative check"),
        (target(mid="T6-OTHER"), "manifest: target serves manifest"),
        (target(release_status=404), "drift: /api/v1/release unavailable"),
    ]
    for client, expect in cases:
        r = closeout.evaluate(manifest(), "http://t", client)
        assert r["status"].startswith("Pending: ") and any(x.startswith(expect) for x in r["reasons"]), (expect, r["reasons"])


def test_lockfile_drift_and_document_only_descendants():
    m = manifest()
    m["lockfiles"]["mobile/yarn.lock"]["sha256"] = "0" * 64
    r = closeout.evaluate(m, "http://t", target())
    assert "drift: lockfile mobile/yarn.lock changed" in r["reasons"]
    # Descendant rules (serving-equivalent commits) are proven in a scratch repo: tests/test_serving_equivalent.py.


def test_hidden_route_declarations_and_tracked_web_lockfile():
    m = manifest()
    m["declared_routes"]["file_sha256"] = "0" * 64
    r = closeout.evaluate(m, "http://t", target())
    assert "drift: declared routes changed (hidden routes)" in r["reasons"]
    m["declared_routes"].pop("file_sha256")
    assert any("no declared-routes file hash" in x for x in closeout.evaluate(m, "http://t", target())["reasons"])
    # T8-C5: frontend/yarn.lock is tracked (fork 79580d8, D-31), so it is recorded and checked like every lockfile
    import subprocess
    from modules.platform_release.common import REPO, sha256_bytes
    m = manifest()
    blob = subprocess.run(["git", "show", f"{HEAD}:frontend/yarn.lock"], cwd=REPO, capture_output=True, check=True).stdout
    assert m["lockfiles"]["frontend/yarn.lock"] == {"sha256": sha256_bytes(blob), "tracked": True}
    r = closeout.evaluate(m, "http://t", target())
    assert r["status"] == "Released" and not any("untracked" in u for u in r["unverified"]), r
    m["lockfiles"]["frontend/yarn.lock"]["sha256"] = "0" * 64
    assert "drift: lockfile frontend/yarn.lock changed" in closeout.evaluate(m, "http://t", target())["reasons"]


def test_req28_schema_hidden_digest_proves_the_route_table():
    """Production hides /api/openapi.json at the edge: the route digest alone proves the table."""
    r = closeout.evaluate(manifest(), "http://t", target(schema=False))
    assert r["status"] == "Released" and r["observed"]["schema_paths"] is None, r["reasons"]


def test_req28_one_hidden_route_differs_and_the_digest_catches_it():
    """Same schema (the hidden route is not in it), one hidden route changed: only the digest can see it."""
    changed = table_digest([x.replace("GET /api/v1/export", "POST /api/v1/export") for x in TABLE])
    for schema in (False, True):
        r = closeout.evaluate(manifest(), "http://t", target(schema=schema, routes_digest=changed))
        assert r["status"].startswith("Pending: ") and "drift: route table digest differs from the manifest" in r["reasons"], (schema, r)
    added = table_digest(TABLE + ["GET /api/v1/debug"])
    assert "drift: route table digest differs from the manifest" in closeout.evaluate(
        manifest(), "http://t", target(schema=False, routes_digest=added))["reasons"]


def test_req28_no_digest_on_either_side_stays_pending_honestly():
    old = manifest()
    del old["declared_routes"]["route_digest"]
    r = closeout.evaluate(old, "http://t", target(schema=False, routes_digest=None))
    assert any(x.startswith("drift: target schema unavailable and the manifest has no route digest") for x in r["reasons"])
    r = closeout.evaluate(manifest(), "http://t", target(schema=False, routes_digest=None))
    assert any(x.startswith("drift: target schema unavailable and the target reports no route digest") for x in r["reasons"])
    assert closeout.evaluate(old, "http://t", target(routes_digest=None))["status"] == "Released"  # schema visible: as before


def test_req28_candidate_digest_matches_the_served_app():
    import server
    from fastapi.testclient import TestClient
    from modules.platform_release import candidate, info
    want = candidate.routes_identity()["route_digest"]
    got = TestClient(server.app).get("/api/v1/release").json()["routes_digest"]  # no lifespan: no startup jobs
    assert got == want == info.route_digest(server.app)
