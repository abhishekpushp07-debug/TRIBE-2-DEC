"""Tribe 16 P6 · CS-180 lifecycle, retention, legal holds, crypto-shred disposition (REQ-80..REQ-82, JRN-62,
JRN-63, Q-5, Q-10). Fake store only (D-56).
"""
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from modules.platform_events import restrictions
from modules.platform_evidence.history import HISTORY_BASE
from modules.platform_storage import crypto, disposition, reconcile
from tests.test_t16_p1_uploads import KB, _measure, bulk, ident, jpeg, run, signed_in, stor  # noqa: F401
from tests.test_t16_p2_reads import A, grant, rd, uploaded  # noqa: F401
from tests.test_t16_p3_reconcile import arun, snapshot

BACKEND = Path(__file__).resolve().parents[1]
NOW = datetime.now(timezone.utc)


def make(rd_, n, email="p6@example.com", ip="9.9.9.9"):
    db, sink, fake = rd_

    async def go(c):
        auth = await signed_in(c, sink, email, ip)
        return [(await uploaded(c, auth, jpeg(2 * KB)))[0] for _ in range(n)], auth
    ids, _ = run(go)
    return ids, db.storage_assets.find_one({"_id": ids[0]})["owner"]


def revoke_ago(db, ids, days):
    db.storage_assets.update_many({"_id": {"$in": ids}}, {"$set": {"state": "revoked", "revoked_by": "owner",
                                                                    "revoked_at": NOW - timedelta(days=days)}})


def restrict_ago(db, owner, ids, days):
    restrictions.restrict(db, owner, "erasure", "tests")
    db.events_restrictions.update_one({"_id": owner}, {"$set": {"watermark": NOW - timedelta(days=days)}})
    db.storage_assets.update_many({"_id": {"$in": ids}}, {"$set": {"pinned.pinned_at": NOW - timedelta(days=days + 1)}})


def served(rd_, ids, email):
    db, sink, _ = rd_

    async def go(c):
        auth = await signed_in(c, sink, email, "9.9.9.3")
        return [(await grant(c, auth, i)).status_code for i in ids]
    return run(go)


# ------------------------------------------------------------------------------------------ JRN-62, Q-5
def test_jrn62_q5_retention_disposes_100_with_shred_tombstone_residue_and_idle_writes_nothing(rd):
    db, sink, fake = rd
    rev, owner_a = make(rd, 50, "p6a@example.com")
    res, owner_b = make(rd, 50, "p6b@example.com", "9.9.9.8")
    keep_rev, _ = make(rd, 2, "p6c@example.com", "9.9.9.7")
    revoke_ago(db, rev, 31)
    revoke_ago(db, keep_rev[:1], 29)  # still inside its 30-day grace; keep_rev[1] stays ready (no limit)
    restrict_ago(db, owner_b, res, 8)
    stats = arun(reconcile.run_pass)["disposition"]
    assert stats == {"disposed": 100, "blocked_by_hold": 0, "pending": 0}, stats
    docs = [db.storage_assets.find_one({"_id": i}) for i in rev + res]
    assert all(a["state"] == "disposed" and a["disposed_at"] for a in docs)
    assert {a["disposed_reason"] for a in docs[:50]} == {"retention_revoked"}
    assert {a["disposed_reason"] for a in docs[50:]} == {"retention_restricted"}
    decryptable = 0
    for a in docs:
        ct = fake.objects[a["pinned"]["path"]][0]
        try:
            crypto.open_(ct, a["pinned"].get("nonce", b""), a["pinned"].get("wrapped_key", b""), a["pinned"]["kid"], a["_id"], 1)
            decryptable += 1
        except Exception:  # noqa: BLE001
            pass
    cases = [db.storage_reconcile.find_one({"_id": f"disposed:{a['_id']}"}) for a in docs]
    assert all(c["state"] == "closed" and c["checks"] == {"no_key_material": True, "decrypt_fails": True} for c in cases)
    owner_c = db.storage_assets.find_one({"_id": keep_rev[0]})["owner"]
    db.storage_assets.update_many({"_id": {"$in": rev + res}}, {"$set": {"owner": owner_c}})  # even for an owner:
    codes = served(rd, rev + res, "p6c@example.com")  # disposed is the canonical 404
    assert decryptable == 0 and set(codes) == {404}  # Q-5 Must 0 and 0
    assert [db.storage_assets.find_one({"_id": i})["state"] for i in keep_rev] == ["revoked", "ready"]
    residue = db.storage_usage.find_one({"purpose": "avatar"})["residue_bytes"]
    assert residue == 100 * (2 * KB + 16)
    before = snapshot(db)
    assert arun(lambda d: reconcile.tick(d, "t16-p6")) is None and snapshot(db) == before  # idle: no write
    _measure("Q-5", {"disposed": 100, "decryptable": decryptable, "served": sum(c != 404 for c in codes),
                     "residue_bytes": residue, "kept": ["revoked 29 days ago", "ready"], "idle_writes": 0})


