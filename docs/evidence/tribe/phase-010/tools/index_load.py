"""Index load proof (Tribe 10 P3): JRN-7, JRN-8 and Q-7 on a large synthetic copy of identity_sessions.

  cd /app/backend && /etc/supervisor/emergent-env-exec /root/.venv/bin/python \
      ../docs/evidence/tribe/phase-010/tools/index_load.py --out FILE [--n 1000000]

- Synthetic data lives only in the preview test collection `t10_synth_sessions`, which is dropped at the end. Its
  ledger record `identity.9200_synth_devices_index` is deleted at the end too.
- The collection holds `n` sessions over 10,000 accounts, plus one account with 1,000 sessions (700 live) for Q-7.
- It carries the app-start index (account_id).
- **JRN-8:** start the Devices index migration, then killOp its build halfway. Expected: `failed`, no partial index
  left, the query still answers on the old plan.
- **JRN-7:** rerun the migration while the served Devices list is timed (200 calls before, and calls during the
  build). The ledger records explain before and after (examined per returned on the 1,000-session account).
"""
from __future__ import annotations

import argparse
import asyncio
import dataclasses
import json
import os
import random
import statistics
import sys
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import urlunsplit

sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv  # noqa: E402

load_dotenv("/app/backend/.env")
import httpx  # noqa: E402
from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402

from modules.identity import accounts, sessions  # noqa: E402
from modules.identity import migrations as im  # noqa: E402
from modules.platform_schema import ledger, runner  # noqa: E402

SYN = "t10_synth_sessions"
M = dataclasses.replace(next(m for m in im.MIGRATIONS if m.id == "identity.0012_index_sessions_devices_list"),
                        id="identity.9200_synth_devices_index", collection=SYN)


async def seed(d, n):
    await d[SYN].drop()
    await d[SYN].create_index("account_id")
    rnd, t = random.Random(1020), datetime.now(timezone.utc)
    hot = [{"_id": f"ses_T10HOT{i:05d}", "account_id": "acc_T10HOT", "device": "ios", "created_at": t,
            "last_used_at": t - timedelta(minutes=i), "revoked_at": t if i % 10 < 3 else None} for i in range(1000)]
    await d[SYN].insert_many(hot)
    for start in range(0, n, 20000):
        await d[SYN].insert_many([{"_id": f"ses_T10SYN{i:07d}", "account_id": f"acc_T10S{rnd.randrange(10000):05d}",
                                   "device": rnd.choice(("ios", "android", "web")), "created_at": t,
                                   "last_used_at": t - timedelta(seconds=rnd.randrange(10**6)),
                                   "revoked_at": t if rnd.random() < 0.3 else None}
                                  for i in range(start, min(start + 20000, n))], ordered=False)
    await d[ledger.COLL].delete_one({"_id": M.id})
    await ledger.sync(d, (M,))


async def kill_build(d) -> dict:
    t0 = time.monotonic()
    while time.monotonic() - t0 < 60:
        ops = (await d.client.admin.command({"currentOp": 1, "active": True, "ns": f"{d.name}.{SYN}",
                                             "command.createIndexes": SYN}))["inprog"]
        if ops and time.monotonic() - t0 > 0.3:  # let it get properly underway first
            await d.client.admin.command({"killOp": 1, "op": ops[0]["opid"]})
            return {"killed_after_s": round(time.monotonic() - t0, 2), "op_seen": True}
        await asyncio.sleep(0.02)
    return {"op_seen": False}


async def timed(c, auth, until=None, n=200) -> dict:
    ms = []
    while (until is None and len(ms) < n) or (until is not None and not until.done()):
        t0 = time.perf_counter()
        r = await c.get("/api/v1/auth/devices", headers=auth)
        ms.append((time.perf_counter() - t0) * 1000)
        assert r.status_code == 200, r.status_code
    q = statistics.quantiles(ms, n=100) if len(ms) >= 2 else [ms[0]] * 99
    return {"p50": round(q[49], 2), "p95": round(q[94], 2), "n": len(ms)}


async def main(a) -> dict:
    client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=8)
    d, ident = client[os.environ["DB_NAME"]], client[accounts.db_name()]
    res: dict = {"n": a.n + 1000}
    try:
        t0 = time.perf_counter()
        await seed(d, a.n)
        res["seed_seconds"] = round(time.perf_counter() - t0, 1)
        # JRN-8: cancel halfway
        task = asyncio.create_task(runner.run_one(d, M))
        res["kill"] = await kill_build(d)
        res["jrn8_result"] = await task
        rec = await ledger.get(d, M.id)
        res["jrn8"] = {"state": rec["state"], "error_code": rec["notes"].get("error_code"),
                       "cleanup": rec["notes"].get("cleanup"),
                       "indexes_after": sorted(await d[SYN].index_information()),
                       "plan_after_failure": rec["notes"].get("explain_after_failure", {}).get("plan"),
                       "query_still_answers": len(await d[SYN].find({"account_id": "acc_T10HOT", "revoked_at": None})
                                                  .sort([("last_used_at", -1), ("_id", -1)]).to_list(51))}
        # JRN-7: rerun, timing the served Devices list before and during the build
        email = f"delivered+t10ix-{random.randrange(10**6)}@resend.dev"
        acc, _ = await accounts.resolve_or_create(ident, "email_otp", email, email, True)
        iss = await sessions.issue(ident, acc, "ios")
        auth = {"Authorization": f"Bearer {iss.access_token}", "x-tribe-app-version": "1.0.0"}
        async with httpx.AsyncClient(base_url=urlunsplit(("http", "localhost:8001", "", "", "")), timeout=30) as c:
            before = await timed(c, auth)
            task = asyncio.create_task(runner.run_one(d, M))
            during = await timed(c, auth, until=task)
            out = await task
        await sessions.revoke_family(ident, iss.session_id, "t10_index_load_done")
        rec = await ledger.get(d, M.id)
        n = rec["notes"]
        res["jrn7"] = {"state": out["state"], "attempt": rec["attempt"], "build_seconds": n.get("build_seconds"),
                       "verified": n.get("verified"), "explain_before": n.get("explain_before"),
                       "explain_after": n.get("explain_after"),
                       "devices_p95_before": before, "devices_p95_during_build": during,
                       "added_p95_ms": round(during["p95"] - before["p95"], 2)}
        res["q7"] = {"before": n["explain_before"]["examined_per_returned"], "after": n["explain_after"]["examined_per_returned"]}
        res["replication_lag"] = await runner.replication_lag(d)
    finally:
        await d[SYN].drop()
        await d[ledger.COLL].delete_one({"_id": M.id})
        res["cleanup"] = {"collection_dropped": SYN not in await d.list_collection_names(),
                          "ledger_record_deleted": await ledger.get(d, M.id) is None}
        client.close()
    return res


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=1000000)
    ap.add_argument("--out")
    a = ap.parse_args()
    r = asyncio.run(main(a))
    text = json.dumps(r, indent=1, default=str)
    if a.out:
        open(a.out, "w").write(text)
    print(text)
