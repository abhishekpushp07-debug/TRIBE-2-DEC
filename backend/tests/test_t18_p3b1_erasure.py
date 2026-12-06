"""Tribe 18 P3b-1/P3b-2 · CS-024 the erase runner: every stage, 1-8 (REQ-112/114, Q-6; D-65).
Fake store, fake mail sink; 0 real codes, 0 real storage writes."""
import json
import os
import subprocess
import sys
from datetime import timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest

from modules.identity import deletion, erasure
from modules.identity import routes as identity_routes
from modules.platform_events import restrictions
from modules.platform_storage import disposition, reconcile
from modules.platform_storage.uploads import ASSETS
from modules.profile import store as profiles
from modules.relationships import store as rel
from modules.platform_flags import cli as flags_cli
from tests.test_t16_p1_uploads import bulk, stor  # noqa: F401
from tests.test_t16_p2_reads import rd  # noqa: F401
from tests.test_t17_p1_policy_profile import me_id, prof, signed_in  # noqa: F401
from tests.test_t17_p3_avatar import av  # noqa: F401
from tests.test_t18_p1_blocks import B, CARD, bl, campus_world, member, run  # noqa: F401
from tests.test_t18_p2_mutes import M
from tests.test_t18_p3a_deletion import DEL, de  # noqa: F401
from modules.identity.tests.support import ident  # noqa: F401

BACKEND = Path(__file__).resolve().parents[1]
MEASURE = BACKEND.parent / "docs/evidence/tribe/phase-018/P3b-2/measure.json"
LATER = timedelta(days=14, seconds=5)


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


@pytest.fixture()
def er(de):
    db, sink, fake = de
    yield db, sink, fake


async def _requested(c, sink, email):
    """A member with two sessions and a pending deletion (requested from the first)."""
    a1 = await signed_in(c, sink, email)
    a2 = await signed_in(c, sink, email, ip="8.8.8.8")
    acc = await me_id(c, a1)
    assert (await c.post(DEL, headers=a1, json={})).status_code == 200
    return a1, a2, acc


async def _world(c, sink, tag):
    """X (to erase) with a profile, a photo and a pending deletion; peer Y. Each mutes and blocks the other."""
    a1, x, x_h, _ = await member(c, sink, f"t18x{tag}@example.com", "Xena")
    a2 = await signed_in(c, sink, f"t18x{tag}@example.com", ip="8.8.8.8")
    b, y, y_h, _ = await member(c, sink, f"t18y{tag}@example.com", "Yusuf")
    campus_world(x, y)
    for auth, h in ((a1, y_h), (b, x_h)):
        assert (await c.post(M, headers=auth, json={"handle": h, "duration": "8h"})).status_code == 200
    for auth, h in ((a1, y_h), (b, x_h)):
        assert (await c.post(B, headers=auth, json={"handle": h})).status_code == 200
    assert (await c.post(DEL, headers=a1, json={})).status_code == 200
    return a1, a2, x, x_h, b, y


def _due(db, acc):
    db[deletion.DELETIONS].update_one({"_id": acc}, {"$set": {"effective_at": deletion.clock() - timedelta(seconds=1)}})


def _full(db, acc, peer):
    """_effects plus the P3b-2 stages' side effects."""
    prof = db[profiles.PROFILES].find_one({"_id": acc}) or {}
    pid = rel.pair_id(acc, peer)
    pair = db[rel.BLOCKS].find_one({"_id": pid}) or {}
    assets = [a["_id"] for a in db[ASSETS].find({"owner": acc}, {"_id": 1})]
    acct = db.identity_accounts.find_one({"_id": acc}) or {}
    return {**_effects(db, acc),
            "profile_events": sum(e["type"] == "profile.changed" for e in prof.get("pending_events", []))
            + db.events_outbox.count_documents({"entity_id": acc, "type": "profile.changed"}),
            "pair_events": len(pair.get("pending_events", [])) + db.events_outbox.count_documents({"entity_id": pid}),
            "account_events": len(acct.get("pending_events", [])),
            "assets": len(assets), "disposed": db[ASSETS].count_documents({"owner": acc, "state": "disposed"}),
            "reconcile_cases": db[reconcile.CASES].count_documents({"asset_id": {"$in": assets}}),
            "mutes": db[rel.MUTES].count_documents({"$or": [{"viewer": acc}, {"target": acc}]}),
            "retired": db[profiles.RETIRED].count_documents({})}


def _pass(**kw):
    async def go(c):
        return await erasure.run_pass(identity_routes.db(), **kw)
    return run(go)


def _effects(db, acc):
    """Every side effect a repeated stage could double."""
    r = db[restrictions.RESTRICTIONS].find_one({"_id": acc}) or {}
    d = db[deletion.DELETIONS].find_one({"_id": acc}) or {}
    return {"watermark_audit": len(r.get("audit", [])), "register": db[erasure.REGISTER].count_documents({"_id": acc}),
            "deletion_events": len(d.get("pending_events", [])) + db.events_outbox.count_documents(
                {"entity_id": acc, "type": {"$ne": "profile.changed"}}),
            "identities": db.identity_identities.count_documents({"account_id": acc}),
            "live_sessions": db.identity_sessions.count_documents({"account_id": acc, "revoked_at": None})}


