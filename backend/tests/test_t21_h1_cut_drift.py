"""Tribe 21 H1 (REQ-186, JRN-128, D-97): the cut's tracked-tree drift check ignores ONLY `.emergent/` (plus the
documents and the stamp it always ignored). A dry cut through `candidate.main` against a real temporary git repo:
the perf stub rewrites a file *during the passes*, as the platform did at T20-C1."""
import json
import subprocess

import pytest

from modules.platform_release import candidate, perf
from modules.platform_release.common import git


def _repo(tmp_path):
    r = tmp_path / "repo"
    for rel, body in {".emergent/stripped_env_names": "A\n", "backend/server.py": "x = 1\n",
                      "backend/tests/test_x.py": "def test_x(): pass\n", "docs/n.md": "n\n"}.items():
        (r / rel).parent.mkdir(parents=True, exist_ok=True)
        (r / rel).write_text(body)
    run = lambda *a: subprocess.run(["git", "-C", str(r), *a], check=True, capture_output=True)
    run("init", "-q"); run("add", "-A")
    run("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "base")
    return r


def _dry_cut(monkeypatch, tmp_path, capsys, rewrite):
    r = _repo(tmp_path)
    monkeypatch.setattr(candidate, "git", lambda *a, **k: git(*a, repo=r) if a[0] == "status" else git(*a, **k))

    def passes(**_):  # the 3 "passes": the drift happens while they run
        (r / rewrite).write_text("rewritten\n")
        return {"profile": "perf", "required": 3, "passed": 3, "results": []}
    monkeypatch.setattr(perf, "gate", passes)
    out = tmp_path / "out"
    rc = candidate.main(["--id", "T21-H1-DRY", "--out-root", str(out)])
    return rc, out / "T21-H1-DRY" / "manifest.json", capsys.readouterr().err


def test_jrn128_emergent_drift_during_the_passes_still_cuts(monkeypatch, tmp_path, capsys):
    rc, m, err = _dry_cut(monkeypatch, tmp_path, capsys, ".emergent/stripped_env_names")
    assert rc == 0 and m.exists(), err
    man = json.loads(m.read_text())
    assert man["perf"]["passed"] == 3 and man["uncommitted_documents"] == [".emergent/stripped_env_names"]


@pytest.mark.parametrize("served", ["backend/server.py", "backend/tests/test_x.py"])
def test_jrn128_any_other_drift_during_the_passes_refuses(monkeypatch, tmp_path, capsys, served):
    rc, m, err = _dry_cut(monkeypatch, tmp_path, capsys, served)
    assert rc == 2 and not m.exists()
    assert f"tracked files differ from HEAD: ['{served}']" in err


def test_drift_before_the_passes_refuses_without_running_them(monkeypatch, tmp_path, capsys):
    r = _repo(tmp_path)
    (r / "backend/server.py").write_text("x = 2\n")
    monkeypatch.setattr(candidate, "git", lambda *a, **k: git(*a, repo=r) if a[0] == "status" else git(*a, **k))
    ran = []
    monkeypatch.setattr(perf, "gate", lambda **_: ran.append(1) or {"passed": 3})
    assert candidate.main(["--id", "T21-H1-PRE", "--out-root", str(tmp_path / "o")]) == 2
    assert ran == [] and "backend/server.py" in capsys.readouterr().err


def test_only_emergent_is_platform_owned():
    assert candidate.PLATFORM_OWNED == (".emergent/",)
    assert candidate.NON_CODE == ("docs/", "memory/")
