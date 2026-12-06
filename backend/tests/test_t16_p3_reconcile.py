"""Tribe 16 P3 · CS-177 reconcile incomplete uploads (REQ-73..REQ-75, JRN-58, JRN-59, Q-5, Q-9).

Fake store and injected delays only (D-56: no real storage writes).
"""
import asyncio
import dataclasses
import json
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from modules.platform_api import budgets
from modules.platform_events import ops as events_ops
from modules.platform_flags import cli as flags_cli
from modules.platform_storage import crypto, reconcile, uploads
from tests.test_t16_p1_uploads import (KB, _measure, bulk, ident, jpeg, reserve, run, send, signed_in,  # noqa: F401
                                       stor)
from tests.test_t16_p2_reads import A, grant, rd  # noqa: F401

BACKEND = Path(__file__).resolve().parents[1]
PAST = timedelta(seconds=1)


def expire(db, aid, by=PAST):
    db.storage_assets.update_one({"_id": aid}, {"$set": {"deadline": datetime.now(timezone.utc) - by}})


def snapshot(db):
    return {c: sorted(json.dumps(x, default=str, sort_keys=True) for x in db[c].find())
            for c in ("storage_assets", "storage_grants", "storage_audit", "storage_reconcile", "events_leases")}


def arun(fn):
    """Run `fn(db)` on a fresh loop with fresh app clients (motor clients bind to their first loop)."""
    from tests.worker_db import install_small_app_clients
    install_small_app_clients()

    async def go():
        return await fn(uploads.db())
    return asyncio.run(go())


def sweep():
    return arun(lambda d: reconcile.tick(d, "t16-p3"))


# ------------------------------------------------------------------------------------- JRN-58, REQ-73, REQ-75
def test_jrn58_past_deadline_is_abandoned_shredded_with_residue_counted_and_idle_writes_nothing(rd, monkeypatch):
    db, sink, fake = rd
    monkeypatch.setattr(uploads, "BACKOFF_BASE", 0.01)
    body = jpeg(3 * KB)

    async def go(c):
        auth = await signed_in(c, sink, "j58@example.com")
        plain = (await reserve(c, auth, size=len(body))).json()["upload_id"]  # never sent
        g = (await reserve(c, auth, size=len(body))).json()
        fake.fail_next = 3  # every try fails: 3 encrypted objects left at the provider, none pinned
        r = await send(c, auth, g["upload_id"], g["upload_grant"], body)
        live = (await reserve(c, auth, size=len(body))).json()["upload_id"]  # its grant window is still open
        return plain, g["upload_id"], r, live

    plain, failed, r, live = run(go)
    assert r.status_code == 503
    for aid in (plain, failed):
        expire(db, aid)
    stats = sweep()
    assert stats.pop("disposition") == {"disposed": 0, "blocked_by_hold": 0, "pending": 0}  # P6 shares the pass
    assert stats == {"abandoned": 2, "orphans": 0, "closed": 2, "pending": 0}, stats
    for aid, objects in ((plain, 0), (failed, 3)):
        a = db.storage_assets.find_one({"_id": aid})
        case = db.storage_reconcile.find_one({"_id": f"abandoned:{aid}"})
        assert a["state"] == "abandoned" and a["reconcile"] == "closed" and "wrapped_key" not in json.dumps(a, default=str)
        assert case["state"] == "closed" and case["checks"] == {"no_key_material": True, "decrypt_fails": True}
        assert case["residue_objects"] == objects and case["residue_bytes"] == objects * (len(body) + 16)
        assert "path" not in json.dumps(case, default=str)  # counts only
    assert db.storage_assets.find_one({"_id": live})["state"] == "reserved"  # window open: untouched
    before = snapshot(db)
    assert sweep() is None and snapshot(db) == before  # idle: reads only, no lease, no write
    st = arun(reconcile.status)
    assert st["cases"] == {"closed": 2} and st["residue"] == {"objects": 3, "bytes": 3 * (len(body) + 16)}
    _measure("JRN-58", {"stats": stats, "residue": st["residue"], "idle_pass_writes": 0})


