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
            "declared_routes": {"schema_paths": ["/api/", "/api/v1/release"], "file_sha256": routes_sha(commit)}}


def routes_sha(commit):
    import subprocess
    from modules.platform_release.common import REPO, sha256_bytes
    return sha256_bytes(subprocess.run(["git", "show", f"{commit}:backend/tests/harness/added_routes.py"], cwd=REPO,
                                       capture_output=True, check=True).stdout)


def target(commit=HEAD[:7], mid="T6-T", digest="d", paths=("/api/", "/api/v1/release"), neg=404, release_status=200):
    def handler(req: httpx.Request):
        p = req.url.path
        if p == "/api/v1/release":
            return httpx.Response(release_status, json={"commit": commit, "manifest_id": mid, "build_time": "t"})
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
    # A descendant that changes code is drift; one that changes only documents is not.
    parent = git("rev-parse", "HEAD~1")
    reasons, _ = closeout.commit_reasons(HEAD[:7], parent)
    changed = git("diff", "--name-only", f"{parent}..{HEAD}").splitlines()
    assert (reasons == []) == all(f.startswith(("docs/", "memory/")) for f in changed)


def test_hidden_route_declarations_and_untracked_lockfile_reporting():
    m = manifest()
    m["declared_routes"]["file_sha256"] = "0" * 64
    r = closeout.evaluate(m, "http://t", target())
    assert "drift: declared routes changed (hidden routes)" in r["reasons"]
    m["declared_routes"].pop("file_sha256")
    assert any("no declared-routes file hash" in x for x in closeout.evaluate(m, "http://t", target())["reasons"])
    assert any("frontend/yarn.lock is untracked" in u for u in closeout.evaluate(manifest(), "http://t", target())["unverified"])
