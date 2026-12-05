"""Tribe 16 P4 · CS-178 cost attribution, caps and the anomaly pause (REQ-76, REQ-77, JRN-60).

Fake store only (D-56). Same in-process stack as P1 and P2.
"""
import pytest  # noqa: E402  T17-R2: the load_isolated marker
import asyncio
import dataclasses
import json
import logging
import statistics
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from modules.platform_storage import purposes as purposes_mod
from modules.platform_storage import reconcile, uploads, usage
from tests.test_t16_p1_uploads import (KB, MB, _measure, _p95, bulk, ident, jpeg, problem, reserve, run, send,  # noqa: F401
                                       signed_in, stor)
from tests.test_t16_p2_reads import fetch, grant, rd, uploaded  # noqa: F401
from tests.test_t16_p3_reconcile import arun, expire

BACKEND = Path(__file__).resolve().parents[1]


def cap(monkeypatch, **kw):
    monkeypatch.setitem(purposes_mod.PURPOSES, "avatar", dataclasses.replace(purposes_mod.PURPOSES["avatar"], **kw))


def cli(name, *args):
    r = subprocess.run([sys.executable, "-m", "modules.platform_storage.ops", *args, "--db", name], cwd=BACKEND,
                       capture_output=True, text=True, timeout=60)
    return r.returncode, r.stdout, r.stderr


# ----------------------------------------------------------------------------------------- counters (REQ-76)
def test_counters_per_purpose_and_day_without_user_ids_and_their_overhead(rd, monkeypatch):
    db, sink, fake = rd
    monkeypatch.setattr(uploads, "BACKOFF_BASE", 0.01)
    bodies = [jpeg(3 * KB), jpeg(5 * KB), jpeg(7 * KB)]

    async def go(c):
        auth = await signed_in(c, sink, "cnt@example.com")
        ids = []
        for i, b in enumerate(bodies):
            fake.fail_next = 2 if i == 1 else 0
            ids.append((await uploaded(c, auth, b))[0])
        g = (await grant(c, auth, ids[0])).json()["read_grant"]
        for _ in range(3):
            assert (await fetch(c, auth, ids[0], g)).status_code == 200
        failed = (await reserve(c, auth, size=len(bodies[0]))).json()
        fake.fail_next = 3
        assert (await send(c, auth, failed["upload_id"], failed["upload_grant"], bodies[0])).status_code == 503
        expire(db, failed["upload_id"])
        await reconcile.run_pass(uploads.db())
        d = uploads.db()
        t = []
        for i in range(200):  # the per-read counter cost: three upserted $inc
            t0 = time.perf_counter()
            await usage.served(d, "avatar", "acc_OVERHEAD", 1)
            t.append((time.perf_counter() - t0) * 1000)
        return ids, t

    ids, t = run(go)
    actor = db.storage_assets.find_one({"_id": ids[0]})["owner"]
    u = db.storage_usage.find_one({"purpose": "avatar"})
    assert u["bytes_put"] == sum(map(len, bodies)) and u["objects_put"] == 3
    assert u["bytes_pinned"] == sum(map(len, bodies)) + 3 * 16  # ciphertext: plaintext + the GCM tag
    assert u["put_attempts"] == 1 + 3 + 1 + 3 and u["failures"] == 2 + 3  # the failed send counts too
    assert u["reads"] == 3 + 200 and u["bytes_served"] == 3 * len(bodies[0]) + 200
    assert u["residue_bytes"] == 3 * (len(bodies[0]) + 16) + 2 * (len(bodies[1]) + 16)  # failed send + 2 orphans
    blob = json.dumps(list(db.storage_usage.find()) + list(db.storage_usage_hourly.find()), default=str)
    assert actor not in blob and "acc_" not in blob  # no user id in the aggregate
    mine = db.storage_usage_users.find_one({"_id": {"$regex": f"^{actor}:avatar:"}})
    assert mine["reads"] == 3 and mine["expires_at"] > datetime.now(timezone.utc) + timedelta(days=1)
    _measure("counters", {"usage_doc": {k: v for k, v in u.items() if k not in ("_id",)},
                          "per_read_counter_ms": {"p50": round(statistics.median(t), 2), "p95": round(_p95(t), 2)},
                          "writes": {"per_read": 3, "per_upload": 1, "per_failed_send": 1, "per_residue_case": 1}})