def test_orphan_attempts_of_a_ready_asset_are_reconciled_and_the_pinned_object_stays_readable(rd, monkeypatch):
    db, sink, fake = rd
    monkeypatch.setattr(uploads, "BACKOFF_BASE", 0.01)
    body = jpeg(2 * KB)

    async def go(c):
        auth = await signed_in(c, sink, "orph@example.com")
        g = (await reserve(c, auth, size=len(body))).json()
        fake.fail_next = 2
        assert (await send(c, auth, g["upload_id"], g["upload_grant"], body)).status_code == 200
        return auth, g["upload_id"]

    auth, aid = run(go)
    fake.objects.update({p: (b"\x00" * (len(body) + 16), "x") for p in fake.puts[:2]})  # residue stand-ins
    assert sweep()["closed"] == 1
    a = db.storage_assets.find_one({"_id": aid})
    case = db.storage_reconcile.find_one({"_id": f"orphans:{aid}"})
    assert case["state"] == "closed" and case["residue_objects"] == 2 and a["orphans"] == "closed"
    p = a["pinned"]
    assert crypto.open_(fake.objects[p["path"]][0], p["nonce"], p["wrapped_key"], p["kid"], aid, 1) == body
    for orphan in fake.puts[:2]:
        with pytest.raises(Exception):
            crypto.open_(fake.objects[orphan][0], p["nonce"], p["wrapped_key"], p["kid"], aid, 1)


# ------------------------------------------------------------------------------------------- JRN-59, Q-9
def test_jrn59_q9_100_races_in_flight_never_shredded_and_late_success_never_revives(rd, monkeypatch):
    db, sink, fake = rd
    monkeypatch.setitem(budgets.CLASSES, "upload", dataclasses.replace(budgets.CLASSES["upload"], cap=200))
    body = jpeg(4 * KB)

    async def batch(c, auth, n, lease_s, put_s, sweep_at):
        monkeypatch.setattr(uploads, "CLAIM_LEASE", timedelta(seconds=lease_s))
        fake.latency = put_s
        gs = [(await reserve(c, auth, size=len(body))).json() for _ in range(n)]
        sends = [asyncio.create_task(send(c, auth, g["upload_id"], g["upload_grant"], body)) for g in gs]
        await asyncio.sleep(sweep_at)  # every upload is mid-put now
        await uploads.db().storage_assets.update_many({"_id": {"$in": [g["upload_id"] for g in gs]}},
                                                      {"$set": {"deadline": datetime.now(timezone.utc) - PAST}})
        stats = await reconcile.run_pass(uploads.db())  # the grant windows are closed: only the claim protects
        return gs, stats, await asyncio.gather(*sends)

    async def go(c):
        auth = await signed_in(c, sink, "q9@example.com")
        live = await batch(c, auth, 50, 120, 0.6, 0.3)  # claim live through the put
        stalled = await batch(c, auth, 50, 0.3, 0.9, 0.6)  # the put outlives its claim: abandoned, then "succeeds"
        return live, stalled

    (lg, lstats, lres), (sg, sstats, sres) = run(go)
    live_states = [db.storage_assets.find_one({"_id": g["upload_id"]})["state"] for g in lg]
    stalled = [db.storage_assets.find_one({"_id": g["upload_id"]}) for g in sg]
    shredded_in_flight = sum(s != "ready" for s in live_states) + lstats["abandoned"]
    revived = sum(a["state"] != "abandoned" or "pinned" in a for a in stalled)
    _measure("Q-9", {"races": 100, "in_flight_shredded": shredded_in_flight, "late_success_revived": revived,
                     "live_batch": {"stats": lstats, "send": sorted({r.status_code for r in lres})},
                     "stalled_batch": {"stats": sstats, "send": sorted({r.status_code for r in sres}),
                                       "late_puts_landed": sum(1 for a in stalled for x in a["attempts"])}})
    assert shredded_in_flight == 0 and [r.status_code for r in lres] == [200] * 50  # Q-9 Must 0
    assert sstats["abandoned"] == 50 and revived == 0 and {r.status_code for r in sres} == {409}
    assert all(db.storage_reconcile.find_one({"_id": f"abandoned:{a['_id']}"})["state"] == "closed" for a in stalled)


