"""Backfill load proof (Tribe 10 P2): Q-2, Q-3, JRN-5 on a 200,000-document synthetic copy of identity_accounts.

  cd /app/backend && /etc/supervisor/emergent-env-exec /root/.venv/bin/python \
      ../docs/evidence/tribe/phase-010/tools/backfill_load.py --out FILE [--n 200000]

- Synthetic data lives only in the preview test collection `t10_synth_accounts`, which is dropped at the end. Its
  ledger record `identity.9100_synth_backfill` is deleted at the end too.
- **Uninterrupted run:** seed, then backfill. p95 of /api/v1/auth/me and the Devices list is measured over 200 calls
  before, and 200 calls during, the run, on the served backend with a product session.
- **3 interrupted runs, compared with the uninterrupted one:**
  - **pause:** stop near half way, write live changes, then resume.
  - **pause:** the same again.
  - **kill -9:** the worker process is killed near half way, live changes are written, then the run resumes in a
    new process from its checkpoint.
- **Live changes:** 100 old-writer changes and 100 new-shape writes to documents not yet processed, 100 field
  changes to documents not yet processed, and 100 increments to documents already processed. The expected final
  state is the uninterrupted result with the same changes applied.
- **Counted:**
  - missed: documents still below v1;
  - overwrites: documents that differ from the expected state;
  - duplicates: recorded completions beyond the documents that needed one (originally v0 and not lifted by a live
    new-shape write);
  - applied by the dead attempt but unrecorded: at most one window, in the kill run only.
"""
from __future__ import annotations

import argparse
import asyncio
import dataclasses
import json
import os
import random
import signal
import statistics
import subprocess
import sys
import time
from urllib.parse import urlunsplit

sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv  # noqa: E402

load_dotenv("/app/backend/.env")
import httpx  # noqa: E402
from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402

from modules.identity import accounts, sessions  # noqa: E402
from modules.identity import migrations as im  # noqa: E402
from modules.platform_schema import ledger, runner  # noqa: E402

SYN = "t10_synth_accounts"
M = dataclasses.replace(next(m for m in im.MIGRATIONS if m.kind == "backfill"), id="identity.9100_synth_backfill",
                        collection=SYN, window=500)


def seed_docs(n: int) -> list[dict]:
    rnd, out = random.Random(1010), []
    for i in range(n):
        d = {"_id": f"acc_T10SYN{i:07d}", "primary_identity": f"email_otp:syn-{i}@example.com",
             "age_state": "AGE_DECLARED", "policy_epoch": rnd.randrange(4)}
        r = rnd.random()
        if r < 0.05:
            d.update(security_state="LOCKED", security_version=rnd.randrange(1, 9), lock_reason="compromised")
        elif r < 0.25:
            d["identities_version"] = rnd.randrange(1, 4)
        elif r < 0.35:
            d.update(security_state="ACTIVE", security_version=2, identities_version=1, schema_v=1)
        out.append(d)
    return out


async def seed(d, n):
    await d[SYN].drop()
    docs = seed_docs(n)
    for i in range(0, n, 10000):
        await d[SYN].insert_many(docs[i:i + 10000], ordered=False)
    await d[ledger.COLL].delete_one({"_id": M.id})
    await ledger.sync(d, (M,))
    return sum(1 for x in docs if "schema_v" not in x)


def live_ops(cp_index: int, n: int) -> list[tuple[str, dict]]:
    """Field-level changes only (never a replacement). Unprocessed IDs lie after the checkpoint."""
    rnd = random.Random(cp_index)
    ahead = rnd.sample(range(cp_index + 2000, n), 300)
    behind = rnd.sample(range(0, max(cp_index - 2000, 1)), 100)
    ops = []
    for k, i in enumerate(ahead):
        _id = f"acc_T10SYN{i:07d}"
        if k < 100:   # an old binary locks it (v0 writer)
            ops.append((_id, {"$set": {"security_state": "LOCKED", "lock_reason": "compromised"}, "$inc": {"security_version": 1}}))
        elif k < 200:  # a new binary writes the full new shape
            ops.append((_id, {"$set": {"schema_v": 1, "security_state": "ACTIVE", "security_version": 4, "identities_version": 6}}))
        else:          # an unrelated field change
            ops.append((_id, {"$set": {"policy_epoch": 99}}))
    for i in behind:   # an already processed document gains an identity
        ops.append((f"acc_T10SYN{i:07d}", {"$inc": {"identities_version": 1}}))
    return ops


def apply(doc: dict, op: dict) -> dict:
    out = dict(doc)
    out.update(op.get("$set", {}))
    for k, v in op.get("$inc", {}).items():
        out[k] = (out.get(k) or 0) + v
    return out


async def snapshot(d) -> dict:
    return {x["_id"]: x async for x in d[SYN].find({})}


async def timed(c, path, auth, n=200) -> dict:
    ms = []
    for _ in range(n):
        t0 = time.perf_counter()
        r = await c.get(path, headers=auth)
        ms.append((time.perf_counter() - t0) * 1000)
        assert r.status_code == 200, r.status_code
    q = statistics.quantiles(ms, n=100)
    return {"p50": round(q[49], 2), "p95": round(q[94], 2), "p99": round(q[98], 2), "n": n}


