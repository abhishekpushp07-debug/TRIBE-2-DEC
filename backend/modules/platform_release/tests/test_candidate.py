"""Tribe 6 P2 (REQ-6, REQ-7, JRN-3, JRN-4): candidate manifest and the serving-revision endpoint."""
import json
import subprocess

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from modules.platform_release import candidate, info
from modules.platform_release.common import REPO, git
from modules.platform_release.routes import router


def test_release_endpoint_returns_exactly_its_four_fields(monkeypatch):
    info._cache["at"] = -1e9
    app = FastAPI()
    app.include_router(router)
    r = TestClient(app).get("/api/v1/release")
    assert r.status_code == 200 and "no-store" in r.headers["cache-control"]
    body = r.json()
    assert set(body) == {"commit", "manifest_id", "build_time", "routes_digest"}
    assert body["routes_digest"] == info.route_digest(app) and len(body["routes_digest"]) == 7 + 64
    assert body["commit"] == git("rev-parse", "--short=7", "HEAD")
    assert body["build_time"].endswith("Z")
    text = json.dumps(body)
    for leak in ("/app", "http", "mongodb", ".env", "localhost"):
        assert leak not in text


def test_release_commit_env_override_and_unknown(monkeypatch, tmp_path):
    info._cache["at"] = -1e9
    monkeypatch.setenv("RELEASE_COMMIT", "a" * 40)
    assert info.serving()["commit"] == "aaaaaaa"
    info._cache["at"] = -1e9
    monkeypatch.setenv("RELEASE_COMMIT", "not-a-sha")
    monkeypatch.setattr(info, "read_commit", lambda: None)
    monkeypatch.setattr(info, "read_stamp", lambda: None)  # no .git and no stamp
    assert info.serving()["commit"] == "unknown"
    info._cache["at"] = -1e9


def test_read_commit_from_loose_and_packed_refs(tmp_path):
    r = tmp_path / "r"
    r.mkdir()
    for args in (["init", "-q", "-b", "main"], ["config", "user.email", "t@example.invalid"], ["config", "user.name", "t"],
                 ["commit", "-q", "--allow-empty", "-m", "x"]):
        subprocess.run(["git", *args], cwd=r, check=True, capture_output=True)
    sha = git("rev-parse", "HEAD", repo=r)
    assert info.read_commit(r) == sha
    subprocess.run(["git", "pack-refs", "--all"], cwd=r, check=True)
    assert not (r / ".git" / "refs" / "heads" / "main").exists()
    assert info.read_commit(r) == sha
    assert info.read_commit(tmp_path) is None


def test_manifest_has_every_required_field(tmp_path, monkeypatch):
    monkeypatch.setattr(candidate, "git", lambda *a, **k: "" if a[0] == "status" else git(*a, **k))  # clean tree
    m = candidate.build("T6-TEST", evidence=["docs/evidence/tribe/phase-006/"])
    assert m["source_commit"] == git("rev-parse", "HEAD")
    assert set(m["lockfiles"]) == {"backend/requirements.txt", "mobile/yarn.lock", "frontend/yarn.lock"}
    assert all(len(v["sha256"]) == 64 for v in m["lockfiles"].values())
    assert m["flags"]["registry_version"] >= 2 and len(m["flags"]["registry_sha256"]) == 64
    assert len(m["declared_routes"]["file_sha256"]) == 64
    assert len(m["declared_routes"]["sha256"]) == 64 and "/api/v1/release" in m["declared_routes"]["schema_paths"]
    assert m["schema_revision"] and m["created_utc"].endswith("Z")
    p = candidate.write(m, tmp_path)
    assert json.loads(p.read_text())["id"] == "T6-TEST"
    with pytest.raises(FileExistsError):
        candidate.write(m, tmp_path)
    assert info.newest_manifest_id(tmp_path) == "T6-TEST"


def test_dirty_tree_is_refused(tmp_path, monkeypatch):
    monkeypatch.setattr(candidate, "git", lambda *a, **k: "M memory/PRD.md\n M backend/server.py" if a[0] == "status" else git(*a, **k))
    with pytest.raises(RuntimeError, match="differ from HEAD"):
        candidate.build("T6-DIRTY")
    assert REPO.exists()


def test_untracked_code_is_named_as_untracked(monkeypatch):
    def fake(*a, **k):
        if a[0] == "status":
            return "?? backend/new_module.py" if "--untracked-files=all" in a else ""
        return git(*a, **k)
    monkeypatch.setattr(candidate, "git", fake)
    with pytest.raises(RuntimeError, match=r"untracked code files: \['backend/new_module.py'\]") as e:
        candidate.build("T6-UNTRACKED")
    assert "tracked files differ" not in str(e.value)
