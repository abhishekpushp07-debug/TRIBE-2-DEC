"""Tribe 5 P1: registry shape and refusal rules (REQ-3..REQ-6)."""
import subprocess
import sys
from pathlib import Path

import pytest

from modules.platform_flags import registry as r

LANES = ["posts", "pages", "events", "files", "search", "notifications", "chat", "confessions", "photos", "video",
         "live", "games", "drive", "opportunities", "dating", "aitools"]


def test_every_roadmap_lane_present_and_off():
    lanes = {e.key.split(".")[0] for e in r.ENTRIES if not e.default}
    assert set(LANES) <= lanes
    for e in r.ENTRIES:
        if e.key.split(".")[0] in LANES:
            assert e.default is False, e.key


def test_risk_classes():
    assert r.BY_KEY["confessions.anonymous"].risk == "protected"
    assert r.BY_KEY["dating.protected"].risk == "adult"


def test_five_shell_tabs_on():
    shell = [e.key for e in r.ENTRIES if e.audience == "shell"]
    assert shell == ["shell.home", "shell.colleges", "shell.tribes", "shell.connections", "shell.create"]
    assert all(r.BY_KEY[k].default for k in shell)


def test_keys_lowercase_lane_feature_and_described():
    for e in r.ENTRIES:
        assert r.KEY.match(e.key) and e.description and e.owner and e.platforms


@pytest.mark.parametrize("bad, msg", [
    ((r._f("a.b", "x", "t"), r._f("a.b", "y", "t")), "duplicate"),
    ((r._f("a.b", "x", "t", prerequisites=("a.missing",)),), "unknown prerequisites"),
    ((r._f("a.b", "x", "t", prerequisites=("a.c",)), r._f("a.c", "x", "t", prerequisites=("a.b",))), "cycle"),
    ((r._f("A.b", "x", "t"),), "lowercase"),
    ((r._f("a.b", "x", "t", default=True),), "default off"),
])
def test_bad_registries_refused(bad, msg):
    with pytest.raises(r.RegistryError, match=msg):
        r.validate(bad)


def test_duplicate_key_refuses_startup(tmp_path):
    """Importing a registry with a duplicate key fails, so the server cannot start."""
    src = Path(r.__file__).read_text().replace(
        '_f("aitools.link",', '_f("posts.campus_post", "dup", "t"),\n    _f("aitools.link",')
    mod = tmp_path / "dup_registry.py"
    mod.write_text(src)
    p = subprocess.run([sys.executable, str(mod)], capture_output=True, text=True)
    assert p.returncode != 0 and "duplicate registry keys" in p.stderr
