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
# Shared fixtures for the integration proofs: throwaway databases, a generated test secret, test.webhook enabled.
import secrets

import pytest
from dotenv import dotenv_values

from modules.integrations import state
from modules.platform_flags import cli as flags_cli
from modules.platform_flags import store
from modules.platform_release import observe
from tests.harness.quiet_db import quiet_db
from tests.worker_db import install_small_app_clients, worker_db, worker_name

ENV = dotenv_values(__import__("pathlib").Path(__file__).resolve().parents[3] / ".env")


@pytest.fixture()
def integ(monkeypatch):
    """Yields (sync db, generated secret). The secret exists only inside this test process."""
    name = worker_name()
    secret = secrets.token_hex(32)
    for k, v in {"FLAGS_DB_NAME": name, "INTEGRATIONS_DB_NAME": name, "MONGO_URL": ENV["MONGO_URL"],
                 "APP_URL": "https://t.preview.example.invalid", "INTEG_TEST_WEBHOOK_SECRET": secret}.items():
        monkeypatch.setenv(k, v)
    for k in ("INTEG_TEST_WEBHOOK_SECRET_NEXT", "INTEG_TEST_WEBHOOK_OVERLAP_UNTIL"):
        monkeypatch.delenv(k, raising=False)
    install_small_app_clients(ENV["MONGO_URL"])  # REQ-30
    state.reset()
    store.reset_cache()
    observe.reset()
    state.DEGRADED.clear()
    with quiet_db(), worker_db(ENV["MONGO_URL"], tz_aware=True) as d:
        flags_cli.set_rule(d, "integrations.test_webhook", "environment", "preview", True, "tests", "enable fake")
        yield d, secret
    install_small_app_clients()
    state.reset()
    store.reset_cache()
    observe.reset()
    state.DEGRADED.clear()