# -------------------------------------------------------------------------------------------- caps (REQ-77)
def test_caps_per_user_and_global_answer_storage_quota_or_storage_paused(rd, monkeypatch):
    db, sink, fake = rd
    body = jpeg(4 * KB)

    async def go(c):
        auth = await signed_in(c, sink, "cap@example.com")
        aid, _ = await uploaded(c, auth, body)
        cap(monkeypatch, user_served_per_day=3 * len(body))
        g, spare = [(await grant(c, auth, aid)).json()["read_grant"] for _ in range(2)]
        three = [(await fetch(c, auth, aid, g)).status_code for _ in range(3)]
        user_over = [await fetch(c, auth, aid, spare), await grant(c, auth, aid)]  # a held grant is capped at use
        cap(monkeypatch, user_served_per_day=10 * MB, global_served_per_day=3 * len(body))
        global_over = await grant(c, auth, aid)
        cap(monkeypatch, global_served_per_day=10 * MB, global_put_per_day=len(body))
        put_over = await reserve(c, auth, size=len(body))
        return three, user_over, global_over, put_over

    three, user_over, global_over, put_over = run(go)
    assert three == [200] * 3
    for r in user_over:
        problem(r, 429, "storage_quota")
        assert 0 < int(r.headers["retry-after"]) <= 86400
    for r in (global_over, put_over):
        problem(r, 503, "storage_paused")
        assert int(r.headers["retry-after"]) > 0
    _measure("caps", {"user_served": [r.status_code for r in user_over], "global_served": global_over.status_code,
                      "global_put": put_over.status_code})


# ------------------------------------------------------------------------------- anomaly pause and resume, JRN-60
def _seed_baseline(db, per_hour, now):
    db.storage_usage_hourly.insert_many([{"_id": f"avatar:{usage.hour(now - timedelta(hours=h))}", "purpose": "avatar",
                                          "bytes_served": per_hour} for h in range(2, usage.BASELINE_HOURS + 2)])


def test_jrn60_a_5x_surge_pauses_reads_once_does_not_escalate_and_an_operator_resumes(rd, monkeypatch, caplog):
    db, sink, fake = rd
    monkeypatch.setattr(usage, "CHECK_EVERY_S", 0.0)
    now = datetime.now(timezone.utc)
    _seed_baseline(db, 100 * MB, now)  # 7 days of 100 MB per hour: the limit is 3 x 100 MB
    db.storage_usage_hourly.insert_one({"_id": f"avatar:{usage.hour(now)}", "purpose": "avatar",
                                        "bytes_served": 500 * MB})  # a sudden 5x served rate this hour

    async def go(c):
        auth = await signed_in(c, sink, "surge5@example.com")
        aid, _ = await uploaded(c, auth, jpeg(4 * KB))
        g = (await grant(c, auth, aid)).json()["read_grant"]
        with caplog.at_level(logging.WARNING, logger="modules.platform_storage.usage"):
            first = await fetch(c, auth, aid, g)  # served, then the watch trips
            after = [await fetch(c, auth, aid, g), await grant(c, auth, aid)]
            for _ in range(48):
                after.append(await grant(c, auth, aid))
        served_while_paused = db.storage_usage.find_one({"purpose": "avatar"})["reads"]
        return aid, first, after, served_while_paused

    aid, first, after, reads_counted = run(go)
    assert first.status_code == 200 and reads_counted == 1
    for r in after:
        problem(r, 503, "storage_paused")  # paused: nothing more served, so nothing escalates
    assert db.storage_audit.count_documents({"kind": "reads_paused"}) == 1
    warnings = [r for r in caplog.records if "storage reads paused" in r.getMessage()]
    assert len(warnings) == 1 and "@" not in warnings[0].getMessage() and "acc_" not in warnings[0].getMessage()
    name = db.name
    rc, out, _ = cli(name, "status")
    st = json.loads(out)
    assert st["alarm"]["reads_paused"] == ["avatar"] and st["reads"]["avatar"]["by"] == "anomaly"
    rc, _, err = cli(name, "resume", "--purpose", "avatar", "--operator", "me@example.com", "--reason", "x")
    assert rc != 0 and "address" in err
    rc, out, _ = cli(name, "resume", "--purpose", "avatar", "--operator", "tests", "--reason", "operator_test")
    assert rc == 0 and json.loads(out)["resumed"] is True

    async def again(c):
        auth = await signed_in(c, sink, "surge5@example.com")
        g = (await grant(c, auth, aid)).json()["read_grant"]
        return await fetch(c, auth, aid, g)
    assert run(again).status_code == 200  # resumed; the same surge does not re-pause within the hour
    assert db.storage_audit.count_documents({"kind": "reads_resumed", "operator": "tests"}) == 1
    _measure("JRN-60", {"baseline_per_hour_mb": 100, "surge_hour_mb": 500, "pause_records": 1, "warnings": 1,
                        "refused_after_pause": len(after), "reads_served_while_paused": reads_counted - 1,
                        "resume": "ok, then served"})