def test_stages_run_in_order_cancel_is_refused_sessions_end_and_the_email_is_new_again(er):
    db, sink, fake = er
    email = "t18er1@example.com"

    async def go(c):
        a1, a2, acc = await _requested(c, sink, email)
        d = identity_routes.db()
        early = await erasure.run_pass(d)  # not due yet: idle
        out = await erasure.run_pass(d, now=deletion.clock() + LATER)
        again = await erasure.run_pass(d, now=deletion.clock() + LATER)  # idempotent: nothing left
        rev = (await c.get(DEL, headers=a1)).status_code
        cancel = await c.delete(f"{DEL}?rev=1", headers=a1)
        old = [(await c.get("/api/v1/auth/me", headers=a)).status_code for a in (a1, a2)]
        fresh = await signed_in(c, sink, email, ip="7.7.7.7")
        return acc, early, out, again, rev, cancel, old, await me_id(c, fresh)
    acc, early, out, again, rev, cancel, old, new_id = run(go)
    assert early == {"ran": False, "reason": "idle"} and out["erased"] == [acc] and again["reason"] == "idle"
    case = db[erasure.CASES].find_one({"_id": acc})
    assert case["stage"] == 8 and list(case["stages"]) == [str(n) for n in range(1, 9)] and case["closed_at"]
    times = [case["stages"][str(n)]["at"] for n in range(1, 9)]
    assert times == sorted(times)  # stage order
    assert not any("deferred" in case["stages"][str(n)] for n in range(1, 9))  # P3b-2: no stage is deferred now
    assert db[deletion.DELETIONS].find_one({"_id": acc})["state"] == "erased"
    assert old == [401, 401] and rev == 401  # stage 1: every session revoked
    assert cancel.status_code == 401  # and no session is left to cancel with
    assert new_id != acc  # the same email signs up as a brand-new account
    assert db.identity_identities.count_documents({"account_id": acc}) == 0
    assert db[erasure.REGISTER].find_one({"_id": acc}).keys() == {"_id", "account_id", "erased_at"}
    assert db[restrictions.RESTRICTIONS].find_one({"_id": acc})["reason"] == "erasure"
    assert _effects(db, acc)["deletion_events"] == 1  # only P3a's request notice: nothing after erasing began
    blob = json.dumps(case, default=str)
    assert "@" not in blob and email not in blob  # the case holds no personal data


def test_cancel_is_refused_once_erasing(er, monkeypatch):
    db, sink, fake = er

    async def go(c):
        a1, _, acc = await _requested(c, sink, "t18er2@example.com")
        d = identity_routes.db()
        claimed = await erasure.claim(d, deletion.clock() + LATER)
        rev = db[deletion.DELETIONS].find_one({"_id": acc})["rev"]
        return acc, claimed, await c.delete(f"{DEL}?rev={rev}", headers=a1), await c.get(DEL, headers=a1)
    acc, claimed, cancel, st = run(go)
    assert claimed == [acc] and cancel.status_code == 409 and st.json()["state"] == "erasing"


def test_an_idle_pass_writes_nothing(er):
    db, sink, fake = er

    def snapshot():
        return {n: [dict(x) for x in db[n].find({}).sort("_id", 1)] for n in sorted(db.list_collection_names())}

    async def go(c):
        await _requested(c, sink, "t18er3@example.com")  # pending, not due
        before = snapshot()
        r = await erasure.run_pass(identity_routes.db())
        return before, r, snapshot()
    before, r, after = run(go)
    assert r == {"ran": False, "reason": "idle"} and json.dumps(before, default=str) == json.dumps(after, default=str)
    flags_cli.set_rule(db, "identity.erasure", "environment", "preview", False, "tests", "off")
    assert _pass() == {"ran": False, "reason": "flag_off"}


