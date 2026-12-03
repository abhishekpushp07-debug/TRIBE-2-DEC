"""Hygiene scan tests: planted values caught, values never echoed, clean evidence stays clean."""
import subprocess
import sys
from pathlib import Path

from modules.platform_evidence import hygiene

BACKEND = Path(__file__).resolve().parents[2]


def test_self_test_catches_every_plant():
    r = hygiene.self_test()
    assert r["result"] == "passed", r
    assert r["detected"] == r["planted"] >= 15 and r["values_echoed"] == 0 and r["clean_control_hits"] == 0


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


def test_manifest_rows_pass_but_bare_digests_are_caught():
    """U-01b: only a full MANIFEST row may carry an unlabelled 64-hex digest."""
    import secrets

    digest = secrets.token_hex(32)
    row = f"| `skills/tribe-design/SKILL.md` | 138 | 11796 | `{digest}` |"
    assert hygiene.find(row, envs=()) == []
    for line in (f"token {digest}",                                     # random 64-hex on a normal line
                 f"| `a.md` | 1 | 2 | `{digest}` | extra |",            # extra column
                 f"| `a.md` | one | 2 | `{digest}` |",                  # non-numeric lines field
                 f"| a.md | 1 | 2 | `{digest}` |",                      # path not in backticks
                 f"| `a.md` | 1 | 2 | {digest} |",                       # digest not in backticks
                 f"prefix | `a.md` | 1 | 2 | `{digest}` |",             # text before the row
                 f"| `a.md` | 1 | 2 | `{digest[:63]}Q` |"):             # not pure hex
        assert [k for k, _ in hygiene.find(line, envs=())] == ["long_token"], line


def test_real_manifest_scans_clean_when_present():
    manifest = hygiene.REPO / "memory" / "product" / "MANIFEST.md"
    if manifest.exists():
        assert hygiene.scan([manifest])["hits"] == []