# ------------------------------------------------------------------------------------------------- Q-5
def test_q5_the_shredded_set_cannot_be_decrypted_or_served(rd):
    db, sink, fake = rd
    body = jpeg(2 * KB)

    async def go(c):
        auth = await signed_in(c, sink, "q5@example.com")
        ids = [(await reserve(c, auth, size=len(body))).json()["upload_id"] for _ in range(100)]
        for aid in ids:
            expire(db, aid)
        await reconcile.run_pass(uploads.db())
        return ids, [await grant(c, auth, aid) for aid in ids]

    ids, grants = run(go)
    docs = [db.storage_assets.find_one({"_id": i}) for i in ids]
    decryptable = sum(1 for a in docs if not reconcile._decrypt_fails(a))
    served = sum(1 for g in grants if g.status_code != 404)
    assert all(a["state"] == "abandoned" for a in docs) and decryptable == 0 and served == 0  # Q-5 Must 0
    _measure("Q-5", {"shredded": len(ids), "decryptable": decryptable, "served": served})


def test_a_case_left_pending_by_a_crash_is_finished_by_the_next_pass(rd):
    db, sink, fake = rd

    async def go(c):
        auth = await signed_in(c, sink, "crash@example.com")
        aid = (await reserve(c, auth, size=100)).json()["upload_id"]
        expire(db, aid)
        assert await reconcile.abandon(uploads.db(), aid)  # the pass "crashed" right after the abandon
        mid = await reconcile.status(uploads.db())
        return aid, mid, await reconcile.run_pass(uploads.db())

    aid, mid, stats = run(go)
    assert mid["assets"].get("abandoned") == 1 and mid["cases"] == {} and stats["closed"] == 1
    assert db.storage_reconcile.find_one({"_id": f"abandoned:{aid}"})["state"] == "closed"


def test_flag_off_or_paused_sweeper_does_nothing(rd):
    db, sink, fake = rd

    async def go(c):
        auth = await signed_in(c, sink, "off@example.com")
        return (await reserve(c, auth, size=100)).json()["upload_id"]

    aid = run(go)
    expire(db, aid)
    db.events_control.update_one({"_id": "storage_sweeper"}, {"$set": {"paused": True}}, upsert=True)
    assert sweep() is None and db.storage_assets.find_one({"_id": aid})["state"] == "reserved"
    db.events_control.delete_one({"_id": "storage_sweeper"})
    import time
    time.sleep(0.002)
    flags_cli.set_rule(db, "platform.storage_uploads", "environment", "preview", False, "tests", "off")
    from modules.platform_flags import store
    store.reset_cache()
    assert sweep() is None and db.storage_assets.find_one({"_id": aid})["state"] == "reserved"


# -------------------------------------------------------------------------------------- ops, alarm (REQ-75)
def test_ops_status_dry_run_apply_audit_refusal_and_the_overdue_alarm(rd):
    db, sink, fake = rd

    async def go(c):
        auth = await signed_in(c, sink, "ops@example.com")
        return (await reserve(c, auth, size=100)).json()["upload_id"]

    aid = run(go)
    expire(db, aid, timedelta(hours=2))
    name = db.name

    def cli(*args):
        r = subprocess.run([sys.executable, "-m", "modules.platform_storage.ops", *args, "--db", name], cwd=BACKEND,
                           capture_output=True, text=True, timeout=60)
        return r.returncode, r.stdout, r.stderr
    rc, out, _ = cli("status")
    st = json.loads(out)
    assert rc == 0 and st["alarm"]["reconcile_overdue"] is True and st["oldest_unreconciled_past_deadline_s"] > 3600
    alarms = asyncio.run(events_ops._alarms(db))
    assert alarms["storage_reconcile_overdue"] is True  # T14-style alarm in `ops status`
    before = snapshot(db)
    rc, out, _ = cli("reconcile", "--dry-run")
    assert rc == 0 and json.loads(out)["plan"]["abandon"] == 1 and snapshot(db) == before  # writes nothing
    rc, _, err = cli("reconcile", "--apply", "--operator", "me@example.com", "--reason", "x")
    assert rc != 0 and "address" in err
    rc, out, _ = cli("reconcile", "--apply", "--operator", "tests", "--reason", "operator_test")
    res = json.loads(out)
    assert rc == 0 and res["stats"]["abandoned"] == 1 and res["status"]["alarm"]["reconcile_overdue"] is False
    audit = db.storage_audit.find_one({"kind": "ops_reconcile"})
    assert audit["operator"] == "tests" and audit["stats"]["closed"] == 1
    assert "@" not in out and "owner" not in json.dumps(st) and "path" not in json.dumps(st)
