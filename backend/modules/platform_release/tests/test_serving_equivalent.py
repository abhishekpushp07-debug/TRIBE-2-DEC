"""Decision 0008 "serving-equivalent commits" (root ruling, Tribe 7 P0). Only documents and a matching stamp keep a
later commit Released; a later commit touching any other path stays Pending. Uses a scratch repository."""
import subprocess

import pytest

from modules.platform_release import closeout, info
from modules.platform_release.common import git


def sh(repo, *args):
    subprocess.run(["git", *args], cwd=repo, check=True, capture_output=True)


def commit(repo, files, msg):
    for name, text in files.items():
        p = repo / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)
    sh(repo, "add", "-A")
    sh(repo, "commit", "-qm", msg)
    return git("rev-parse", "HEAD", repo=repo)


@pytest.fixture()
def repo(tmp_path):
    r = tmp_path / "r"
    r.mkdir()
    for a in (["init", "-q", "-b", "main"], ["config", "user.email", "t@example.invalid"], ["config", "user.name", "t"]):
        sh(r, *a)
    return r


@pytest.mark.parametrize("files,released", [
    ({"docs/evidence/x.md": "e"}, True),
    ({"memory/PRD.md": "m"}, True),
    ({"docs/a.md": "a", "memory/b.md": "b"}, True),
    ({"backend/server.py": "y = 2\n"}, False),
    ({"mobile/app/x.tsx": "x"}, False),
    ({"docs/a.md": "a", "frontend/src/x.js": "x"}, False),
    ({"README.md": "r"}, False),
    ({"documents/x.md": "x"}, False),
])
def test_only_document_paths_are_serving_equivalent(repo, files, released):
    manifest = commit(repo, {"backend/server.py": "y = 1\n"}, "candidate")
    served = commit(repo, files, "later")
    reasons, _ = closeout.commit_reasons(served[:7], manifest, repo)
    assert (reasons == []) is released, reasons


def test_the_stamp_is_equivalent_only_when_it_names_the_manifest_commit(repo):
    manifest = commit(repo, {"backend/server.py": "y = 1\n"}, "candidate")
    good = commit(repo, {"backend/RELEASE_COMMIT": manifest + "\n", "docs/evidence/m.json": "{}"}, "stamp")
    assert closeout.commit_reasons(good[:7], manifest, repo)[0] == []
    bad = commit(repo, {"backend/RELEASE_COMMIT": "0" * 40 + "\n"}, "wrong stamp")
    assert closeout.commit_reasons(bad[:7], manifest, repo)[0] != []


def test_serving_commit_order_env_then_git_then_stamp(monkeypatch, tmp_path):
    stamp = tmp_path / "RELEASE_COMMIT"
    stamp.write_text("b" * 40 + "\n")
    monkeypatch.setattr(info, "STAMP", stamp)
    monkeypatch.setattr(info, "read_stamp", lambda path=stamp: info.HEX40.match(stamp.read_text().strip()) and stamp.read_text().strip())
    monkeypatch.delenv("RELEASE_COMMIT", raising=False)
    monkeypatch.setattr(info, "read_commit", lambda: None)  # an image without .git
    info._cache["at"] = -1e9
    assert info.serving()["commit"] == "bbbbbbb"
    monkeypatch.setattr(info, "read_commit", lambda: "c" * 40)
    info._cache["at"] = -1e9
    assert info.serving()["commit"] == "ccccccc"
    monkeypatch.setenv("RELEASE_COMMIT", "a" * 40)
    info._cache["at"] = -1e9
    assert info.serving()["commit"] == "aaaaaaa"
    info._cache["at"] = -1e9
