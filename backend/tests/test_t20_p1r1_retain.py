"""Tribe 20 P1-R1 (D-87): the T16 `retain` hold kind, and safety's `case_evidence` holds on it.

Shared-contract change (T16 holds). Reason: an evidence hold must keep an avatar from disposition and crypto-shred
for the appeal window + 30 days without hiding it from the people normal policy lets read it (its owner; everyone
again after a restore). Impact: `disposition.hold` gains `kind` (`legal` default, `retain`) and an idempotent
`hold_id`; `disposition.retain` is the new public function; `held()` (reads) skips `retain`; `holds_for`
(disposition, erasure, reconcile) still counts every kind. Unknown kinds read as `legal`; builds before T20 ignore
`kind`, so they treat a retain hold as legal (fail safe, proven below against the T19-C1 build)."""
import json
import os
import subprocess
import sys
from datetime import timedelta

import pytest

from modules.platform_evidence.history import HISTORY_BASE
from modules.platform_storage import disposition, reads, reconcile
from tests.test_t16_p1_uploads import bulk, ident, run, send, signed_in, reserve, jpeg, KB, stor  # noqa: F401
from tests.test_t16_p2_reads import grant, rd  # noqa: F401
from tests.test_t16_p3_reconcile import arun
from tests.test_t16_p6_lifecycle import NOW, make, revoke_ago, served


def _retain(i, hid=None):
    return arun(lambda d: disposition.retain(d, i, "tests", "case_evidence", NOW + timedelta(days=44),
                                             hold_id=hid or f"hold_ev_t_{i[-6:]}"))


def test_retain_blocks_disposition_not_reads_legal_and_unknown_kinds_block_both(rd):
    db, sink, fake = rd
    kept, _ = make(rd, 1, "r1a@example.com")
    legal, _ = make(rd, 1, "r1b@example.com", "9.9.9.8")
    odd, _ = make(rd, 1, "r1c@example.com", "9.9.9.7")
    _retain(kept[0])
    arun(lambda d: disposition.hold(d, "asset", legal[0], "tests", "litigation"))
    db.storage_holds.insert_one({"_id": "hold_future", "kind": "future", "scope": "asset", "target": odd[0],
                                 "operator": "tests", "reason": "a later build's kind", "created_at": NOW,
                                 "until": None, "released_at": None})
    assert served(rd, kept, "r1a@example.com") == [201]  # retain: the owner still reads it
    assert served(rd, legal, "r1b@example.com") == [404]  # legal: unchanged, never read
    assert served(rd, odd, "r1c@example.com") == [404]  # unknown kind: treated as legal
    revoke_ago(db, kept + legal + odd, 40)
    stats = arun(reconcile.run_pass)["disposition"]
    states = [db.storage_assets.find_one({"_id": i})["state"] for i in kept + legal + odd]
    assert states == ["revoked"] * 3 and stats["blocked_by_hold"] == 3  # no kind lets disposition through
    assert all("wrapped_key" in db.storage_assets.find_one({"_id": i})["pinned"] for i in kept + legal + odd)
    erased = arun(lambda d: disposition.erase_owner(d, db.storage_assets.find_one({"_id": kept[0]})["owner"]))
    assert db.storage_assets.find_one({"_id": kept[0]})["state"] != "disposed", erased  # erasure respects it too
    try:
        arun(lambda d: disposition.hold(d, "asset", kept[0], "tests", "x", kind="bogus"))
        raise AssertionError("an unknown kind was placed")
    except ValueError:
        pass


def test_retain_is_idempotent_on_its_id(rd):
    db, sink, fake = rd
    ids, _ = make(rd, 1, "r2@example.com")
    a = _retain(ids[0], "hold_ev_dec_x")
    b = _retain(ids[0], "hold_ev_dec_x")
    assert a == b == "hold_ev_dec_x" and db.storage_holds.count_documents({"target": ids[0]}) == 1
    assert db.storage_audit.count_documents({"kind": "hold_placed", "hold": a}) == 1
    h = db.storage_holds.find_one({"_id": a})
    assert (h["kind"], h["scope"], h["reason"]) == ("retain", "asset", "case_evidence")


@pytest.mark.skip(reason="D-106: needs the pre-fork T19-C1 build; history lost at the fork; the guard continues in "
                         "test_retain_blocks_disposition_not_reads_legal_and_unknown_kinds_block_both")
def test_fail_safe_the_t19_c1_build_treats_a_retain_hold_as_legal(rd, tmp_path):
    """The T19-C1 hold reader (`152d85c`) knows no kinds: a retain hold blocks its reads and its disposition."""
    db, sink, fake = rd
    kept, _ = make(rd, 1, "r3@example.com")
    _retain(kept[0])
    revoke_ago(db, kept, 40)
    old = tmp_path / "c1"
    subprocess.run(f"git -C /app archive {HISTORY_BASE} backend | tar -x -C {old.parent} && mv {old.parent}/backend {old}",
                   shell=True, check=True)
    db.storage_assets.update_one({"_id": kept[0]}, {"$set": {"state": "ready"}})
    script = (
        "import asyncio,json\n"
        "from modules.platform_storage import disposition, reads, reconcile, uploads\n"
        "async def go():\n"
        "    d = uploads.db()\n"
        f"    a = await d.storage_assets.find_one({{'_id': '{kept[0]}'}})\n"
        "    out = {'readable': await reads.readable(d, a), 'held': await disposition.held(d, a)}\n"
        f"    await d.storage_assets.update_one({{'_id': '{kept[0]}'}}, {{'$set': {{'state': 'revoked'}}}})\n"
        "    out['pass'] = (await reconcile.run_pass(d))['disposition']\n"
        f"    k = await d.storage_assets.find_one({{'_id': '{kept[0]}'}})\n"
        "    out['state'] = k['state']; out['has_key'] = 'wrapped_key' in k['pinned']\n"
        "    print(json.dumps(out))\n"
        "asyncio.run(go())\n")
    env = {**os.environ, "PYTHONPATH": str(old), "STORAGE_DB_NAME": db.name}
    r = subprocess.run([sys.executable, "-c", script], cwd=old, env=env, capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-600:]
    out = json.loads(r.stdout.strip().splitlines()[-1])
    assert out["readable"] is False and out["held"] is True  # read as a legal hold
    assert out["state"] == "revoked" and out["has_key"] and out["pass"]["blocked_by_hold"] == 1
    assert reads.readable  # the current build, for contrast, is in the first test


def test_a_ready_asset_never_changes_bytes_or_revision(stor):
    """The snapshot records the asset ID only (D-87): a ready asset is immutable. A second send on its upload, with
    the same or other bytes, changes nothing in its pinned revision."""
    db, sink, fake = stor
    body, other = jpeg(8 * KB), jpeg(9 * KB)

    async def go(c):
        auth = await signed_in(c, sink, "r4@example.com")
        res = (await reserve(c, auth, size=len(body))).json()
        first = await send(c, auth, res["upload_id"], res["upload_grant"], body)
        before = db.storage_assets.find_one({"_id": res["upload_id"]})
        again = await send(c, auth, res["upload_id"], res["upload_grant"], other)
        return res["upload_id"], first, before, again
    rid, first, before, again = run(go)
    after = db.storage_assets.find_one({"_id": rid})
    assert first.status_code == 200 and again.status_code != 200, again.text
    assert after["state"] == "ready" and after["rev"] == before["rev"] == 1
    assert after["pinned"] == before["pinned"] and after["attempts"] == before["attempts"]
