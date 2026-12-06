"""Tribe 20 P2a2-2 · CS-137: independent appeal review and the appeal decision (REQ-170-REQ-173; JRN-120, JRN-121;
Q-5, Q-7 legal; D-90), crash-safe. One event loop and one Mongo client per test."""
import asyncio
import itertools
import json
import os
import subprocess
import sys
import time
from datetime import timedelta
from pathlib import Path

from modules.identity import routes as identity_routes
from modules.platform_api import budgets
from modules.platform_flags.guard import problem_404
from modules.platform_storage import disposition, uploads
from modules.profile import store as profiles
from modules.safety import actions, appeals, cases, policy
from modules.safety import appeal_decisions as ad
from tests.test_t18_p1_blocks import CARD
from tests.test_t19_p1a_reports import _post
from tests.test_t19_p3a1_staff import (  # noqa: F401
    S,
    _bytes,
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
from tests.test_t20_p2a21_appeals import LANES_A, _k, appeal, run

MEASURE = Path("/app/docs/evidence/tribe/phase-020/P2a2-2/measure.json")
BACKEND = Path(__file__).resolve().parents[1]
N = 200
_n = itertools.count()


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


async def decide(c, auth, aid, decision, rev, key=None, code="no_violation"):
    return await c.post(f"{S}/appeals/{aid}/decisions", headers={**auth, **(key or _k("dec"))},
                        json={"decision": decision, "reason_code": code, "expected_rev": rev})


async def claim_appeal(c, auth, aid):
    """Claim next until this appeal comes up (other open appeals are released and set aside)."""
    for _ in range(50):
        cl = (await c.post(f"{S}/claims", headers=auth)).json()["claim"]
        if cl is None or cl["case_id"] == aid:
            return cl
        await c.delete(f"{S}/claims/{cl['case_id']}", headers=auth)
        await identity_routes.db()[cases.CASES].update_one({"_id": cl["case_id"]},
                                                          {"$set": {"open": False, "state": "test_reset"}})
    return None


async def restrict(c, d, mod, mid, sub, action, **kw):
    """A real restrictive decision by `mod` on a claimed case about `sub`; returns (case, decision)."""
    cid = await fake_case(d, sub, mid)
    r = await act(c, mod, cid, action, 1, await prev_of(sub), **kw)
    assert r.status_code == 200, r.text
    return cid, r.json()["decision_id"]


# ---------------------------------------------------------------- JRN-120 · independence, reverse hide
def test_jrn120_decider_gets_nothing_another_moderator_reverses_and_b_sees_reversed(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        r, rid, rh, _ = await member(c, sink, "t20d2r@example.com", "Rita")
        b, bid, bh, _ = await member(c, sink, "t20d2b@example.com", "Bilal")
        m, mid, _, _ = await member(c, sink, "t20d2m@example.com", "Mod")
        o, oid, _, _ = await member(c, sink, "t20d2o@example.com", "Omar")
        world(rid, bid, mid, oid)
        await make_staff(d, mid, lanes=LANES_A)
        await make_staff(d, oid, lanes=LANES_A)
        await _post(c, r, bh, category="harassment", note="reporter note")
        await triage(d)
        cl = (await c.post(f"{S}/claims", headers=m)).json()["claim"]
        orig = cl["case_id"]
        res = await act(c, m, orig, "hide_profile", cl["rev"], await prev_of(bid))
        did = res.json()["decision_id"]
        assert (await c.get(CARD.format(bh), headers=r)).status_code == 404  # hidden
        aid = (await appeal(c, b, did, "Please look again")).json()["appeal_id"]

        assert (await c.post(f"{S}/claims", headers=m)).json()["claim"] is None  # the decider gets nothing
        got = await claim_appeal(c, o, aid)
        assert got and got["case_id"] == aid
        rd_ = await c.get(f"{S}/appeals/{aid}", headers=o)
        assert rd_.status_code == 200, rd_.text
        view = rd_.json()
        assert view["statement"] == "Please look again" and view["original"]["action"] == "hide_profile"
        assert view["original"]["decision_id"] == did and view["vocab"] == policy.appeal_vocab()
        assert view["evidence"]["reason_code"] == "harassment" and rid not in rd_.text and rh not in rd_.text
        assert await d["safety_access"].count_documents({"case_id": aid, "staff": oid, "read": "appeal"}) == 1
        key = _k("dec")
        dec = await decide(c, o, aid, "reverse", view["rev"], key=key)
        assert dec.status_code == 200, dec.text
        assert dec.json()["outcome"] == "reversed" and dec.json()["effect"] == "unhidden"
        again = await decide(c, o, aid, "reverse", view["rev"], key=key)
        assert again.json() == dec.json()  # the sealed first answer
        assert await d[actions.HIDDEN].find_one({"_id": bid}) is None
        assert (await c.get(CARD.format(bh), headers=r)).status_code == 200  # unhidden
        notice = (await c.get(f"{S}/notices/mine", headers=b)).json()["notices"][0]["appeal"]
        assert notice["status"] == "reversed" and notice["decided_at"] and notice["in_review_at"]
        log = await d[actions.DECISIONS].find({"kind": "appeal", "case_id": aid}).to_list(None)
        assert [(x["action"], x["state"], x["original_decision"]) for x in log] == [("reverse", "applied", did)]
        assert (await d[cases.CASES].find_one({"_id": orig}))["appeal_lock"] is None  # unlocked
        closed = await d[cases.CASES].find_one({"_id": aid})
        assert not closed["open"] and closed["appeal_outcome"] == "reversed"
        assert (await c.get(f"{S}/appeals/{aid}", headers=o)).status_code == 404  # closed: no claim, no read
        return True

    assert run(go)
    _measure("jrn120", {"pass": True})


# ---------------------------------------------------------------- JRN-121 · clear_fields before/after, avatar
def test_jrn121_clear_fields_restored_or_recorded_and_avatar_recorded_only(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        b, bid, _, asset = await member(c, sink, "t20d2jb@example.com", "Bilal")
        m, mid, _, _ = await member(c, sink, "t20d2jm@example.com", "Mod")
        o, oid, _, _ = await member(c, sink, "t20d2jo@example.com", "Omar")
        world(bid, mid, oid)
        await make_staff(d, mid, lanes=LANES_A)
        await make_staff(d, oid, lanes=LANES_A)

        async def set_headline(text):
            p = await profiles.get(profiles.db(), bid)
            f = {k: dict(v) for k, v in profiles._fields(p).items()}
            f["headline"]["value"] = text
            assert await profiles.commit(profiles.db(), bid, p["profile_rev"], p, f)

        async def reverse(did):
            aid = (await appeal(c, b, did)).json()["appeal_id"]
            assert (await claim_appeal(c, o, aid))["case_id"] == aid
            rev = (await c.get(f"{S}/appeals/{aid}", headers=o)).json()["rev"]
            r = await decide(c, o, aid, "reverse", rev)
            assert r.status_code == 200, r.text
            return r.json()

        out = {}
        # before B edits: the snapshot value comes back, in one profile write
        await set_headline("Original headline")
        _, d1 = await restrict(c, d, m, mid, bid, "clear_fields", fields=["headline"])
        before = await prev_of(bid)
        r1 = await reverse(d1)
        p = await profiles.get(profiles.db(), bid)
        out["before_edit"] = {"effect": r1["effect"], "headline": profiles._fields(p)["headline"]["value"],
                              "rev_step": p["profile_rev"] - before}
        assert out["before_edit"] == {"effect": "restored", "headline": "Original headline", "rev_step": 1}
        # after B edits: only recorded
        _, d2 = await restrict(c, d, m, mid, bid, "clear_fields", fields=["headline"])
        await set_headline("B's own new headline")
        before = await prev_of(bid)
        r2 = await reverse(d2)
        p = await profiles.get(profiles.db(), bid)
        out["after_edit"] = {"effect": r2["effect"], "headline": profiles._fields(p)["headline"]["value"],
                             "rev_step": p["profile_rev"] - before}
        assert out["after_edit"] == {"effect": "recorded", "headline": "B's own new headline", "rev_step": 0}
        # remove_avatar: recorded, nothing revived
        _, d3 = await restrict(c, d, m, mid, bid, "remove_avatar")
        before = await prev_of(bid)
        r3 = await reverse(d3)
        p = await profiles.get(profiles.db(), bid)
        a = await uploads.db()["storage_assets"].find_one({"_id": asset}, {"state": 1, "revoked_at": 1})
        out["avatar"] = {"effect": r3["effect"], "avatar": profiles._fields(p)["avatar"]["value"],
                         "rev_step": p["profile_rev"] - before, "asset_state": a.get("state")}
        assert out["avatar"]["effect"] == "recorded" and out["avatar"]["avatar"] is None and out["avatar"]["rev_step"] == 0
        assert a.get("state") != "ready" or a.get("revoked_at")
        # an uphold: status Upheld, nothing changes
        _, d4 = await restrict(c, d, m, mid, bid, "clear_fields", fields=["pronouns"])
        aid = (await appeal(c, b, d4)).json()["appeal_id"]
        await claim_appeal(c, o, aid)
        up = await decide(c, o, aid, "uphold", (await c.get(f"{S}/appeals/{aid}", headers=o)).json()["rev"])
        assert up.json()["outcome"] == "upheld" and up.json()["effect"] == "none"
        statuses = {n["decision_id"]: (n["appeal"] or {}).get("status")
                    for n in (await c.get(f"{S}/notices/mine", headers=b)).json()["notices"]}
        assert statuses == {d1: "reversed", d2: "reversed", d3: "reversed", d4: "upheld"}
        bad = await c.post(f"{S}/appeals/{aid}/decisions", headers={**o, **_k()},
                           json={"decision": "overturn", "reason_code": "spam", "expected_rev": 0})
        assert bad.status_code == 404 or bad.json()["code"] == "decision_unknown"
        return out

    _measure("jrn121", run(go))


# ---------------------------------------------------------------- Q-5 · 200 attempts by excluded staff
def test_q5_200_attempts_by_the_decider_or_anyone_who_acted_zero_succeed(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        b, bid, _, _ = await member(c, sink, "t20q5b@example.com", "Bilal")
        m, mid, _, _ = await member(c, sink, "t20q5m@example.com", "Mod")
        k, kid, _, _ = await member(c, sink, "t20q5k@example.com", "Kiran")
        lh, lid, _, _ = await member(c, sink, "t20q5l@example.com", "Lead")
        world(bid, mid, kid, lid)
        for s_, role in ((mid, "moderator"), (kid, "moderator"), (lid, "lead")):
            await make_staff(d, s_, role=role, lanes=LANES_A)
        cid, did = await restrict(c, d, m, mid, bid, "hide_profile")
        # Kiran read the original case, and the lead decided on it earlier (an escalation): both acted on it
        await d["safety_access"].insert_one({"_id": f"acc_q5{next(_n)}", "staff": kid, "case_id": cid,
                                             "at": cases.clock(), "read": "case"})
        await d[actions.DECISIONS].insert_one({"_id": f"dec_q5esc{next(_n)}", "state": "applied", "case_id": cid,
                                               "subject": bid, "action": "escalate", "reason_code": "other",
                                               "staff": lid, "at": cases.clock()})
        aid = (await appeal(c, b, did)).json()["appeal_id"]
        excluded = (await d[cases.CASES].find_one({"_id": aid}))["excluded_staff"]
        assert set(excluded) == {mid, kid, lid}
        who = [(m, mid), (k, kid), (lh, lid)]
        tries = {"claim": 0, "read": 0, "evidence": 0, "decide": 0, "renew": 0}
        ok, not_canonical = 0, 0
        canon = {}
        for i in range(N):
            budgets.reset()
            auth, sid = who[i % 3]
            kind = list(tries)[i % 5]
            tries[kind] += 1
            if kind != "claim" and i % 2:  # half the time even with a live claim forced onto the case
                await d[cases.CASES].update_one({"_id": aid}, {"$set": {"claim": {
                    "by": sid, "fence": 1, "until": cases.clock() + timedelta(minutes=5)}}})
            if kind == "claim":
                await d[cases.CASES].update_one({"_id": aid}, {"$set": {"claim": None}})
                got = (await c.post(f"{S}/claims", headers=auth)).json()["claim"]
                ok += bool(got and got["case_id"] == aid)
                continue
            if kind == "read":
                r = await c.get(f"{S}/appeals/{aid}", headers=auth)
            elif kind == "evidence":
                r = await c.post(f"{S}/cases/{aid}/evidence", headers=auth, json={"purpose": "appeal_review"})
            elif kind == "renew":
                r = await c.post(f"{S}/claims/{aid}/renew", headers=auth)
            else:
                r = await decide(c, auth, aid, "reverse", (await d[cases.CASES].find_one({"_id": aid}))["rev"])
            ok += r.status_code < 400
            path = r.request.url.path
            canon.setdefault(path, _bytes(problem_404(path)))
            not_canonical += r.status_code != 404 or _bytes(r) != canon[path]
        await d[cases.CASES].update_one({"_id": aid}, {"$set": {"claim": None}})
        case = await d[cases.CASES].find_one({"_id": aid})
        reads = await d["safety_access"].count_documents({"case_id": aid})
        applied = await d[actions.DECISIONS].count_documents({"kind": "appeal", "case_id": aid})
        return {"attempts": N, "by_kind": tries, "succeeded": ok, "not_canonical_404": not_canonical,
                "appeal_still_open": case["open"], "access_rows_on_appeal": reads, "appeal_decisions": applied,
                "hidden_still": await d[actions.HIDDEN].find_one({"_id": bid}) is not None}

    out = run(go)
    _measure("q5", out)
    assert out["succeeded"] == 0 and out["not_canonical_404"] == 0, out
    assert out["appeal_still_open"] and out["access_rows_on_appeal"] == 0 and out["appeal_decisions"] == 0
    assert out["hidden_still"]


# ---------------------------------------------------------------- Q-7 (legal) · REQ-172
def test_q7_reversal_under_a_legal_hold_or_instruction_is_refused_and_goes_to_a_lead(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        b, bid, _, _ = await member(c, sink, "t20q7b@example.com", "Bilal")
        m, mid, _, _ = await member(c, sink, "t20q7m@example.com", "Mod")
        o, oid, _, _ = await member(c, sink, "t20q7o@example.com", "Omar")
        lh, lid, _, _ = await member(c, sink, "t20q7l@example.com", "Lead")
        world(bid, mid, oid, lid)
        await make_staff(d, mid, lanes=LANES_A)
        await make_staff(d, oid, lanes=LANES_A)
        await make_staff(d, lid, role="lead", lanes=LANES_A)
        out = {}
        # a legal hold on the subject
        _, did = await restrict(c, d, m, mid, bid, "hide_profile")
        aid = (await appeal(c, b, did)).json()["appeal_id"]
        hid = await disposition.hold(uploads.db(), "owner", bid, "tests", "p2a2-2 legal hold")
        await claim_appeal(c, o, aid)
        r = await decide(c, o, aid, "reverse", (await c.get(f"{S}/appeals/{aid}", headers=o)).json()["rev"])
        case = await d[cases.CASES].find_one({"_id": aid})
        out["hold_moderator"] = {"status": r.status_code, "code": r.json().get("code"), "open": case["open"],
                                 "lead_only": case.get("lead_only"), "claim": case.get("claim"),
                                 "hidden": await d[actions.HIDDEN].find_one({"_id": bid}) is not None}
        assert out["hold_moderator"] == {"status": 409, "code": "restricted_by_policy", "open": True,
                                         "lead_only": True, "claim": None, "hidden": True}
        assert (await c.post(f"{S}/claims", headers=o)).json()["claim"] is None  # a moderator can't take it now
        assert (await c.get(f"{S}/appeals/{aid}", headers=o)).status_code == 404
        assert (await claim_appeal(c, lh, aid))["case_id"] == aid  # a lead can
        rev = (await c.get(f"{S}/appeals/{aid}", headers=lh)).json()["rev"]
        r2 = await decide(c, lh, aid, "reverse", rev)
        assert r2.status_code == 409 and r2.json()["code"] == "restricted_by_policy"
        out["hold_lead_reverse"] = r2.json()["code"]
        notice = (await c.get(f"{S}/notices/mine", headers=b)).json()["notices"][0]["appeal"]
        assert notice["status"] == "in_review"
        rev = (await c.get(f"{S}/appeals/{aid}", headers=lh)).json()["rev"]
        up = await decide(c, lh, aid, "uphold", rev, code="legal")
        assert up.status_code == 200 and up.json()["outcome"] == "upheld", up.text
        assert await d[actions.HIDDEN].find_one({"_id": bid}) is not None
        await disposition.release(uploads.db(), hid, "tests", "p2a2-2 done")
        # a legal instruction: the original decision's reason is `legal`
        await d[actions.HIDDEN].delete_many({"_id": bid})
        _, did2 = await restrict(c, d, m, mid, bid, "hide_profile", code="legal")
        aid2 = (await appeal(c, b, did2)).json()["appeal_id"]
        await claim_appeal(c, lh, aid2)
        r3 = await decide(c, lh, aid2, "reverse", (await c.get(f"{S}/appeals/{aid2}", headers=lh)).json()["rev"])
        out["instruction_lead_reverse"] = {"status": r3.status_code, "code": r3.json().get("code"),
                                           "hidden": await d[actions.HIDDEN].find_one({"_id": bid}) is not None}
        assert out["instruction_lead_reverse"] == {"status": 409, "code": "restricted_by_policy", "hidden": True}
        out["legal_restrictions_lifted"] = 0
        return out

    _measure("q7_legal", run(go))


# ---------------------------------------------------------------- crash safety
PLANS = ("unhide", "restore", "record", "uphold")


async def _setup(d, plan, sub, reviewer, before_headline):
    """An original applied decision, its locked case and a claimed appeal, inserted as the routes leave them."""
    n, now = next(_n), cases.clock()
    cid, did = f"case_k{n:06d}", f"dec_k{n:028d}"
    action = {"unhide": "hide_profile", "restore": "clear_fields", "record": "remove_avatar",
              "uphold": "hide_profile"}[plan]
    rev = (await profiles.get(profiles.db(), sub))["profile_rev"]
    aid = appeals.appeal_id(did)
    await d[cases.CASES].insert_one({"_id": cid, "kind": "report", "schema_v": 1, "subject": sub, "open": False,
                                     "state": "closed", "severity": "S2", "due_at": now, "rev": 2, "links": {},
                                     "created_at": now, "decision_id": did, "appeal_lock": aid})
    await d[actions.DECISIONS].insert_one({
        "_id": did, "state": "applied", "case_id": cid, "subject": sub, "action": action,
        "reason_code": "harassment", "staff": "acc_orig", "at": now, "profile_rev_after": rev,
        **({"fields": ["headline"], "cleared": {"headline": before_headline}} if action == "clear_fields" else {}),
        "evidence": {"fields": {}, "avatar": None, "reason_code": "harassment", "at": now}})
    if action == "hide_profile":
        await d[actions.HIDDEN].update_one({"_id": sub}, {"$set": {"at": now, "decision": did}}, upsert=True)
    await d[cases.CASES].insert_one({"_id": aid, "kind": "appeal", "schema_v": 1, "subject": sub, "open": True,
                                     "state": "open", "severity": "A", "due_at": now + timedelta(days=7), "rev": 0,
                                     "decision_id": did, "original_case_id": cid, "statement": "", "keys": [],
                                     "excluded_staff": ["acc_orig"], "received_at": now, "first_received_at": now,
                                     "created_at": now, "policy": policy.VERSION,
                                     "claim": {"by": reviewer, "fence": 1, "until": now + timedelta(minutes=15)}})
    return aid, did, cid, rev


def _body(plan):
    return {"decision": "uphold" if plan == "uphold" else "reverse", "reason_code": "no_violation", "expected_rev": 0}


async def _check(d, aid, adid, cid, plan, sub, rev, headline):
    bad = []
    case = await d[cases.CASES].find_one({"_id": aid})
    dec = await d[actions.DECISIONS].find_one({"_id": adid}) or {}
    p = await profiles.get(profiles.db(), sub)
    hidden = await d[actions.HIDDEN].find_one({"_id": sub}) is not None
    lock = (await d[cases.CASES].find_one({"_id": cid}))["appeal_lock"]
    if case.get("acting"):
        bad.append("lock_left")
    if dec.get("state") not in ("applied", "aborted", None):
        bad.append(f"state:{dec.get('state')}")
    if not case["open"] and (dec.get("state") != "applied" or case.get("appeal_decision_id") != adid):
        bad.append("closed_without_applied")
    applied = dec.get("state") == "applied"
    if applied and case["open"]:
        bad.append("applied_but_open")
    if applied and lock is not None:
        bad.append("still_locked")
    if not applied and lock is None:
        bad.append("unlocked_without_decision")
    step = p["profile_rev"] - rev
    if plan == "restore":
        h = profiles._fields(p)["headline"]["value"]
        if applied and (step != 1 or h != headline):
            bad.append(f"restore_effect:{step}")  # missing (0) or duplicated (2)
        if not applied and step != 0:
            bad.append("effect_without_applied")
    elif step != 0:
        bad.append(f"profile_changed:{step}")
    if plan == "unhide" and applied == hidden:
        bad.append("hide_state")
    if plan == "uphold" and not hidden:
        bad.append("uphold_unhid")
    if await d[actions.DECISIONS].count_documents({"kind": "appeal", "case_id": aid, "state": "applied"}) > 1:
        bad.append("applied_twice")
    return bad


async def _prep_subject(sub, plan):
    if plan == "restore":  # the cleared state the original decision left
        p = await profiles.get(profiles.db(), sub)
        f = {k: dict(v) for k, v in profiles._fields(p).items()}
        f["headline"]["value"] = None
        assert await profiles.commit(profiles.db(), sub, p["profile_rev"], p, f)


class Killed(Exception):
    pass


def test_kill_at_every_appeal_write_point_20_times_then_resume_or_reconcile(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        _, rid, _, _ = await member(c, sink, "t20d2kr@example.com", "Rev")
        subs = {}
        for plan in PLANS:
            _, subs[plan], _, _ = await member(c, sink, f"t20d2k{plan}@example.com", "Sub")
        world(rid, *subs.values())
        await make_staff(d, rid, lanes=LANES_A)
        staff_ = {"_id": rid, "role": "moderator", "scope": "platform"}
        kills, viol, outcome = {}, {}, {}
        for point in ad.CRASH_POINTS:
            kills[point], viol[point] = 0, []
            for i in range(20):
                plan = PLANS[i % 4]
                sub = subs[plan]
                await _prep_subject(sub, plan)
                headline = f"headline {point} {i}"
                aid, _did, cid, rev = await _setup(d, plan, sub, rid, headline)
                key = f"akill-{point}-{i}-{time.time_ns()}"
                adid = ad.decision_id(aid, 0, rid, key)

                def boom(p=point):
                    raise Killed(p)
                try:
                    await ad.decide(d, staff_, aid, _body(plan), key, {point: boom})
                except Killed:
                    kills[point] += 1
                if i % 2:
                    try:
                        await ad.decide(d, staff_, aid, _body(plan), key)
                    except actions.Refused:
                        pass
                else:
                    await actions.reconcile_once(d, "test", older_than=timedelta(0))
                again = await actions.reconcile_once(d, "test", older_than=timedelta(0))
                if again:
                    viol[point].append(f"second_pass:{again}")
                s_ = (await d[actions.DECISIONS].find_one({"_id": adid}) or {}).get("state") or "none"
                outcome[s_] = outcome.get(s_, 0) + 1
                viol[point] += await _check(d, aid, adid, cid, plan, sub, rev, headline)
        closed_no_applied = 0
        async for a in d[cases.CASES].find({"kind": "appeal", "open": False}):
            dec = await d[actions.DECISIONS].find_one({"_id": a.get("appeal_decision_id")}) or {}
            closed_no_applied += dec.get("state") != "applied"
        prepared = await d[actions.DECISIONS].count_documents({"state": "prepared"})
        return kills, viol, outcome, closed_no_applied, prepared

    kills, viol, outcome, closed_no_applied, prepared = run(go)
    _measure("kills", {"kills_per_point": kills, "outcomes": outcome, "closed_without_applied": closed_no_applied,
                       "violations": sum(len(v) for v in viol.values()), "prepared_left": prepared})
    assert all(v == 20 for v in kills.values()), kills
    assert all(not v for v in viol.values()), json.dumps({k: v[:4] for k, v in viol.items() if v})
    assert closed_no_applied == 0 and prepared == 0


def test_real_sigkill_at_every_appeal_write_point_then_reconcile(st):  # noqa: F811
    db, sink, _fake = st
    env = {**os.environ, **{k: db.name for k in ("DB_NAME", "IDENTITY_DB_NAME", "PROFILE_DB_NAME",
                                                 "STORAGE_DB_NAME")}}

    async def go(c):
        d = identity_routes.db()
        _, rid, _, _ = await member(c, sink, "t20d2sr@example.com", "Rev")
        _, sub, _, _ = await member(c, sink, "t20d2ss@example.com", "Sub")
        world(rid, sub)
        await make_staff(d, rid, lanes=LANES_A)
        out = {}
        for i, point in enumerate(ad.CRASH_POINTS):
            plan = ("restore", "unhide")[i % 2]
            await _prep_subject(sub, plan)
            headline = f"sigkill {point}"
            aid, _did, cid, rev = await _setup(d, plan, sub, rid, headline)
            key = f"asig-{point}-{time.time_ns()}"
            p = await asyncio.to_thread(subprocess.run, [
                sys.executable, "-m", "modules.safety.actions", "--db", db.name, "--appeal", "--case", aid,
                "--staff", rid, "--role", "moderator", "--key", key, "--body", json.dumps(_body(plan)),
                "--crash-at", point], cwd=BACKEND, capture_output=True, text=True, timeout=120, env=env)
            adid = ad.decision_id(aid, 0, rid, key)
            mid_state = (await d[actions.DECISIONS].find_one({"_id": adid}) or {}).get("state")
            r = await actions.reconcile_once(d, "test", older_than=timedelta(0))
            bad = await _check(d, aid, adid, cid, plan, sub, rev, headline)
            out[point] = {"plan": plan, "rc": p.returncode, "state_after_kill": mid_state, "reconciled": r,
                          "final": (await d[actions.DECISIONS].find_one({"_id": adid}) or {}).get("state"),
                          "bad": bad, "err": p.stderr[-300:] if p.returncode != -9 else ""}
        return out

    out = run(go)
    _measure("sigkill", {k: {kk: vv for kk, vv in v.items() if kk != "err"} for k, v in out.items()})
    assert all(v["rc"] == -9 and not v["bad"] and v["final"] in ("applied", "aborted") for v in out.values()), out
