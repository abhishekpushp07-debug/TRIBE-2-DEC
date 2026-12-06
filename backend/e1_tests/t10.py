"""Tribe 10 T10-A helpers: synthetic backfill target in a scratch DB (tscheck_t10). Never touches app data."""
import asyncio
import os
import subprocess
import sys

from dotenv import load_dotenv

sys.path.insert(0, "/app/backend")
load_dotenv("/app/backend/.env")

from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402
from pymongo import MongoClient  # noqa: E402

from modules.identity.migrations import ACCOUNT_V1_PIPELINE  # noqa: E402
from modules.platform_schema.spec import Migration  # noqa: E402
from shared_mongo import client as shared_client  # noqa: E402  T15-R2: no client per call

SCRATCH = "tscheck_t10"
PY = "/root/.venv/bin/python"
WORKER = "/app/backend/e1_tests/t10_worker.py"


def mig(slug: str, coll: str, window: int = 200, budget_ms: float = 100.0) -> Migration:
    return Migration(id=f"tscheck.0001_{slug}", kind="backfill", collection=coll, v_from=0, v_to=1,
                     description="tscheck synthetic backfill", compute=ACCOUNT_V1_PIPELINE, window=window,
                     budget_ms=budget_ms)


def sync_db():
    return shared_client(True)[SCRATCH]


def seed(coll: str, n: int) -> int:
    """n account-shaped docs; every 10th is already v1, every 7th is locked. Returns the v0 count."""
    d = sync_db()
    d[coll].drop()
    docs, v0 = [], 0
    for i in range(n):
        doc = {"_id": f"acc_{i:07d}", "email": f"tscheck-{i}@x.invalid", "policy_epoch": 1}
        if i % 7 == 0:
            doc.update(security_state="LOCKED", security_version=2, lock_reason="tscheck")
        if i % 10 == 0:
            doc.update(schema_v=1, security_state=doc.get("security_state", "ACTIVE"),
                       security_version=doc.get("security_version", 0), identities_version=0)
        else:
            v0 += 1
        docs.append(doc)
    for k in range(0, n, 5000):
        d[coll].insert_many(docs[k:k + 5000])
    return v0


def worker(cmd: str, slug: str, coll: str, window: int = 200, budget: float | None = None) -> subprocess.Popen:
    args = [PY, WORKER, cmd, slug, coll, str(window)] + ([str(budget)] if budget is not None else [])
    return subprocess.Popen(args, cwd="/app/backend", stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)


def arun(coro_fn):
    async def go():
        c = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=2)
        try:
            return await coro_fn(c[SCRATCH])
        finally:
            c.close()
    return asyncio.run(go())


def drop_scratch():
    shared_client().drop_database(SCRATCH)
