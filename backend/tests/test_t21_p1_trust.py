"""Tribe 21 P1 (CS-139, REQ-189-REQ-193; JRN-130-JRN-132; Q-1, Q-2, Q-5, Q-6): temporary restrictions, the one
capability check, abuse signals. Synthetic accounts only. One event loop and one Mongo client per test."""
import asyncio
import json
import os
import signal
import statistics
import subprocess
import sys
import time
from datetime import timedelta
from pathlib import Path

import httpx
from fastapi.exceptions import RequestValidationError

from modules import trust
from modules.identity import routes as identity_routes
from modules.identity.tests.support import H
from modules.identity.tests.support import app as id_app
from modules.platform_api import budgets
from modules.platform_api.budgets import BudgetMiddleware
from modules.platform_api.idempotency import IdempotencyMiddleware
from modules.platform_api.problems import validation_problem
from modules.platform_storage import routes as storage_routes
from modules.platform_storage import uploads
from modules.profile import routes as profile_routes
from modules.relationships import mute_routes
from modules.relationships import routes as block_routes
from modules.relationships import store as rstore
from modules.safety import actions, appeal_routes, cases, staff, staff_routes
from modules.safety import routes as reports_routes
from tests.test_t17_p1_policy_profile import signed_in
from tests.test_t19_p1a_reports import _post
from tests.test_t19_p3a1_staff import (  # noqa: F401
    S,
    av,
    bl,
    bulk,
    de,
    ident,
    make_staff,
    member,
    prof,
    rd,
    st,
    stor,
    triage,
)
from tests.test_t19_p3a2_actions import act, fake_case, prev_of, world
from tests.test_t20_p2a21_appeals import LANES_A, appeal
from tests.test_t20_p2a22_decisions import claim_appeal, decide

MEASURE = Path("/app/docs/evidence/tribe/phase-021/P1/measure.json")
BACKEND = Path(__file__).resolve().parents[1]
ME, AV, UP, BL, MU = "/api/v1/profile/me", "/api/v1/profile/me/avatar", "/api/v1/storage/uploads", "/api/v1/blocks", \
    "/api/v1/mutes"
NOTICES = f"{S}/notices/mine"


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


def run(fn):
    async def go():
        budgets.reset()
        a = id_app()
        for r in (profile_routes.router, profile_routes.cards, storage_routes.router, reports_routes.router,
                  staff_routes.router, appeal_routes.router, block_routes.router, mute_routes.router):
            a.include_router(r)
        a.add_exception_handler(RequestValidationError, validation_problem)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=BudgetMiddleware(IdempotencyMiddleware(a))),
                                     base_url="http://t", headers=H, timeout=120) as c:
            return await fn(c)
    return asyncio.run(go())


async def restrict(c, auth, cid, sub, caps, duration="24h", key=None):
    return await act(c, auth, cid, "restrict_account", 1, await prev_of(sub), key=key, capabilities=caps,
                     duration=duration)


async def writes(c, auth, other_handle, decision_id="dec_none"):
    """One attempt at every restrictable write path (statuses)."""
    rev = (await c.get(ME, headers=auth)).json()["profile_rev"]
    return {
        "profile.edit": (await c.patch(ME, headers=auth, json={"expected_rev": rev,
                                                               "fields": {"headline": {"value": "x"}}})).status_code,
        "profile.avatar:upload": (await c.post(UP, headers=auth, json={"purpose": "avatar", "content_type": "image/jpeg",
                                                                        "size": 1000})).status_code,
        "profile.avatar:set": (await c.post(AV, headers=auth, json={"upload_id": "upl_x", "profile_rev": rev})).status_code,
        "profile.avatar:remove": (await c.delete(f"{AV}?profile_rev={rev}", headers=auth)).status_code,
        "block": (await c.post(BL, headers=auth, json={"handle": other_handle})).status_code,
        "unblock": (await c.delete(f"{BL}/{other_handle}", headers=auth)).status_code,
        "mute": (await c.post(MU, headers=auth, json={"handle": other_handle, "duration": "8h", "scope": "person"})).status_code,
        "unmute": (await c.delete(f"{MU}/{other_handle}", headers=auth)).status_code,
        "safety.appeal": (await appeal(c, auth, decision_id)).status_code,
    }


