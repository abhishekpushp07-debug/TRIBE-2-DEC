"""T16 batch A helpers: live preview HTTP (devhelp accounts, no mail) + in-process fixtures (fake store, test db)."""
import sys
import time
from datetime import datetime, timezone

import httpx
import pytest

sys.path.insert(0, "/app/backend")
sys.path.insert(0, "/app/e1_tests")
import devhelp  # noqa: E402
from shared_mongo import client  # noqa: E402
from tests.test_t16_p1_uploads import (  # noqa: E402,F401
    stor, bulk, ident, run, signed_in, reserve, send, problem, jpeg, png, webp, UP, KB, MB, _p95)
from tests.worker_db import close_app_clients  # noqa: E402

LIVE = "http://localhost:8001/api/v1/storage/uploads"


@pytest.fixture(autouse=True)
def _close_clients():
    close_app_clients()
    yield
    close_app_clients()


def live_db():
    from modules.identity import accounts
    return client(tz_aware=True)[accounts.db_name()]


@pytest.fixture()
def live_users():
    """Two synthetic tscheck accounts on the live preview; deleted via devhelp (waits for events)."""
    rows = devhelp.make_accounts("t16a", 2)
    yield [(acc, devhelp.auth(s[0][1])) for acc, s in rows]
    devhelp.delete_accounts([acc for acc, _ in rows])


def live_reserve(h, ctype="image/jpeg", size=2 * KB, purpose="avatar"):
    return httpx.post(LIVE, json={"purpose": purpose, "content_type": ctype, "size": size}, headers=h, timeout=30)


def live_put(h, rid, grant, body, ctype="image/jpeg"):
    return httpx.put(f"{LIVE}/{rid}", content=body, headers={**h, "x-upload-grant": grant, "content-type": ctype},
                     timeout=60)


def code(r):
    try:
        return r.json().get("code")
    except ValueError:
        return None