def test_q6_kill_9_at_every_stage_then_resume_with_no_repeated_side_effect(er):
    """P3b-2: re-run with stages 3-6 real. Each kill lands after stage n's work and before its CAS; the resume must
    not dispose twice, append a second profile or relationship event, or write a second watermark or register."""
    db, sink, fake = er
    results = []
    for n in range(1, 9):
        async def go(c, n=n):
            return await _world(c, sink, f"k{n}")
        _, _, acc, _, _, peer = run(go)
        _due(db, acc)
        before = _full(db, acc, peer)
        env = {**os.environ, erasure.KILL_AT: str(n)}
        p = subprocess.run([sys.executable, "-c", "import asyncio\nfrom modules.identity import erasure, routes\n"
                            "asyncio.run(erasure.run_pass(routes.db()))"], cwd=BACKEND, env=env, timeout=60)
        killed_at = db[erasure.CASES].find_one({"_id": acc})["stage"]
        db.events_leases.update_many({"kind": "erasure"}, {"$set": {"lease_until": deletion.clock() - timedelta(seconds=5)}})
        _pass()
        _pass()  # and once more: nothing to do
        end = _full(db, acc, peer)
        case = db[erasure.CASES].find_one({"_id": acc})
        results.append({"kill_at": n, "exit": p.returncode, "recorded_stage_at_kill": killed_at, "final": case["stage"],
                        **{f"end_{k}": v for k, v in end.items()}})
        assert p.returncode == -9 and killed_at == n - 1  # killed after stage n's work, before its CAS
        assert case["stage"] == 8 and db[deletion.DELETIONS].find_one({"_id": acc})["state"] == "erased"
        assert before["assets"] >= 1 and end["assets"] == before["assets"]
        assert end == {**before, "watermark_audit": 1, "register": 1, "identities": 0, "live_sessions": 0,
                       "profile_events": before["profile_events"] + 1,  # one tombstone event, never two
                       "pair_events": before["pair_events"] + 1,  # one block removal, never two
                       "disposed": before["assets"], "reconcile_cases": before["assets"],  # each disposed once
                       "mutes": 0, "retired": before["retired"] + 1}
    _measure("Q-6", {"kill_points": 8, "stages_real": list(range(1, 9)), "runs": results})


def test_p3b2_stages_3_to_6_held_assets_survive_and_the_other_side_stays_protected(er):
    db, sink, fake = er

    async def go(c):
        a1, _, x, x_h, b, y = await _world(c, sink, "h")
        aid = db[ASSETS].find_one({"owner": x, "state": "ready"})["_id"]
        hid = await disposition.hold(identity_routes.db(), "asset", aid, "tests", "litigation hold")
        _due(db, x)
        await erasure.run_pass(identity_routes.db())
        card = await c.get(CARD.format(x_h), headers=b)
        return x, x_h, y, aid, hid, card, await rel.blocked(identity_routes.db(), x, y)
    x, x_h, y, aid, hid, card, still_blocked = run(go)
    case = db[erasure.CASES].find_one({"_id": x})
    # stage 3: the held asset stays held, readable key material intact, recorded in the case and storage_cases
    a = db[ASSETS].find_one({"_id": aid})
    assert a["state"] == "ready" and "wrapped_key" in a["pinned"] and "disposition" not in a
    assert case["stages"]["3"]["held"] == {"storage_assets": [aid]}
    assert db[disposition.CASES].find_one({"_id": f"hold_blocks_disposal:{aid}"})["state"] == "open"
    others = list(db[ASSETS].find({"owner": x, "_id": {"$ne": aid}}, {"state": 1, "pinned": 1}))
    assert all(o["state"] == "disposed" and "wrapped_key" not in (o.get("pinned") or {}) for o in others)
    # stage 4: the profile is an IDs-only tombstone; the handle is retired and reaches nothing
    pr = db[profiles.PROFILES].find_one({"_id": x})
    assert pr["state"] == "erased" and pr["fields"] == {} and "handle" not in pr
    assert db[profiles.RETIRED].count_documents({"handle": x_h}) == 1 and card.status_code == 404
    # stage 5: the projection row is restricted
    assert db.contracts_proj_security_state.find_one({"_id": x})["audience"] == "restricted"
    # stage 6: X's own block is gone, Y's block of X stays (IDs only), every mute by or of X is gone
    blk = db[rel.BLOCKS].find_one({"_id": rel.pair_id(x, y)})
    assert [e["account"] for e in blk["by"]] == [y] and set(blk["pair"]) == {x, y} and still_blocked
    assert set(blk) <= {"_id", "by", "pair", "rev", "updated_at", "pending_events", "relay_fence"}
    assert db[rel.MUTES].count_documents({"$or": [{"viewer": x}, {"target": x}]}) == 0
    blob = json.dumps(case, default=str)
    assert "@" not in blob and x_h not in blob  # the case holds IDs and counts, not the handle
    _measure("P3b-2", {"held_asset_survives": True, "other_side_block_kept": True,
                       "stage_records": {k: sorted(v) for k, v in case["stages"].items()}})


def test_p3b2_new_handle_never_reissues_a_retired_handle(er, monkeypatch):
    db, sink, fake = er
    seq = iter(["ab" * 10, "cd" * 10])
    monkeypatch.setattr(profiles, "secrets", SimpleNamespace(token_hex=lambda n: next(seq)))

    async def go(c):
        d = identity_routes.db()
        await profiles.retire_handle(d, "pf_" + "ab" * 10)
        await profiles.retire_handle(d, "pf_" + "ab" * 10)  # idempotent
        return await profiles.new_handle(d)
    assert run(go) == "pf_" + "cd" * 10  # the forced collision with the retired handle is skipped
    assert db[profiles.RETIRED].count_documents({}) == 1