# ---------------------------------------------------------------- JRN-130 · restrict, refusals, notice, expiry
def test_jrn130_restrict_edit_and_avatar_refused_block_report_work_notice_and_expiry(st, monkeypatch):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        b, bid, _bh, _ = await member(c, sink, "t21p1b@example.com", "Bilal")
        m, mid, _, _ = await member(c, sink, "t21p1m@example.com", "Mod")
        _, xid, xh, _ = await member(c, sink, "t21p1x@example.com", "Xena")
        world(bid, mid, xid)
        await make_staff(d, mid, role="moderator", lanes=LANES_A)
        vocab = (await c.get(f"{S}/cases/{await fake_case(d, xid, mid)}", headers=m)).json()["vocab"]
        cid = await fake_case(d, bid, mid)
        r = await restrict(c, m, cid, bid, ["profile.edit", "profile.avatar"])
        did = r.json()["decision_id"]
        rev0 = await prev_of(bid)
        e = await c.patch(ME, headers=b, json={"expected_rev": rev0, "fields": {"headline": {"value": "x"}}})
        up = await c.post(UP, headers=b, json={"purpose": "avatar", "content_type": "image/jpeg", "size": 1000})
        read = await c.get(ME, headers=b)
        blk = await c.post(BL, headers=b, json={"handle": xh})
        rep = await _post(c, b, xh)
        notes = (await c.get(NOTICES, headers=b)).json()["notices"]
        n = next(x for x in notes if x["decision_id"] == did)
        changed = await prev_of(bid) != rev0
        banned = {"sessions_revoked": await d.identity_sessions.count_documents({"account_id": bid,
                                                                                "revoked_at": {"$ne": None}}),
                  "account": await d.identity_accounts.count_documents({"_id": bid})}
        later = trust.clock() + timedelta(hours=24, seconds=5)
        monkeypatch.setattr(trust, "clock", lambda: later)  # the short test clock: past `until`
        after = await c.patch(ME, headers=b, json={"expected_rev": rev0, "fields": {"headline": {"value": "y"}}})
        n2 = next(x for x in (await c.get(NOTICES, headers=b)).json()["notices"] if x["decision_id"] == did)
        return {"vocab_has": "restrict_account" in vocab["actions"], "vocab_caps": vocab["restrict_capabilities"],
                "vocab_durations": vocab["restrict_durations"], "restrict": r.status_code,
                "edit": [e.status_code, e.json().get("code"), e.json().get("capability"), bool(e.json().get("until"))],
                "upload": [up.status_code, up.json().get("code"), up.json().get("capability")],
                "read": read.status_code, "block": blk.status_code, "report": rep.status_code,
                "notice": {k: n[k] for k in ("action", "reason_code")} | {"restriction": n["restriction"]},
                "changed_by_refusal": changed, "banned": banned, "edit_after_expiry": after.status_code,
                "notice_after_expiry": n2["restriction"]["state"]}

    out = run(go)
    _measure("jrn130", out)
    assert out["vocab_has"] and "safety.report" not in out["vocab_caps"] and out["vocab_durations"] == ["24h", "7d", "30d"]
    assert out["restrict"] == 200
    assert out["edit"] == [403, "restricted", "profile.edit", True] and out["upload"] == [403, "restricted", "profile.avatar"]
    assert out["read"] == 200 and out["block"] == 200 and out["report"] == 201 and not out["changed_by_refusal"]
    assert out["notice"]["action"] == "restrict_account" and out["notice"]["restriction"]["state"] == "active"
    assert out["notice"]["restriction"]["capabilities"] == ["profile.avatar", "profile.edit"]
    assert out["banned"] == {"sessions_revoked": 0, "account": 1}
    assert out["edit_after_expiry"] == 200 and out["notice_after_expiry"] == "ended"


