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


# ---- T18-R2 (D-67): the perf profile at the cut
from contextlib import nullcontext as _no_pause  # noqa: E402 - the gate's own pause is tested below (T18-R3)
def test_perf_gate_needs_three_green_passes_on_a_calm_machine():
    from modules.platform_release import perf
    calls = []

    def green():
        calls.append(1)
        return 0, "4 passed, 925 deselected in 120.0s"
    out = perf.gate(runner=green, calm_check=lambda: (True, 0.1), paused=_no_pause)
    assert out["passed"] == out["required"] == 3 and len(calls) == 3 and out["workers_paused"] is True
    with pytest.raises(perf.Refused, match="pass 2 of 3"):
        seq = iter([(0, "4 passed"), (1, "1 failed, 3 passed")])
        perf.gate(runner=lambda: next(seq), calm_check=lambda: (True, 0.1), paused=_no_pause)
    with pytest.raises(perf.Refused, match="not calm before pass 1"):
        perf.gate(runner=green, calm_check=lambda: (False, 0.9), paused=_no_pause)
    with pytest.raises(perf.Refused, match="not green"):
        perf.gate(runner=lambda: (4, "another backend pytest session is already running"), calm_check=lambda: (True, 0.1),
                  paused=_no_pause)


def test_the_cut_runs_the_perf_gate_and_refuses_without_it(monkeypatch, tmp_path, capsys):
    from modules.platform_release import perf
    monkeypatch.setattr(candidate, "git", lambda *a, **k: "" if a[0] == "status" else git(*a, **k))

    def refuse(**_):
        raise perf.Refused("perf: the machine is not calm before pass 1 (load per CPU 0.9 > 0.25)")
    monkeypatch.setattr(perf, "gate", refuse)
    assert candidate.main(["--id", "T18-R2-TEST", "--out-root", str(tmp_path)]) == 2
    assert "not calm" in capsys.readouterr().err and not (tmp_path / "T18-R2-TEST").exists()
    monkeypatch.setattr(perf, "gate", lambda **_: {"profile": "perf", "required": 3, "passed": 3, "results": []})
    assert candidate.main(["--id", "T18-R2-TEST", "--out-root", str(tmp_path)]) == 0
    assert json.loads((tmp_path / "T18-R2-TEST" / "manifest.json").read_text())["perf"]["passed"] == 3


def test_perf_tests_are_left_out_of_the_default_suite():
    import re
    from pathlib import Path
    conftest = (Path(__file__).resolve().parents[3] / "conftest.py").read_text()
    assert 'get_closest_marker("perf")' in conftest and "pytest_deselected" in conftest
    marked = [p for p in (Path(__file__).resolve().parents[3]).glob("*/test_*.py")
              if re.search(r"^@pytest\.mark\.perf\b", p.read_text(), re.M)]
    assert len(marked) == 4


def test_t18_r3_the_gate_pauses_preview_workers_and_resumes_them_after_a_failed_or_raising_pass(tmp_path):
    from modules.platform_release import perf
    events = []

    def paused():
        return perf.preview_workers_paused(pause=lambda: events.append("pause"), resume=lambda: events.append("resume"),
                                           lock_path=str(tmp_path / "pause.lock"))
    with pytest.raises(perf.Refused, match="pass 2 of 3"):
        seq = iter([(0, "4 passed"), (1, "1 failed, 3 passed")])
        perf.gate(runner=lambda: (events.append("pass"), next(seq))[1], calm_check=lambda: (True, 0.1), paused=paused)
    assert events == ["pause", "pass", "pass", "resume"]  # resumed after the failed pass
    events.clear()

    def boom():
        events.append("pass")
        raise KeyboardInterrupt
    with pytest.raises(KeyboardInterrupt):
        perf.gate(runner=boom, calm_check=lambda: (True, 0.1), paused=paused)
    assert events == ["pause", "pass", "resume"]  # and after a pass that raises
    events.clear()
    with pytest.raises(perf.Refused, match="not calm"):
        perf.gate(runner=boom, calm_check=lambda: (False, 0.9), paused=paused)
    assert events == ["pause", "resume"]
    events.clear()
    out = perf.gate(runner=lambda: (events.append("pass"), (0, "4 passed"))[1], calm_check=lambda: (True, 0.1),
                    paused=paused)
    assert events == ["pause", "pass", "pass", "pass", "resume"] and out["workers_paused"] is True
    assert out["pause_operator"] == "E1-perf-gate"


def test_t18_r3_the_real_pause_uses_the_t13_lock_and_an_audited_operator(monkeypatch):
    from modules.platform_release import perf
    calls = []
    monkeypatch.setattr(perf, "_ops", lambda *a: calls.append(a))
    perf.pause_workers()
    perf.resume_workers()
    assert [c[:3] for c in calls] == [("pause", "--kind", "all"), ("resume", "--kind", "all")]
    assert all(c[c.index("--operator") + 1] == "E1-perf-gate" and c[c.index("--reason") + 1] for c in calls)
    assert perf.PAUSE_LOCK == "/tmp/t13_preview_pause.lock"


def test_d81_pause_set_is_every_registered_worker_kind_and_per_test_results_are_recorded(tmp_path):
    """D-81: the gate pauses every kind in `platform_events.leases.KINDS` (so `safety_triage`, `safety_actions` and any
    future kind are covered) and refuses if one is still running; every pass records per-test results."""
    from modules.platform_events import leases, ops
    from modules.platform_release import perf

    assert set(perf.pause_kinds()) == set(leases.KINDS) >= {"safety_triage", "safety_actions"}
    assert set(ops.KINDS) == set(leases.KINDS)  # `ops pause --kind all` is the same set
    perf.verify_paused(status=lambda: {k: True for k in leases.KINDS})
    with pytest.raises(perf.Refused, match="safety_actions"):
        perf.verify_paused(status=lambda: {k: k != "safety_actions" for k in leases.KINDS})
    raw = (b'<testsuites><testsuite><testcase classname="tests.test_a" name="test_x" time="1.234"/>'
           b'<testcase classname="tests.test_b" name="test_y" time="61.9"><failure message="assert 5.4 &lt; 5"/></testcase>'
           b'</testsuite></testsuites>')
    assert perf.tests_from_junit(raw) == [{"test": "tests/test_a.py::test_x", "outcome": "passed", "seconds": 1.23},
                                          {"test": "tests/test_b.py::test_y", "outcome": "failure", "seconds": 61.9}]
    tests = perf.tests_from_junit(raw)
    seq = iter([(0, "4 passed", tests[:1], "sha256:" + "a" * 64), (1, "1 failed, 3 passed", tests, "sha256:" + "b" * 64)])
    rec = tmp_path / "rec.json"
    with pytest.raises(perf.Refused, match=r"tests/test_b.py::test_y failure 61.9s"):
        perf.gate(runner=lambda: next(seq), calm_check=lambda: (True, 0.1), paused=_no_pause, record=rec)
    import json
    data = json.loads(rec.read_text())
    assert data["refused_at_pass"] == 2 and data["results"][1]["tests"][1]["outcome"] == "failure"
    assert data["results"][0]["junit"].startswith("sha256:") and "@" not in rec.read_text()
    ok = tmp_path / "ok.json"
    out = perf.gate(runner=lambda: (0, "4 passed", tests[:1], "sha256:" + "c" * 64), calm_check=lambda: (True, 0.1),
                    paused=_no_pause, record=ok)
    assert out["passed"] == 3 and json.loads(ok.read_text())["results"][2]["tests"] == tests[:1]
