"""Hygiene scan tests: planted values caught, values never echoed, clean evidence stays clean."""
import subprocess
import sys
from pathlib import Path

from modules.platform_evidence import hygiene

BACKEND = Path(__file__).resolve().parents[2]


def test_self_test_catches_every_plant():
    r = hygiene.self_test()
    assert r["result"] == "passed", r
    assert r["detected"] == r["planted"] >= 12 and r["values_echoed"] == 0 and r["clean_control_hits"] == 0


def test_scan_reports_file_line_kind_only(tmp_path):
    f = tmp_path / "scratch.md"
    fake = "tok Q7xK2pL9mN4vB8cR" + "1tY6wE3zA5sD0fG2hJ4k"
    f.write_text("ok line\n" + fake + "\n")
    r = hygiene.scan([f], envs=())
    assert r["result"] == "failed"
    assert r["hits"] == [{"file": str(f), "line": 2, "kind": "long_token"}]
    assert fake.split(" ")[1] not in repr(r)


def test_redact_removes_values():
    line = "mail harness.plant" + "@" + "example.invalid and AKIA" + "FAKE0000FAKE0000"
    out = hygiene.redact(line, envs=())
    assert "example.invalid" not in out and "FAKE0000" not in out and "<redacted:email>" in out


def test_allowed_digest_and_commit_lines():
    assert hygiene.find("fixture sha256 " + "a" * 64, envs=()) == []
    assert hygiene.find("run_20261203t073306z_6801a0 2026-12-03T07:33:06.123456Z 481.8 ms", envs=()) == []


def test_cli_scan_of_repo_evidence_is_clean():
    p = subprocess.run([sys.executable, "-m", "modules.platform_evidence.hygiene"], cwd=BACKEND,
                       capture_output=True, text=True)
    assert p.returncode == 0, p.stdout
