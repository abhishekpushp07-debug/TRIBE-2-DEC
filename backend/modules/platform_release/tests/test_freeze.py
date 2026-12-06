"""Tribe 6 P1 (REQ-4, REQ-5, JRN-2): freeze then release check, in a scratch git repo (main history untouched)."""
import subprocess

import pytest

from modules.platform_release import freeze


def sh(repo, *args):
    subprocess.run(["git", *args], cwd=repo, check=True, capture_output=True)


@pytest.fixture()
def repo(tmp_path):
    r = tmp_path / "repo"
    r.mkdir()
    sh(r, "init", "-q", "-b", "main")
    sh(r, "config", "user.email", "t@example.invalid")
    sh(r, "config", "user.name", "t")
    (r / "app").mkdir()
    (r / "app" / "a.py").write_text("a = 1\n")
    (r / "shared.py").write_text("s = 1\n")
    sh(r, "add", "-A")
    sh(r, "commit", "-qm", "base")
    return r


def commit(repo, files: dict, msg="change"):
    for name, text in files.items():
        p = repo / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)
    sh(repo, "add", "-A")
    sh(repo, "commit", "-qm", msg)


def test_freeze_file_lists_everything(repo):
    out = repo / "docs" / "pockets"
    p = freeze.start("DUMMY-1", ["app/*"], ["Tribe 5 flags"], ["GET /api/v1/x"], ["pytest app"], out_root=out, repo=repo)
    text = p.read_text()
    for part in ("Owned files", "`app/*`", "Dependencies", "Tribe 5 flags", "Shared contracts touched",
                 "GET /api/v1/x", "Acceptance checks", "pytest app", "Baseline commit"):
        assert part in text
    with pytest.raises(FileExistsError):
        freeze.start("DUMMY-1", ["app/*"], out_root=out, repo=repo)


def test_check_passes_inside_and_fails_naming_the_unlisted_file(repo):
    out = repo / "docs" / "pockets"
    freeze.start("DUMMY-1", ["app/*"], out_root=out, repo=repo)
    commit(repo, {"app/a.py": "a = 2\n", "app/sub/b.py": "b = 1\n", "docs/pockets/DUMMY-1/freeze.md":
                  (out / "DUMMY-1" / "freeze.md").read_text()})
    assert freeze.check("DUMMY-1", out_root=out, repo=repo)["result"] == "pass"
    commit(repo, {"shared.py": "s = 2\n"})
    res = freeze.check("DUMMY-1", out_root=out, repo=repo)
    assert res["result"] == "fail" and res["unlisted"] == ["shared.py"]
    assert freeze.main(["check", "DUMMY-1", "--out-root", str(out), "--repo", str(repo)]) == 1


def test_only_a_recorded_ruling_lets_it_pass(repo):
    out = repo / "docs" / "pockets"
    freeze.start("DUMMY-2", ["app/*"], out_root=out, repo=repo)
    commit(repo, {"shared.py": "s = 3\n"})
    assert freeze.check("DUMMY-2", out_root=out, repo=repo)["unlisted"] == ["shared.py"]
    with pytest.raises(ValueError):
        freeze.rule("DUMMY-2", "shared.py", "", "", out_root=out)
    freeze.rule("DUMMY-2", "shared.py", "root", "shared constant, approved", out_root=out)
    res = freeze.check("DUMMY-2", out_root=out, repo=repo)
    assert res["result"] == "pass" and res["ruled"] == ["shared.py"]
    assert "shared constant, approved" in (out / "DUMMY-2" / "freeze.md").read_text()


def test_bad_ids_and_empty_owns_are_refused(repo):
    with pytest.raises(ValueError):
        freeze.start("../x", ["a"], out_root=repo, repo=repo)
    with pytest.raises(ValueError):
        freeze.start("OK", [], out_root=repo, repo=repo)


def test_a_pocket_cannot_widen_its_own_committed_freeze(repo):
    out = repo / "docs" / "pockets"
    freeze.start("DUMMY-3", ["app/*"], out_root=out, repo=repo)
    commit(repo, {"docs/pockets/DUMMY-3/freeze.md": (out / "DUMMY-3" / "freeze.md").read_text()}, "freeze")
    f = out / "DUMMY-3" / "freeze.md"
    f.write_text(f.read_text().replace('"app/*"', '"app/*",\n  "shared.py"'))
    commit(repo, {"shared.py": "s = 9\n", "docs/pockets/DUMMY-3/freeze.md": f.read_text()}, "sneak")
    res = freeze.check("DUMMY-3", out_root=out, repo=repo)
    assert res["result"] == "fail" and res["unlisted"] == ["shared.py"] and "owns" in res["problems"][0]
    with pytest.raises(ValueError):
        freeze.rule("DUMMY-3", "../../etc/x", "root", "no", out_root=out)


def test_an_uncommitted_freeze_fails_the_check(tmp_path):
    r = tmp_path / "r2"
    r.mkdir()
    for a in (["init", "-q", "-b", "main"], ["config", "user.email", "t@example.invalid"], ["config", "user.name", "t"],
              ["commit", "-q", "--allow-empty", "-m", "base"]):
        sh(r, *a)
    out = r / "docs" / "pockets"
    freeze.start("DUMMY-4", ["app/*"], out_root=out, repo=r)
    res = freeze.check("DUMMY-4", out_root=out, repo=r)
    assert res["result"] == "fail" and res["freeze_committed"] is False
    assert any("not committed" in p for p in res["problems"])
