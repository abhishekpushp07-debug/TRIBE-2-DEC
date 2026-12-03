"""Fixture generator tests: determinism, seed sensitivity, shape and content neutrality."""
import re
import subprocess
import sys
from pathlib import Path

from modules.platform_evidence import fixtures as fx

BACKEND = Path(__file__).resolve().parents[2]


def test_same_seed_same_bytes_five_times():
    hashes = {fx.fixture_hash(fx.generate(42)) for _ in range(5)}
    assert len(hashes) == 1
    assert fx.canonical(fx.generate(42)) == fx.canonical(fx.generate(42))


def test_other_seed_other_hash():
    assert fx.fixture_hash(fx.generate(42)) != fx.fixture_hash(fx.generate(7))


def test_shape():
    for seed in (0, 7, 42, 2026):
        f = fx.generate(seed)
        assert fx.validate(f) == []
        assert len(f["campuses"]) == 3 and len(f["tribes"]) == 12 and len(f["actors"]) == 13
        trap = {c["id"]: c for c in f["campuses"]}
        assert trap["CAMPUS_A_TRAP"]["tribe_id"] == trap["CAMPUS_A"]["tribe_id"] != trap["CAMPUS_B"]["tribe_id"]


def test_validate_catches_broken_trap():
    f = fx.generate(42)
    f["campuses"][2]["display_name"] = f["campuses"][0]["display_name"]
    assert any("one word" in e for e in fx.validate(f))


def test_content_neutral():
    text = fx.canonical(fx.generate(42)).decode()
    assert "@" not in text
    assert not re.search(r"\d{7,}", re.sub(r'"fixture_uid":"[0-9a-f]{12}"', "", text))  # no phone/ID-like digits
    for s in re.findall(r'"([^"]*)"', text):
        assert re.fullmatch(r"[A-Za-z0-9_ ().,-]*", s), s


def test_cli_prints_hash():
    p = subprocess.run([sys.executable, "-m", "modules.platform_evidence.fixtures", "--seed", "42"],
                       cwd=BACKEND, capture_output=True, text=True)
    assert p.returncode == 0
    assert f"sha256={fx.fixture_hash(fx.generate(42))}" in p.stdout