async def wait_checkpoint(d, at: str):
    while True:
        rec = await ledger.get(d, M.id)
        if rec["state"] in ("completed", "failed", "paused") or (rec["state"] == "running" and (rec["checkpoint"] or "") >= at):
            return rec  # a planned record is not started yet: keep waiting
        await asyncio.sleep(0.005)


async def interrupted(d, n, v0, expected_base, kill: bool) -> dict:
    await seed(d, n)
    half = f"acc_T10SYN{n // 2:07d}"
    if kill:
        p = subprocess.Popen([sys.executable, __file__, "--worker", "--n", str(n)], cwd="/app/backend")
        await wait_checkpoint(d, half)
        os.kill(p.pid, signal.SIGKILL)
        p.wait()
        rec = await ledger.get(d, M.id)
        assert rec["state"] == "running"  # it died mid-run
    else:
        task = asyncio.create_task(runner.run_one(d, M))
        await wait_checkpoint(d, half)
        await ledger.request_pause(d, M.id)
        first = await task
        rec = await ledger.get(d, M.id)
        assert first["state"] == "paused", first
    cp_index = int(rec["checkpoint"][len("acc_T10SYN"):])
    ops = live_ops(cp_index, n)
    for _id, op in ops:
        await d[SYN].update_one({"_id": _id}, op)
    out = await runner.resume(d, M)
    rec = await ledger.get(d, M.id)
    final = await snapshot(d)
    expected = dict(expected_base)
    for _id, op in ops:
        expected[_id] = apply(expected[_id], op)
    v0_ids = {x["_id"] for x in seed_docs(n) if "schema_v" not in x}
    needed = len(v0_ids - {_id for _id, op in ops if op.get("$set", {}).get("schema_v") == 1})
    return {"mode": "kill -9 + resume" if kill else "pause + resume", "state": out["state"], "attempts": rec["attempt"],
            "checkpoint_at_stop": cp_index, "counts": rec["counts"],
            "missed": await d[SYN].count_documents(runner.pending(M)),
            "overwrites": sum(1 for k in expected if final.get(k) != expected[k]),
            "needed": needed, "duplicates": max(0, rec["counts"]["completed"] - needed),
            # a killed worker's last window can be applied but never recorded: it shows up here, at most one window
            "applied_by_dead_attempt_unrecorded": needed - rec["counts"]["completed"],
            "offered_beyond_n": rec["counts"]["offered"] - n}


async def main(a) -> dict:
    client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=8)
    d = client[os.environ["DB_NAME"]]
    ident = client[accounts.db_name()]
    res: dict = {"n": a.n, "window": M.window, "replication_lag": await runner.replication_lag(d)}
    try:
        email = f"delivered+t10load-{random.randrange(10**6)}@resend.dev"
        acc, _ = await accounts.resolve_or_create(ident, "email_otp", email, email, True)
        iss = await sessions.issue(ident, acc, "ios")
        auth = {"Authorization": f"Bearer {iss.access_token}", "x-tribe-app-version": "1.0.0"}
        base = urlunsplit(("http", "localhost:8001", "", "", ""))
        async with httpx.AsyncClient(base_url=base, timeout=30) as c:
            v0 = await seed(d, a.n)
            res["v0_documents"] = v0
            res["before"] = {"me": await timed(c, "/api/v1/auth/me", auth), "devices": await timed(c, "/api/v1/auth/devices", auth)}
            t0 = time.perf_counter()
            task = asyncio.create_task(runner.run_one(d, M))
            during = {"me": await timed(c, "/api/v1/auth/me", auth), "devices": await timed(c, "/api/v1/auth/devices", auth)}
            res["still_running_after_during_calls"] = not task.done()
            out = await task
            res["during"] = during
            res["uninterrupted"] = {"state": out["state"], "seconds": round(time.perf_counter() - t0, 2),
                                    "counts": (await ledger.get(d, M.id))["counts"]}
            res["added_p95_ms"] = {k: round(during[k]["p95"] - res["before"][k]["p95"], 2) for k in during}
        base_final = await snapshot(d)
        res["runs"] = [await interrupted(d, a.n, v0, base_final, kill=False),
                       await interrupted(d, a.n, v0, base_final, kill=False),
                       await interrupted(d, a.n, v0, base_final, kill=True)]
        await sessions.revoke_family(ident, iss.session_id, "t10_load_done")
    finally:
        await d[SYN].drop()
        await d[ledger.COLL].delete_one({"_id": M.id})
        res["cleanup"] = {"collection_dropped": SYN not in await d.list_collection_names(),
                          "ledger_record_deleted": await ledger.get(d, M.id) is None}
        client.close()
    return res


async def worker(n):  # the process that gets killed in run 3
    client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=4)
    await runner.run_one(client[os.environ["DB_NAME"]], M)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=200000)
    ap.add_argument("--out")
    ap.add_argument("--worker", action="store_true")
    a = ap.parse_args()
    if a.worker:
        asyncio.run(worker(a.n))
        sys.exit(0)
    r = asyncio.run(main(a))
    text = json.dumps(r, indent=1)
    if a.out:
        open(a.out, "w").write(text)
    print(text)
