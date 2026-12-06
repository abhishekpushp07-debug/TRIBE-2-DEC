"""REQ-30 test hygiene: one database per test worker, emptied around each test, and every connection pool closed.

Why: the shared preview mongod has a soft limit of 1024 open files. Every collection and every index is a file. A
database created and dropped per test, plus pools that tests dropped without closing, pushed it past that limit
and crashed it on 2026-12-03 (decision 0010, phase-008 evidence).

- `worker_name(prefix)`: `<prefix>w_<xdist worker>`, the same name for every test on that worker.
- `worker_db(...)`: a context manager. It yields that database empty: every collection is cleared before and
  after the test, and nothing is dropped, so the files stay open and are reused.
  - **Its client:** one per worker and option set, with a small pool. It is reused by every test and closed when
    the worker exits.
  - **Why not a client per test:** each one opens and then closes its own sockets. The pod's ephemeral port range
    is 1024 ports, and closed sockets wait 60 s in TIME_WAIT, so a client per test exhausted it ("Errno 99
    Cannot assign requested address").
- `close_app_clients()`: closes and forgets the app modules' cached motor clients. The `conftest.py` files call it
  before and after every test.
"""
from __future__ import annotations

import atexit
import os
from contextlib import contextmanager

from pymongo import MongoClient

APP_CLIENT_MODULES = ("modules.platform_flags.store", "modules.integrations.state", "modules.identity.routes",
                      "modules.platform_probe.routes", "modules.platform_storage.uploads",
                      "modules.profile.store",  # T17 P1
                      "modules.relationships.store")  # T18 P1


def worker_name(prefix: str = "tribe_harness_") -> str:
    return f"{prefix}w_{os.environ.get('PYTEST_XDIST_WORKER', 'main')}"


def empty(db) -> None:
    for c in db.list_collection_names():
        db[c].delete_many({})


_CLIENTS: dict[tuple, MongoClient] = {}


def _client(mongo_url: str, **client_kw) -> MongoClient:
    key = (mongo_url, tuple(sorted(client_kw.items())))
    if key not in _CLIENTS:
        _CLIENTS[key] = MongoClient(mongo_url, maxPoolSize=4, serverMonitoringMode="poll", **client_kw)
    return _CLIENTS[key]


@atexit.register
def _close_worker_clients() -> None:
    for c in _CLIENTS.values():
        c.close()
    _CLIENTS.clear()


@contextmanager
def worker_db(mongo_url: str, prefix: str = "tribe_harness_", **client_kw):
    db = _client(mongo_url, **client_kw)[worker_name(prefix)]
    empty(db)
    try:
        yield db
    finally:
        empty(db)


def close_app_clients() -> None:
    import sys
    for name in APP_CLIENT_MODULES:
        mod = sys.modules.get(name)
        c = getattr(mod, "_client", None) if mod else None
        if c is not None:
            try:
                c.close()
            except Exception:  # noqa: BLE001 - a client bound to a finished loop still releases its sockets
                pass
            mod._client = None


def install_small_app_clients(mongo_url: str | None = None) -> None:
    """Give the app modules small, lazily connecting motor clients for this test, instead of their defaults.

    - **The defaults:** a pool of 100 and two monitor sockets each.
    - **These clients:** one shared client for all the modules, with a pool of 4 and one polling monitor.
    - **Lifetime:** they bind to the test's event loop on first use, and `close_app_clients()` closes them
      afterwards.
    - **Effect:** a fraction of the sockets per test, so the ephemeral port range never runs out.
    """
    import importlib
    from motor.motor_asyncio import AsyncIOMotorClient
    if mongo_url is None:
        from pathlib import Path
        from dotenv import dotenv_values
        mongo_url = os.environ.get("MONGO_URL") or dotenv_values(Path(__file__).resolve().parents[1] / ".env")["MONGO_URL"]
    close_app_clients()
    shared = AsyncIOMotorClient(mongo_url, maxPoolSize=4, serverMonitoringMode="poll", serverSelectionTimeoutMS=2000,
                                tz_aware=True)  # one client for all app modules in this test: one monitor, one pool
    for name in APP_CLIENT_MODULES:
        importlib.import_module(name)._client = shared
