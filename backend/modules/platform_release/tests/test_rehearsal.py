"""Tribe 6 P5 (REQ-15): the release tools never rewrite history or delete migrations."""
import re
from pathlib import Path

PKG = Path(__file__).resolve().parents[1]
GIT_CALL = r'(?:git\(\s*|"git",\s*)'  # git("x", ...) helper or ["git", "x", ...] argv
FORBIDDEN = re.compile(GIT_CALL + r'"(reset|rebase|filter-branch|filter-repo|push|update-ref)"|--amend|--force')


def test_no_history_rewriting_git_commands_in_the_release_package():
    hits = [f"{p.name}:{i}" for p in PKG.glob("*.py") for i, line in enumerate(p.read_text().splitlines(), 1)
            if FORBIDDEN.search(line) and "FORBIDDEN" not in line]
    assert hits == []


def test_rollback_is_a_forward_revert():
    src = (PKG / "rehearsal.py").read_text()
    assert 'git("revert", "--no-edit", dummy)' in src
    assert "merge-base\", \"--is-ancestor\"" in src
