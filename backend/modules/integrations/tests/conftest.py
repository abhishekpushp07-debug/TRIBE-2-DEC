"""Pytest setup: make `modules.*` and the harness `core`/`checks` importable."""
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[3]
for p in (str(BACKEND), str(BACKEND / "tests" / "harness")):
    if p not in sys.path:
        sys.path.insert(0, p)
# Shared fixtures for the integration proofs: throwaway databases, a generated test secret, test.webhook enabled.
import secrets
import uuid

import pytest
from dotenv import dotenv_values
from pymongo import MongoClient

from modules.integrations import state
from modules.platform_flags import cli as flags_cli
from modules.platform_flags import store
from modules.platform_release import observe
from tests.harness.quiet_db import quiet_db

ENV = dotenv_values(__import__("pathlib").Path(__file__).resolve().parents[3] / ".env")


@pytest.fixture()
def integ(monkeypatch):
    """Yields (sync db, generated secret). The secret exists only inside this test process."""
    name = f"tribe_harness_integ_{uuid.uuid4().hex[:8]}"
    secret = secrets.token_hex(32)
    for k, v in {"FLAGS_DB_NAME": name, "INTEGRATIONS_DB_NAME": name, "MONGO_URL": ENV["MONGO_URL"],
                 "APP_URL": "https://t.preview.example.invalid", "INTEG_TEST_WEBHOOK_SECRET": secret}.items():
        monkeypatch.setenv(k, v)
    for k in ("INTEG_TEST_WEBHOOK_SECRET_NEXT", "INTEG_TEST_WEBHOOK_OVERLAP_UNTIL"):
        monkeypatch.delenv(k, raising=False)
    store._client, state._client = None, None
    state.reset()
    store.reset_cache()
    observe.reset()
    state.DEGRADED.clear()
    m = MongoClient(ENV["MONGO_URL"], tz_aware=True)
    with quiet_db():
        flags_cli.set_rule(m[name], "integrations.test_webhook", "environment", "preview", True, "tests", "enable fake")
        yield m[name], secret
        m.drop_database(name)
    store._client, state._client = None, None
    state.reset()
    store.reset_cache()
    observe.reset()
    state.DEGRADED.clear()
