"""Pytest setup: make `modules.*` and the harness `core`/`checks` importable."""
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[3]
for p in (str(BACKEND), str(BACKEND / "tests" / "harness")):
    if p not in sys.path:
        sys.path.insert(0, p)


# REQ-30: close the app modules' cached motor clients around every test (pools never leak between tests).
import pytest as _pytest  # noqa: E402
from tests.worker_db import close_app_clients as _close_app_clients  # noqa: E402


@_pytest.fixture(autouse=True)
def _req30_close_app_clients():
    _close_app_clients()
    yield
    _close_app_clients()
