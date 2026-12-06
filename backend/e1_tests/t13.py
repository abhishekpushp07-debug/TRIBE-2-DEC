"""Shared helpers for the Tribe 13 checks (events outbox / relay / consumer). IDs and counts only are printed."""
import os
import subprocess
import sys
import time

from dotenv import load_dotenv

sys.path.insert(0, "/app/backend")
load_dotenv("/app/backend/.env")
# the server reads its environment (preview) from APP_URL, which supervisor sets for the backend process only
os.environ.setdefault("APP_URL", "https://tribe-campus-1--8mnnzfpi.preview.emergentagent.com")

from pymongo import MongoClient  # noqa: E402
from shared_mongo import client as shared_client  # noqa: E402  T15-R2: no client per call

PY = sys.executable
CWD = "/app/backend"


def db():
    c = shared_client(True)
    return c[os.environ.get("IDENTITY_DB_NAME") or os.environ["DB_NAME"]]


def ops(*args):
    r = subprocess.run([PY, "-m", "modules.platform_events.ops", *args], cwd=CWD, capture_output=True, text=True,
                       timeout=60)
    assert r.returncode == 0, r.stderr[-400:]
    return r.stdout


# D-49: the preview pause state is shared, and xdist runs test modules side by side. A pause holds an inter-process
# lock until its resume, so one test's resume never lifts another test's pause. Callers resume in `finally`.
_LOCK_PATH, _held = "/tmp/t13_preview_pause.lock", {}


def pause(kind="all"):
    import fcntl  # noqa: PLC0415
    f = open(_LOCK_PATH, "w")  # noqa: SIM115 - held until resume()
    fcntl.flock(f, fcntl.LOCK_EX)
    _held[kind] = f
    return ops("pause", "--kind", kind, "--operator", "tscheck-sdet", "--reason", "tscheck t13 test")


def resume(kind="all"):
    try:
        return ops("resume", "--kind", kind, "--operator", "tscheck-sdet", "--reason", "tscheck t13 done")
    finally:
        f = _held.pop(kind, None)
        if f is not None:
            f.close()  # releases the lock


def wait_for(fn, timeout=40, step=0.5):
    end = time.time() + timeout
    while time.time() < end:
        v = fn()
        if v:
            return v
        time.sleep(step)
    return fn()


# ---- batch B helpers (throwaway harness databases, fake provider) ----
def harness_name():
    import uuid
    return f"tribe_harness_tscheck_{uuid.uuid4().hex[:8]}"


def run_harness(dbn, fn):
    """Run `fn(d)` on throwaway harness DB `dbn` in a fresh loop with fresh flag/integration caches."""
    import asyncio
    from motor.motor_asyncio import AsyncIOMotorClient
    from modules.integrations import state as integ_state
    from modules.platform_flags import store

    async def go():
        store.reset_cache()
        store._client = None
        integ_state.reset()
        c = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True)
        try:
            return await fn(c[dbn])
        finally:
            c.close()
    return asyncio.run(go())


def drop(dbn):
    assert dbn.startswith("tribe_harness_tscheck_")
    shared_client().drop_database(dbn)  # our own throwaway test database only


def ns_writes(dbn):
    """insert+update+remove counts per namespace of harness DB `dbn` (mongod `top`)."""
    t = shared_client().admin.command("top")["totals"]
    return {k: v["insert"]["count"] + v["update"]["count"] + v["remove"]["count"]
            for k, v in t.items() if k.startswith(dbn + ".")}
