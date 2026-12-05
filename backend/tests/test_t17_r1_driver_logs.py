"""T17-R1: the Mongo driver loggers never run below INFO in the app's configured logging, even when the root
logger is set to DEBUG (pymongo.command echoes raw commands with values at DEBUG)."""
import logging
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
CHILDREN = ("pymongo", "pymongo.command", "pymongo.connection", "pymongo.serverSelection", "pymongo.topology",
            "motor", "motor.motor_asyncio")


def test_driver_loggers_are_not_enabled_for_debug_even_with_a_debug_root():
    import server  # noqa: F401  (the app's logging setup)
    root = logging.getLogger()
    saved = root.level
    try:
        root.setLevel(logging.DEBUG)
        enabled = [n for n in CHILDREN if logging.getLogger(n).isEnabledFor(logging.DEBUG)]
    finally:
        root.setLevel(saved)
    assert enabled == [], enabled
    assert all(logging.getLogger(n).getEffectiveLevel() >= logging.INFO for n in CHILDREN)


def test_a_fresh_process_with_a_debug_root_still_pins_the_drivers():
    code = ("import logging; logging.basicConfig(level=logging.DEBUG); import server; "
            f"print([n for n in {CHILDREN!r} if logging.getLogger(n).isEnabledFor(logging.DEBUG)])")
    r = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, capture_output=True, text=True, timeout=90)
    assert r.returncode == 0, r.stderr[-800:]
    assert r.stdout.strip().splitlines()[-1] == "[]", r.stdout[-400:]
