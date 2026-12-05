"""Tribe 18 P3b-1 · CS-024 the erase runner: skeleton and stages 1, 2, 7, 8 (REQ-112/114, Q-6; D-65).
Fake store, fake mail sink; 0 real codes, 0 real storage writes."""
import json
import os
import subprocess
import sys
from datetime import timedelta
from pathlib import Path

import pytest

from modules.identity import deletion, erasure
from modules.identity import routes as identity_routes
from modules.platform_events import restrictions
from modules.platform_flags import cli as flags_cli
from tests.test_t16_p1_uploads import bulk, stor  # noqa: F401
from tests.test_t16_p2_reads import rd  # noqa: F401
from tests.test_t17_p1_policy_profile import me_id, prof, signed_in  # noqa: F401
from tests.test_t17_p3_avatar import av  # noqa: F401
from tests.test_t18_p1_blocks import bl, run  # noqa: F401
from tests.test_t18_p3a_deletion import DEL, de  # noqa: F401
from modules.identity.tests.support import ident  # noqa: F401

BACKEND = Path(__file__).resolve().parents[1]
MEASURE = BACKEND.parent / "docs/evidence/tribe/phase-018/P3b-1/measure.json"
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


def _pass(**kw):
    async def go(c):
        return await erasure.run_pass(identity_routes.db(), **kw)
    return run(go)


def _effects(db, acc):
    """Every side effect a repeated stage could double."""
    r = db[restrictions.RESTRICTIONS].find_one({"_id": acc}) or {}
    d = db[deletion.DELETIONS].find_one({"_id": acc}) or {}
    return {"watermark_audit": len(r.get("audit", [])), "register": db[erasure.REGISTER].count_documents({"_id": acc}),
            "deletion_events": len(d.get("pending_events", [])) + db.events_outbox.count_documents({"entity_id": acc}),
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
    assert [case["stages"][str(n)].get("deferred") for n in (3, 4, 5, 6)] == ["storage", "profile", "projection",
                                                                             "relationships"]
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
    db, sink, fake = er
    results = []
    for n in range(1, 9):
        async def go(c, n=n):
            return await _requested(c, sink, f"t18kill{n}@example.com")
        _, _, acc = run(go)
        db[deletion.DELETIONS].update_one({"_id": acc}, {"$set": {"effective_at": deletion.clock() - timedelta(seconds=1)}})
        env = {**os.environ, erasure.KILL_AT: str(n)}
        p = subprocess.run([sys.executable, "-c", "import asyncio\nfrom modules.identity import erasure, routes\n"
                            "asyncio.run(erasure.run_pass(routes.db()))"], cwd=BACKEND, env=env, timeout=60)
        killed_at = db[erasure.CASES].find_one({"_id": acc})["stage"]
        mid = _effects(db, acc)
        db.events_leases.update_many({"kind": "erasure"}, {"$set": {"lease_until": deletion.clock() - timedelta(seconds=5)}})
        _pass()
        _pass()  # and once more: nothing to do
        end = _effects(db, acc)
        case = db[erasure.CASES].find_one({"_id": acc})
        results.append({"kill_at": n, "exit": p.returncode, "recorded_stage_at_kill": killed_at, "final": case["stage"],
                        **{f"end_{k}": v for k, v in end.items()}})
        assert p.returncode == -9 and killed_at == n - 1  # killed after stage n's work, before its CAS
        assert case["stage"] == 8 and db[deletion.DELETIONS].find_one({"_id": acc})["state"] == "erased"
        assert end == {"watermark_audit": 1, "register": 1, "deletion_events": 1, "identities": 0, "live_sessions": 0}
        assert mid["watermark_audit"] <= 1 and mid["register"] <= 1
    _measure("Q-6", {"kill_points": 8, "runs": results})