# ------------------------------------------------------------------------------------------ JRN-63, Q-10
def test_jrn63_q10_holds_always_win_then_release_or_expiry_lets_disposal_go_ahead(rd):
    db, sink, fake = rd
    by_asset, _ = make(rd, 40, "q10a@example.com")
    by_owner, owner = make(rd, 60, "q10b@example.com", "9.9.9.8")
    revoke_ago(db, by_asset + by_owner, 40)
    hs = {i: arun(lambda d, i=i: disposition.hold(d, "asset", i, "tests", "litigation")) for i in by_asset}
    oh = arun(lambda d: disposition.hold(d, "owner", owner, "tests", "litigation"))
    pr = arun(lambda d: disposition.hold(d, "purpose", "nothing-else", "tests", "scope check"))
    stats = arun(reconcile.run_pass)["disposition"]
    states = [db.storage_assets.find_one({"_id": i})["state"] for i in by_asset + by_owner]
    disposed_while_held = sum(s == "disposed" for s in states)
    assert disposed_while_held == 0 and stats["blocked_by_hold"] == 100  # Q-10 Must 0
    assert db.storage_cases.count_documents({"kind": "hold_blocks_disposal", "state": "open"}) == 100
    assert arun(reconcile.run_pass)["disposition"]["blocked_by_hold"] == 0  # the open cases are not re-written
    ready_held, _ = make(rd, 1, "q10c@example.com", "9.9.9.6")
    arun(lambda d: disposition.hold(d, "asset", ready_held[0], "tests", "litigation"))
    assert served(rd, ready_held, "q10c@example.com") == [404]  # a held asset is never read
    arun(lambda d: disposition.release(d, oh, "tests", "litigation_ended"))
    db.storage_holds.update_many({"_id": {"$in": list(hs.values())}}, {"$set": {"until": NOW - timedelta(seconds=1)}})
    stats2 = arun(reconcile.run_pass)["disposition"]
    assert stats2["disposed"] == 100
    cleared = {c["cleared_by"] for c in db.storage_cases.find({"asset_id": {"$in": by_owner}})}
    expired = {c["cleared_by"] for c in db.storage_cases.find({"asset_id": {"$in": by_asset}})}
    assert cleared == {"hold_released"} and expired == {"hold_expired"}
    assert db.storage_audit.count_documents({"kind": {"$in": ["hold_placed", "hold_released"]}}) == 40 + 1 + 1 + 1 + 1  # asset, owner, purpose, ready-held placed; one release
    del pr
    _measure("Q-10", {"held_and_due": 100, "disposed_while_held": disposed_while_held, "evidence_cases": 100,
                      "after_release_or_expiry": stats2, "cleared_by": {"owner_hold": "hold_released",
                                                                       "asset_holds": "hold_expired"}})


def test_crash_between_shred_and_tombstone_resumes_without_double_count(rd):
    db, sink, fake = rd
    ids, _ = make(rd, 1, "crash6@example.com")
    revoke_ago(db, ids, 31)
    db.storage_assets.update_one({"_id": ids[0]}, {"$set": {"disposition": "pending", "disposed_reason": "retention_revoked"},
                                                   "$unset": {"pinned.wrapped_key": "", "pinned.nonce": ""}})
    arun(lambda d: disposition.hold(d, "asset", ids[0], "tests", "late"))
    for _ in range(2):  # the shred already happened: a hold placed after it cannot undo it; finish, once
        arun(reconcile.run_pass)
    a = db.storage_assets.find_one({"_id": ids[0]})
    assert a["state"] == "disposed" and "disposition" not in a
    assert db.storage_reconcile.count_documents({"_id": f"disposed:{ids[0]}", "state": "closed"}) == 1
    assert db.storage_usage.find_one({"purpose": "avatar"})["residue_bytes"] == 2 * KB + 16