def test_a_quiet_preview_does_not_trip_the_floor(rd, monkeypatch):
    db, sink, fake = rd
    monkeypatch.setattr(usage, "CHECK_EVERY_S", 0.0)
    now = datetime.now(timezone.utc)
    db.storage_usage_hourly.insert_one({"_id": f"avatar:{usage.hour(now)}", "purpose": "avatar",
                                        "bytes_served": 100 * MB})  # baseline 0: the floor (50 MB/h) applies

    async def go(c):
        auth = await signed_in(c, sink, "quiet@example.com")
        aid, _ = await uploaded(c, auth, jpeg(4 * KB))
        g = (await grant(c, auth, aid)).json()["read_grant"]
        return [(await fetch(c, auth, aid, g)).status_code for _ in range(3)]

    assert run(go) == [200] * 3 and db.storage_controls.count_documents({"reads_paused": True}) == 0


# ------------------------------------------------------------------------------- isolation: text and sign-in
@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_a_storage_pause_or_cap_never_slows_text_or_sign_in(rd, monkeypatch):
    db, sink, fake = rd

    async def go(c):
        auth = await signed_in(c, sink, "iso@example.com")
        aid, _ = await uploaded(c, auth, jpeg(4 * KB))

        async def text(n=60):
            ms = []
            for _ in range(n):
                t = time.perf_counter()
                assert (await c.get("/api/v1/auth/me", headers=auth)).status_code == 200
                ms.append((time.perf_counter() - t) * 1000)
            return ms
        before = await text()
        db.storage_controls.insert_one({"_id": "avatar", "reads_paused": True, "by": "anomaly"})
        refused, during = [], []
        for _ in range(60):
            refused.append((await grant(c, auth, aid)).status_code)
            during += await text(1)
        cap(monkeypatch, global_put_per_day=1)
        capped = (await reserve(c, auth, size=10)).status_code
        signin = await signed_in(c, sink, "iso2@example.com", "9.9.9.5")
        return before, during, refused, capped, signin

    before, during, refused, capped, signin = run(go)
    delta = _p95(during) - _p95(before)
    _measure("isolation", {"text_p95_before_ms": round(_p95(before), 2), "text_p95_during_ms": round(_p95(during), 2),
                           "delta_ms": round(delta, 2), "storage_refusals": sorted(set(refused)), "capped": capped})
    assert set(refused) == {503} and capped == 503 and signin["authorization"]
    assert delta <= 20  # Must +20 ms, as Q-8


# ----------------------------------------------------------------------------------------- ops storage cost
def test_ops_cost_explains_the_change_by_purpose_and_stage_without_user_data(rd):
    db, sink, fake = rd
    now = datetime.now(timezone.utc)
    rows = [{"_id": f"avatar:{usage.day(now - timedelta(days=i))}", "purpose": "avatar",
             "day": usage.day(now - timedelta(days=i)), "bytes_put": 10 * MB, "bytes_pinned": 10 * MB,
             "bytes_served": (400 if i < 7 else 100) * MB, "residue_bytes": MB, "put_attempts": 10, "failures": 1}
            for i in range(14)]
    db.storage_usage.insert_many(rows)
    rc, out, _ = cli(db.name, "cost", "--days", "7")
    c = json.loads(out)["avatar"]
    assert rc == 0 and c["explained_by"] == "serve"
    assert c["stages"]["serve"] == {"this_period": 2800 * MB, "previous_period": 700 * MB, "change": 2100 * MB}
    assert c["stages"]["put"]["change"] == 0 and c["stored_at_provider_bytes"] == 14 * 11 * MB
    assert "acc_" not in out and "@" not in out
    _measure("cost", c)