# ---------------------------------------------------------------- Q-1, Q-5 · every write path, 200 attempts; check cost
def test_q1_200_restricted_attempts_none_succeed_and_q5_check_p95(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        b, bid, _, _ = await member(c, sink, "t21q1b@example.com", "Bilal")
        m, mid, _, _ = await member(c, sink, "t21q1m@example.com", "Mod")
        u, uid, _, _ = await member(c, sink, "t21q1u@example.com", "Una")
        _, xid, xh, _ = await member(c, sink, "t21q1x@example.com", "Xena")
        world(bid, mid, uid, xid)
        await make_staff(d, mid, role="moderator", lanes=LANES_A)
        h = await act(c, m, await fake_case(d, bid, mid), "hide_profile", 1, await prev_of(bid))  # appealable
        hdid = h.json()["decision_id"]
        r = await restrict(c, m, await fake_case(d, bid, mid), bid, list(trust.RESTRICTABLE), duration="7d")
        assert r.status_code == 200, r.text
        rev0 = await prev_of(bid)
        rel, sto = rstore.db(), uploads.db()  # each owner's own database, real collection and field names

        async def counts(acc):
            return {"blocks": await rel[rstore.BLOCKS].count_documents({"by.account": acc}),
                    "mutes": await rel[rstore.MUTES].count_documents({"viewer": acc}),
                    "uploads": await sto[uploads.ASSETS].count_documents({"owner": acc}),
                    "appeals": await d[cases.CASES].count_documents({"kind": "appeal", "subject": acc})}
        b0 = await counts(bid)  # member() already gave B an avatar (2 assets): compare deltas
        statuses, codes = [], set()
        while len(statuses) < 200:
            budgets.reset()
            for path, code in (await writes(c, b, xh, hdid)).items():
                if len(statuses) < 200:
                    statuses.append((path, code))
        for path, code in statuses:
            codes.add(code)
        b1 = await counts(bid)
        state = {"profile_rev_changed": await prev_of(bid) != rev0, **{k: b1[k] - b0[k] for k in b0}}
        budgets.reset()  # positive control: the same queries see an unrestricted member's real writes
        u0 = await counts(uid)
        ctrl_status = [(await c.post(BL, headers=u, json={"handle": xh})).status_code,
                       (await c.post(UP, headers=u, json={"purpose": "avatar", "content_type": "image/jpeg",
                                                         "size": 1000})).status_code,
                       (await c.post(MU, headers=u, json={"handle": xh, "duration": "8h",
                                                         "scope": "person"})).status_code]
        u1 = await counts(uid)
        ctrl = {"status": ctrl_status, **{k: u1[k] - u0[k] for k in ("blocks", "mutes", "uploads")}}
        proof = {"relationships": sorted(set(await rel.list_collection_names()) & {rstore.BLOCKS, rstore.MUTES}),
                 "storage": sorted(set(await sto.list_collection_names()) & {uploads.ASSETS}),
                 "safety": sorted(set(await d.list_collection_names()) & {cases.CASES})}
        trust.meter(True)  # Q-5: an unrestricted member's warm writes
        for i in range(200):
            budgets.reset()
            rev = (await c.get(ME, headers=u)).json()["profile_rev"]
            await c.patch(ME, headers=u, json={"expected_rev": rev, "fields": {"headline": {"value": f"h{i % 7}"}}})
        ms = sorted(t * 1000 for t in trust.TIMINGS)
        trust.meter(False)
        return {"attempts": len(statuses), "succeeded": sum(1 for _, s in statuses if s < 400),
                "status_codes": sorted(codes), "non403": sorted({p for p, s in statuses if s != 403}), "paths": sorted({p for p, _ in statuses}), "state": state,
                "q5_checks": len(ms), "q5_p95_ms": round(ms[int(len(ms) * 0.95) - 1], 3),
                "q5_median_ms": round(statistics.median(ms), 3), "collections_queried": proof, "ctrl": ctrl}

    out = run(go)
    _measure("q1_q5", out)
    assert out["attempts"] == 200 and out["succeeded"] == 0 and out["status_codes"] == [403]
    assert len(out["paths"]) == 9
    assert out["state"] == {"profile_rev_changed": False, "blocks": 0, "mutes": 0, "uploads": 0, "appeals": 0}
    assert out["collections_queried"] == {"relationships": ["relationships_blocks", "relationships_mutes"],
                                          "storage": ["storage_assets"], "safety": ["safety_cases"]}
    assert out["ctrl"] == {"status": [200, 201, 200], "blocks": 1, "mutes": 1, "uploads": 1}, out["ctrl"]
    assert out["q5_checks"] >= 200 and out["q5_p95_ms"] < 20


# ---------------------------------------------------------------- JRN-131 · race, lift, appeal reversal; Q-2
def test_jrn131_race_one_409_lift_logged_appeal_reverse_lifts_and_q2_shared_ip(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        b, bid, _, _ = await member(c, sink, "t21r1b@example.com", "Bilal")
        m1, m1id, _, _ = await member(c, sink, "t21r1m@example.com", "Mod")
        m2, m2id, _, _ = await member(c, sink, "t21r2m@example.com", "Moe")
        ld, ldid, _, _ = await member(c, sink, "t21r1l@example.com", "Lead")
        o, oid, _, _ = await member(c, sink, "t21r1o@example.com", "Otto")
        world(bid, m1id, m2id, ldid, oid)
        for acc in (m1id, m2id, oid):
            await make_staff(d, acc, role="moderator", lanes=LANES_A)
        await make_staff(d, ldid, role="lead", lanes=LANES_A)
        c1, c2 = await fake_case(d, bid, m1id), await fake_case(d, bid, m2id)
        r1, r2 = await asyncio.gather(restrict(c, m1, c1, bid, ["profile.edit"]), restrict(c, m2, c2, bid, ["profile.edit"]))
        won = r1 if r1.status_code == 200 else r2
        lost = r2 if won is r1 else r1
        did = won.json()["decision_id"]
        rows = await d[trust.RESTRICTIONS].count_documents({"account": bid})
        not_lead = await c.post(f"{S}/restrictions/{did}/lift", headers=m1, json={"reason_code": "no_violation"})
        lift = await c.post(f"{S}/restrictions/{did}/lift", headers=ld, json={"reason_code": "no_violation"})
        again = await c.post(f"{S}/restrictions/{did}/lift", headers=ld, json={"reason_code": "no_violation"})
        log = await d[actions.DECISIONS].count_documents({"action": "lift_restriction", "restriction": did})
        rev = await prev_of(bid)
        edit = await c.patch(ME, headers=b, json={"expected_rev": rev, "fields": {"headline": {"value": "z"}}})
        # appeal the T20 way: a fresh restriction, appealed and reversed by another moderator -> lifted
        c3 = await fake_case(d, bid, m1id)
        r3 = await restrict(c, m1, c3, bid, ["safety.appeal", "profile.edit"])
        d3 = r3.json()["decision_id"]
        ap = await appeal(c, b, d3)  # a restriction on safety.appeal never blocks appealing the restriction itself
        aid = ap.json()["appeal_id"]
        cl = await claim_appeal(c, o, aid)
        dec = await decide(c, o, aid, "reverse", cl["rev"] if isinstance(cl, dict) and "rev" in cl else
                           (await d[cases.CASES].find_one({"_id": aid}))["rev"])
        v3 = await trust.view(d3)
        # Q-2: 200 accounts sign in from one IP within 10 minutes
        t0, refused = time.monotonic(), 0
        for i in range(200):
            try:
                await signed_in(c, sink, f"t21q2-{i}@example.com", ip="203.0.113.7")
            except (AssertionError, KeyError):
                refused += 1
        took = time.monotonic() - t0
        sig = await d[trust.SIGNALS].count_documents({})
        return {"race": sorted([r1.status_code, r2.status_code]), "lost_code": lost.json().get("code"),
                "restriction_rows": rows, "not_lead": not_lead.status_code, "lift": lift.status_code,
                "lift_body": {k: lift.json().get(k) for k in ("state",)}, "lift_again": again.status_code,
                "lift_log_rows": log, "edit_after_lift": edit.status_code, "appeal": ap.status_code,
                "reverse": [dec.status_code, dec.json().get("effect")], "after_reverse": v3["state"],
                "q2": {"accounts": 200, "refused": refused, "seconds": round(took, 1), "signals": sig}}

    out = run(go)
    _measure("jrn131_q2", out)
    assert out["race"] == [200, 409] and out["lost_code"] == "case_changed" and out["restriction_rows"] == 1
    assert out["not_lead"] == 403 and out["lift"] == 200 and out["lift_body"] == {"state": "lifted"}
    assert out["lift_again"] == 409 and out["lift_log_rows"] == 1 and out["edit_after_lift"] == 200
    assert out["appeal"] == 201 and out["reverse"] == [200, "lifted"] and out["after_reverse"] == "lifted"
    assert out["q2"]["refused"] == 0 and out["q2"]["seconds"] < 600 and out["q2"]["signals"] == 0


# ---------------------------------------------------------------- JRN-132 · 30 blocks in 24 h -> 1 signal, 1 S2 case
def test_jrn132_thirty_blocks_received_one_signal_one_s2_case_no_restriction(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        _, bid, bh, _ = await member(c, sink, "t21s1b@example.com", "Bilal")
        world(bid)
        for i in range(30):
            budgets.reset()
            a = await signed_in(c, sink, f"t21s1-{i}@example.com")
            r = await c.post(BL, headers=a, json={"handle": bh})
            assert r.status_code == 200, r.text
        sig = [x async for x in d[trust.SIGNALS].find({"account": bid})]
        sc = [x async for x in d[cases.CASES].find({"kind": "signal", "subject": bid})]
        return {"signal_rows": len(sig), "count": sig[0]["count"] if sig else 0, "kind": sig[0]["kind"] if sig else None,
                "ids_only": sorted(sig[0]) if sig else [], "s2_cases": len(sc),
                "severity": sc[0]["severity"] if sc else None, "open": sc[0]["open"] if sc else None,
                "restrictions": await d[trust.RESTRICTIONS].count_documents({"account": bid}),
                "check": await trust.check(bid, "profile.edit")}

    out = run(go)
    _measure("jrn132", out)
    assert out["signal_rows"] == 1 and out["count"] == 30 and out["kind"] == "blocks_received"
    assert out["ids_only"] == ["_id", "account", "case_id", "count", "first_at", "hits", "kind", "last_at"]
    assert out["s2_cases"] == 1 and out["severity"] == "S2" and out["open"] is True
    assert out["restrictions"] == 0 and out["check"] is None


# ---------------------------------------------------------------- Q-6 · kill at every write point, 20 x, + SIGKILL
class Killed(Exception):
    pass


_KILL = """
import asyncio, os, signal, sys
sys.path.insert(0, {backend!r})
from modules.identity import routes as ir
from modules.safety import actions, staff
async def go():
    d = ir.db()
    g = await staff.live_grant(d, {mid!r})
    def die():
        os.kill(os.getpid(), signal.SIGKILL)
    await actions.apply(d, g, {cid!r}, {body!r}, {key!r}, {{{point!r}: die}})
asyncio.run(go())
"""


def test_q6_restrict_account_kill_at_every_point_20x_and_a_real_sigkill_no_duplicates(st):  # noqa: F811
    _db, sink, _fake = st
    points = ("prepared", "locked", "effect", "committed", "reviewed")

    async def go(c):
        d = identity_routes.db()
        _, mid, _, _ = await member(c, sink, "t21k1m@example.com", "Mod")
        world(mid)
        await make_staff(d, mid, role="moderator", lanes=LANES_A)
        grant = await staff.live_grant(d, mid)
        bad, rounds, kills, sig = [], 0, 0, []

        async def check_round(cid, bid, did):
            D = await d[actions.DECISIONS].find_one({"_id": did}) or {}
            case = await d[cases.CASES].find_one({"_id": cid})
            n = await d[trust.RESTRICTIONS].count_documents({"account": bid})
            head = await d[trust.HEADS].find_one({"_id": bid}) or {}
            ok = (D.get("state") == "applied" and n == 1 and not case["open"] and head.get("decision") == did) or \
                 (D.get("state") == "aborted" and n == 0 and case["open"])
            if not ok:
                bad.append({"state": D.get("state"), "rows": n, "open": case["open"], "head": head.get("decision") == did})

        for point in points:
            for i in range(21):
                budgets.reset()
                _, bid, _, _ = await member(c, sink, f"t21k-{point}-{i}@example.com", "Bilal")
                world(mid, bid)
                cid = await fake_case(d, bid, mid)
                body = {"action": "restrict_account", "reason_code": "harassment", "expected_rev": 1,
                        "expected_profile_rev": await prev_of(bid), "capabilities": ["profile.edit"], "duration": "24h"}
                key = f"q6-{point}-{i}-{time.time_ns()}"
                did = actions.decision_id(cid, 1, mid, key)
                if i < 20:
                    def boom(p=point):
                        raise Killed(p)
                    try:
                        await actions.apply(d, grant, cid, body, key, {point: boom})
                    except Killed:
                        kills += 1
                else:  # one real SIGKILL per point, in a child process on the same database
                    p = subprocess.run([sys.executable, "-c", _KILL.format(backend=str(BACKEND), mid=mid, cid=cid,
                                                                           body=body, key=key, point=point)],
                                       cwd=BACKEND, env={**os.environ, "DB_NAME": d.name}, capture_output=True,
                                       text=True, timeout=120)
                    sig.append(p.returncode)
                if i % 2:
                    try:
                        await actions.apply(d, grant, cid, body, key)  # the same request again resumes
                    except actions.Refused:
                        pass
                else:
                    await actions.reconcile_once(d, "test", older_than=timedelta(0))
                await check_round(cid, bid, did)
                rounds += 1
        return {"rounds": rounds, "kills": kills, "sigkill_rc": sig, "violations": bad}

    out = run(go)
    _measure("q6", out)
    assert out["rounds"] == 105 and out["kills"] == 100
    assert out["sigkill_rc"] == [-signal.SIGKILL] * 5 and out["violations"] == []
