"""JRN-58/59: abandon past deadline (no live claim), close after checks, residue counts; live window/claim protected;
late put 409 upload_closed; ops status / reconcile --dry-run privacy; idle pass writes nothing."""
import asyncio
import json
import subprocess
import sys
from datetime import timedelta
from t16b import _close_clients, ident, rd, stor, bulk, run, signed_in, reserve, send, jpeg, KB  # noqa: F401
from modules.platform_storage import reconcile, uploads
from tests.test_t16_p3_reconcile import expire, snapshot, sweep


def test_reconcile(rd, monkeypatch):
    db, sink, fake = rd
    monkeypatch.setattr(uploads, "BACKOFF_BASE", 0.01)
    body = jpeg(3 * KB)

    async def go(c):
        auth = await signed_in(c, sink, "tscheck-t16b-j58@example.com")
        plain = (await reserve(c, auth, size=len(body))).json()["upload_id"]
        g = (await reserve(c, auth, size=len(body))).json()
        fake.fail_next = 3
        r = await send(c, auth, g["upload_id"], g["upload_grant"], body)
        live = (await reserve(c, auth, size=len(body))).json()["upload_id"]
        return plain, g["upload_id"], r.status_code, live

    plain, failed, rs, live = run(go)
    assert rs == 503
    expire(db, plain); expire(db, failed)
    name = db.name

    def cli(*a):
        p = subprocess.run([sys.executable, "-m", "modules.platform_storage.ops", *a, "--db", name], cwd="/app/backend",
                           capture_output=True, text=True, timeout=60)
        return p.returncode, p.stdout
    before = snapshot(db)
    rc1, st = cli("status")
    rc2, dry = cli("reconcile", "--dry-run")
    assert rc1 == 0 and rc2 == 0 and snapshot(db) == before
    assert json.loads(dry)["plan"]["abandon"] == 2
    for out in (st, dry):
        assert "owner" not in out and "path" not in out and "acc_" not in out and "tribe/" not in out
    stats = sweep()
    assert stats["abandoned"] == 2 and stats["closed"] == 2
    for aid, n in ((plain, 0), (failed, 3)):
        case = db.storage_reconcile.find_one({"_id": f"abandoned:{aid}"})
        assert db.storage_assets.find_one({"_id": aid})["state"] == "abandoned"
        assert case["state"] == "closed" and case["checks"] == {"no_key_material": True, "decrypt_fails": True}
        assert case["residue_objects"] == n and "path" not in json.dumps(case, default=str)
    assert db.storage_assets.find_one({"_id": live})["state"] == "reserved"
    idle = snapshot(db)
    sweep()
    assert snapshot(db) == idle  # idle pass writes nothing


def test_in_flight_claim_and_late_put(rd, monkeypatch):
    db, sink, fake = rd
    body = jpeg(4 * KB)

    async def batch(c, auth, lease, lat, at):
        monkeypatch.setattr(uploads, "CLAIM_LEASE", timedelta(seconds=lease))
        fake.latency = lat
        gs = [(await reserve(c, auth, size=len(body))).json() for _ in range(3)]
        ts = [asyncio.create_task(send(c, auth, g["upload_id"], g["upload_grant"], body)) for g in gs]
        await asyncio.sleep(at)
        for g in gs:
            expire(db, g["upload_id"])
        st = await reconcile.run_pass(uploads.db())
        return gs, st, await asyncio.gather(*ts)

    async def go(c):
        auth = await signed_in(c, sink, "tscheck-t16b-j59@example.com")
        return await batch(c, auth, 120, 0.6, 0.3), await batch(c, auth, 0.3, 0.9, 0.6)

    (lg, ls, lr), (sg, ss, sr) = run(go)
    assert ls["abandoned"] == 0 and [r.status_code for r in lr] == [200] * 3
    assert all(db.storage_assets.find_one({"_id": g["upload_id"]})["state"] == "ready" for g in lg)
    assert ss["abandoned"] == 3
    for r in sr:
        assert r.status_code == 409 and r.json()["code"] == "upload_closed", r.text
    for g in sg:
        a = db.storage_assets.find_one({"_id": g["upload_id"]})
        assert a["state"] == "abandoned" and "pinned" not in a