def test_a_hold_placed_before_the_shred_undoes_the_mark(rd):
    db, sink, fake = rd
    ids, _ = make(rd, 1, "mark6@example.com")
    revoke_ago(db, ids, 31)
    db.storage_assets.update_one({"_id": ids[0]}, {"$set": {"disposition": "pending"}})
    arun(lambda d: disposition.hold(d, "asset", ids[0], "tests", "just_in_time"))
    arun(reconcile.run_pass)
    a = db.storage_assets.find_one({"_id": ids[0]})
    assert a["state"] == "revoked" and "disposition" not in a and a["pinned"]["wrapped_key"]


def test_the_shred_exists_only_in_disposition_and_reconcile():
    hits = sorted(f.relative_to(BACKEND).as_posix() for f in (BACKEND / "modules").rglob("*.py")
                  if re.search(r'"pinned\.wrapped_key"\s*:\s*""', f.read_text()))
    assert hits == ["modules/platform_storage/disposition.py", "modules/platform_storage/reconcile.py"], hits


def test_ops_assets_holds_cases_show_no_bytes_paths_or_user_data(rd):
    db, sink, fake = rd
    ids, owner = make(rd, 2, "ops6@example.com")
    revoke_ago(db, ids, 31)

    def cli(*a):
        return subprocess.run([sys.executable, "-m", "modules.platform_storage.ops", *a, "--db", db.name], cwd=BACKEND,
                              capture_output=True, text=True, timeout=60)
    assert cli("hold", "--scope", "owner", "--target", owner, "--operator", "me@example.com", "--reason", "x").returncode
    r = cli("hold", "--scope", "asset", "--target", ids[0], "--operator", "tests", "--reason", "drill",
            "--until", (NOW + timedelta(days=1)).isoformat())
    hid = json.loads(r.stdout)["hold"]
    arun(reconcile.run_pass)
    outs = [cli("assets", "--state", "disposed").stdout, cli("holds").stdout, cli("cases").stdout]
    for o in outs:
        assert "tribe/" not in o and "bytes" not in o and "@" not in o and "wrapped" not in o
    assert json.loads(outs[0])["count"] == 1 and json.loads(outs[2])["cases"][0]["kind"] == "hold_blocks_disposal"
    assert json.loads(cli("release", "--id", hid, "--operator", "tests", "--reason", "done").stdout)["released"]


# -------------------------------------------------------------------------------------------- rollback
def test_rollback_to_the_p5_build_neither_reads_a_disposed_asset_nor_disposes_a_held_one(rd, tmp_path):
    db, sink, fake = rd
    gone, _ = make(rd, 1, "rb1@example.com")
    kept, _ = make(rd, 1, "rb2@example.com", "9.9.9.8")
    revoke_ago(db, gone + kept, 40)
    arun(lambda d: disposition.hold(d, "asset", kept[0], "tests", "litigation"))
    arun(reconcile.run_pass)
    assert db.storage_assets.find_one({"_id": gone[0]})["state"] == "disposed"
    db.storage_assets.update_one({"_id": kept[0]}, {"$set": {"state": "ready"}})  # held and readable-looking
    old = tmp_path / "p5"
    subprocess.run(f"git -C /app archive {HISTORY_BASE} backend | tar -x -C {old.parent} && mv {old.parent}/backend {old}",
                   shell=True, check=True)
    script = (
        "import asyncio,json,os\n"
        "from modules.platform_storage import reads, reconcile, uploads\n"
        "async def go():\n"
        "    d = uploads.db()\n"
        f"    g = await d.storage_assets.find_one({{'_id': '{gone[0]}'}})\n"
        "    out = {'disposed_readable': await reads.readable(d, g)}\n"
        "    await reconcile.run_pass(d)\n"
        f"    k = await d.storage_assets.find_one({{'_id': '{kept[0]}'}})\n"
        "    out['held_state'] = k['state']; out['held_has_key'] = 'wrapped_key' in k['pinned']\n"
        "    print(json.dumps(out))\n"
        "asyncio.run(go())\n")
    env = {**os.environ, "PYTHONPATH": str(old), "STORAGE_DB_NAME": db.name}
    r = subprocess.run([sys.executable, "-c", script], cwd=old, env=env, capture_output=True, text=True, timeout=60)
    out = json.loads(r.stdout.strip().splitlines()[-1])
    assert out == {"disposed_readable": False, "held_state": "ready", "held_has_key": True}, (out, r.stderr[-500:])
    _measure("rollback", {"build": f"{HISTORY_BASE[:7]} (D-105 history base; P5 015138e is history only)", **out})
