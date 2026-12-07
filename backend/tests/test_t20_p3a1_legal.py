"""Tribe 20 P3a-1 · CS-138: the legal instruction channel (REQ-176, REQ-177, REQ-179-REQ-181; JRN-123, JRN-125;
Q-7; D-86, D-92). Synthetic legal cases only. One event loop and one Mongo client per test."""
import importlib.util
import json
import logging
import subprocess
import sys
import time
from datetime import timedelta
from pathlib import Path

from modules.identity import routes as identity_routes
from modules.platform_api import budgets
from modules.platform_events.relay import subscribers
from modules.platform_evidence.history import HISTORY_BASE
from modules.platform_storage import reads, uploads
from modules.profile import store as profiles
from modules.safety import actions, cases, legal, policy, staff
from modules.safety import ops as safety_ops
from tests.test_t18_p1_blocks import CARD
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
from tests.test_t20_p2a21_appeals import LANES_A, appeal, run
from tests.test_t20_p2a22_decisions import claim_appeal, decide, restrict

MEASURE = Path("/app/docs/evidence/tribe/phase-020/P3a-1/measure.json")
BACKEND = Path(__file__).resolve().parents[1]
REF = "SYNTHETIC-COURT-REF-7Q4Z-do-not-leak"
RECEIVED = "2026-12-05T15:30:00+05:30"  # 10:00 UTC


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


async def legal_lead(d, acc):
    return await safety_ops.run(d, "staff", "tests", "p3a-1 legal grant", sub="grant", account=acc, role="lead",
                                lanes=LANES_A, legal=True)


async def intake(d, operator, handle, instruction="restrict", **over):
    args = {"authority": "court", "reference": REF, "received_at": RECEIVED, "verification": "court_portal",
            "verifier": operator, "instruction": instruction, "handle": handle, **over}
    return await safety_ops.run(d, "legal", operator, "court instruction intake", sub="intake", intake=args)


async def audits(d, kind):
    return await d["identity_audit"].count_documents({"action": kind})


async def refused(coro) -> bool:
    try:
        await coro
    except safety_ops.Refused:
        return True
    return False


# ---------------------------------------------------------------- JRN-123
def test_jrn123_intake_is_lane_l_due_in_3h_ist_shown_member_and_non_legal_refused(st, caplog):  # noqa: F811
    _db, sink, _fake = st
    caplog.set_level(logging.INFO)

    async def go(c):
        d = identity_routes.db()
        b, bid, bh, _ = await member(c, sink, "t20l1b@example.com", "Bilal")
        lh, lid, _, _ = await member(c, sink, "t20l1l@example.com", "Legal")
        n, nid, _, _ = await member(c, sink, "t20l1n@example.com", "Lead")
        _, mid, _, _ = await member(c, sink, "t20l1m@example.com", "Member")
        world(bid, lid, nid, mid)
        await legal_lead(d, lid)
        await make_staff(d, nid, role="lead", lanes=LANES_A)
        assert await refused(safety_ops.run(d, "staff", "tests", "p3a-1 legal grant", sub="grant", account=mid,
                                            role="moderator", lanes=["L"], legal=True))  # lead only
        before = await audits(d, "safety_ops:legal_intake")
        tries = {"member": await refused(intake(d, mid, bh)), "non_legal_lead": await refused(intake(d, nid, bh)),
                 "non_legal_verifier": await refused(intake(d, lid, bh, verifier=nid)),
                 "long_reference": await refused(intake(d, lid, bh, reference="x" * 121)),
                 "no_offset": await refused(intake(d, lid, bh, received_at="2026-12-05T10:00:00")),
                 "bad_verification": await refused(intake(d, lid, bh, verification="phone_call")),
                 "member_report_legal_order": (await _post(c, b, bh, category="legal_order")).status_code == 422}
        out = await intake(d, lid, bh)
        rows = await audits(d, "safety_ops:legal_intake") - before
        case = await d[cases.CASES].find_one({"_id": out["case_id"]})
        due = cases._utc(case["due_at"]).isoformat()
        assert all(tries.values()), tries
        assert rows == 1 and case["kind"] == "legal" and case["severity"] == "L"
        assert due == "2026-12-05T13:00:00+00:00" and out["due_at_ist"] == "2026-12-05 18:30 IST"
        assert cases._utc(case["legal"]["received_at"]).isoformat() == "2026-12-05T10:00:00+00:00"
        assert await d[cases.CASES].count_documents({"kind": "legal"}) == 1
        assert REF not in json.dumps(out, default=str)
        # claim and read: the legal lead only, purpose legal; the reference only in legal evidence
        assert (await c.post(f"{S}/claims", headers=n)).json()["claim"] is None  # a non-legal lead never gets it
        cl = (await c.post(f"{S}/claims", headers=lh)).json()["claim"]
        assert cl["case_id"] == out["case_id"] and cl["severity"] == "L"
        rd_ = await c.get(f"{S}/cases/{out['case_id']}", headers=lh)
        assert rd_.status_code == 200, rd_.text
        assert rd_.json()["due_at_ist"] == "2026-12-05 18:30 IST" and rd_.json()["legal"]["received_at_ist"] == \
            "2026-12-05 15:30 IST" and REF not in rd_.text
        ev = await c.post(f"{S}/cases/{out['case_id']}/evidence", headers=lh, json={"purpose": "legal"})
        assert ev.status_code == 200 and ev.json()["instruction"]["reference"] == REF
        assert (await c.post(f"{S}/cases/{out['case_id']}/evidence", headers=lh, json={"purpose": "review"})).status_code == 404
        await d[cases.CASES].update_one({"_id": out["case_id"]}, {"$set": {"claim.by": nid}})
        for p in ("legal", "review"):
            assert (await c.post(f"{S}/cases/{out['case_id']}/evidence", headers=n, json={"purpose": p})).status_code == 404
        assert (await c.get(f"{S}/cases/{out['case_id']}", headers=n)).status_code == 404
        return {"refusals": tries, "audit_rows": rows, "due_at_utc": due, "due_at_ist": out["due_at_ist"]}

    out = run(go)
    out["reference_in_logs"] = caplog.text.count(REF)
    _measure("jrn123", out)
    assert out["reference_in_logs"] == 0


# ---------------------------------------------------------------- JRN-125 · Q-7
def _t19c1_restricted():
    """T19-C1's own `_restricted` (the released code a rollback would run), loaded from git and reading today's
    state."""
    src = subprocess.run(["git", "show", f"{HISTORY_BASE}:backend/modules/safety/actions.py"], cwd=BACKEND, capture_output=True,
                         text=True, check=True).stdout
    path = Path("/tmp/t19c1_safety_actions.py")
    path.write_text(src)
    spec = importlib.util.spec_from_file_location("modules.safety.t19c1_actions", path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


def test_jrn125_q7_nothing_lifts_a_legal_restrict_until_legal_release(st, caplog):  # noqa: F811
    _db, sink, _fake = st
    caplog.set_level(logging.INFO)

    async def go(c):
        d = identity_routes.db()
        r, rid, _, _ = await member(c, sink, "t20l2r@example.com", "Rita")
        b, bid, bh, asset = await member(c, sink, "t20l2b@example.com", "Bilal")
        mo, moid, _, _ = await member(c, sink, "t20l2mo@example.com", "Mod")
        o, oid, _, _ = await member(c, sink, "t20l2o@example.com", "Omar")
        ld, ldid, _, _ = await member(c, sink, "t20l2ld@example.com", "Lead")
        lh, lid, _, _ = await member(c, sink, "t20l2l@example.com", "Legal")
        world(rid, bid, moid, oid, ldid, lid)
        await make_staff(d, moid, lanes=LANES_A)
        await make_staff(d, oid, lanes=LANES_A)
        await make_staff(d, ldid, role="lead", lanes=["S2"])
        await legal_lead(d, lid)
        _, d1 = await restrict(c, d, mo, moid, bid, "clear_fields", fields=["headline"])  # an earlier decision
        aid = (await appeal(c, b, d1)).json()["appeal_id"]
        out = await intake(d, lid, bh)
        cid = out["case_id"]
        cl = (await c.post(f"{S}/claims", headers=lh)).json()["claim"]
        assert cl["case_id"] == cid
        bad = await act(c, lh, cid, "remove_avatar", cl["rev"], await prev_of(bid), code="legal")
        assert bad.status_code == 422 and bad.json()["code"] == "action_not_instructed"
        res = await act(c, lh, cid, "hide_profile", cl["rev"], await prev_of(bid), code="legal")
        assert res.status_code == 200, res.text
        dec = await d[actions.DECISIONS].find_one({"_id": res.json()["decision_id"]})
        fresh = {"card": (await c.get(CARD.format(bh), headers=r)).status_code,
                 "decision_marks": bool(dec.get("fresh_denied_at") and dec.get("downstream_done_at"))}
        try:
            await reads.issue(uploads.db(), rid, asset)
            fresh["avatar"] = "issued"
        except uploads.Problem as e:
            fresh["avatar"] = f"refused:{e.status}"
        ev = await c.post(f"{S}/cases/{cid}/evidence", headers=ld, json={"purpose": "legal"})
        fresh["evidence_non_legal"] = ev.status_code
        hidden = lambda: d[actions.HIDDEN].find_one({"_id": bid})
        attempts = {}
        # 1 appeal reversal
        await claim_appeal(c, o, aid)
        rv = (await c.get(f"{S}/appeals/{aid}", headers=o)).json()["rev"]
        attempts["appeal_reversal"] = (await decide(c, o, aid, "reverse", rv)).json().get("code")
        # 2 unhide_profile by a lead
        fc = await fake_case(d, bid, ldid)
        await d[cases.CASES].update_one({"_id": fc}, {"$set": {"severity": "S2"}})
        attempts["unhide_profile"] = (await act(c, ld, fc, "unhide_profile", 1, await prev_of(bid))).json().get("code")
        # 3 a rollback to T19-C1: its own unhide check, reading today's state
        attempts["t19c1_rollback_restricted"] = await _t19c1_restricted()._restricted(bid)
        # 4 an event replay: nothing consumes the action event; a re-delivered report only opens a report case
        attempts["action_event_subscribers"] = subscribers("moderation.action_applied")
        await _post(c, r, bh, category="harassment")
        await triage(d)
        h = await hidden()
        lifted = int(h is None or not h.get("legal")) + int((await d[cases.CASES].find_one({"_id": aid}))["open"] is False)
        # release: a non-legal lead is refused (no audit), the legal lead releases (one audit row)
        a0 = await audits(d, "safety_ops:legal_release")
        non_legal = await refused(safety_ops.run(d, "legal", ldid, "court order lifted", sub="release", case=cid))
        rel = await safety_ops.run(d, "legal", lid, "court order lifted", sub="release", case=cid)
        rows = await audits(d, "safety_ops:legal_release") - a0
        again = await refused(safety_ops.run(d, "legal", lid, "court order lifted", sub="release", case=cid))
        fc2 = await fake_case(d, bid, ldid)
        un = await act(c, ld, fc2, "unhide_profile", 1, await prev_of(bid))
        leaks = {}  # the reference anywhere but the legal case's own `legal` field: events, audit, holds, logs
        for db_ in {d.name: d, uploads.db().name: uploads.db(), profiles.db().name: profiles.db()}.values():
            for name in await db_.list_collection_names():
                async for doc in db_[name].find({}):
                    if name == cases.CASES and doc.get("kind") == "legal":
                        doc = {k: v for k, v in doc.items() if k != "legal"}
                    if REF in json.dumps(doc, default=str):
                        leaks[name] = leaks.get(name, 0) + 1
        return {"reference_leaks": leaks, "fresh": fresh, "attempts": attempts, "lifted_before_release": lifted,
                "release": {"non_legal_refused": non_legal, "audit_rows": rows, "second_refused": again,
                            "hold_released": rel["hold_released"], "legal_basis_removed": rel["legal_basis_removed"]},
                "unhide_after_release": un.status_code, "hidden_after_unhide": await hidden() is not None}

    out = run(go)
    out["reference_in_logs"] = caplog.text.count(REF)
    _measure("jrn125_q7", out)
    assert out["fresh"] == {"card": 404, "decision_marks": True, "avatar": out["fresh"]["avatar"], "evidence_non_legal": 404}
    assert out["fresh"]["avatar"].startswith("refused")
    assert out["attempts"] == {"appeal_reversal": "restricted_by_policy", "unhide_profile": "restricted_by_policy",
                               "t19c1_rollback_restricted": True, "action_event_subscribers": []}
    assert out["lifted_before_release"] == 0
    assert out["release"] == {"non_legal_refused": True, "audit_rows": 1, "second_refused": True,
                              "hold_released": True, "legal_basis_removed": True}
    assert out["unhide_after_release"] == 200 and not out["hidden_after_unhide"]
    assert out["reference_in_logs"] == 0 and out["reference_leaks"] == {}
    assert REF not in MEASURE.read_text()


# ---------------------------------------------------------------- crash safety at the legal write points
class Killed(Exception):
    pass


def test_kill_at_every_legal_write_point_20_times_then_resume_or_reconcile(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        _, lid, _, _ = await member(c, sink, "t20l3l@example.com", "Legal")
        _, bid, _, _ = await member(c, sink, "t20l3b@example.com", "Bilal")
        world(lid, bid)
        await legal_lead(d, lid)
        grant = await staff.live_grant(d, lid)
        kills, viol, outcomes = {}, {}, {}
        for point in actions.LEGAL_CRASH_POINTS:
            kills[point], viol[point] = 0, []
            for i in range(20):
                budgets.reset()
                instr = ("restrict", "preserve")[i % 2]
                now = cases.clock()
                cid = f"case_lk{point}{i:02d}{time.time_ns() % 10**6}"
                await d[cases.CASES].insert_one({
                    "_id": cid, "kind": "legal", "schema_v": 1, "subject": bid, "open": True, "state": "open",
                    "severity": "L", "due_at": now + policy.LEGAL_CLOCK, "rev": 0, "report_count": 0, "links": {},
                    "created_at": now, "legal": {"authority": "court", "reference": REF, "received_at": now,
                                                 "verification": "court_portal", "verifier": lid, "instruction": instr,
                                                 "state": "received"},
                    "claim": {"by": lid, "fence": 1, "until": now + timedelta(minutes=15)}})
                body = {"action": policy.LEGAL_INSTRUCTIONS[instr], "reason_code": "legal", "expected_rev": 0,
                        "expected_profile_rev": await prev_of(bid)}
                key = f"lkill-{point}-{i}-{time.time_ns()}"
                did = actions.decision_id(cid, 0, lid, key)

                def boom(p=point):
                    raise Killed(p)
                try:
                    await actions.apply(d, grant, cid, body, key, {point: boom})
                except Killed:
                    kills[point] += 1
                if i % 2:
                    try:
                        await actions.apply(d, grant, cid, body, key)
                    except actions.Refused:
                        pass
                else:
                    await actions.reconcile_once(d, "test", older_than=timedelta(0))
                if await actions.reconcile_once(d, "test", older_than=timedelta(0)):
                    viol[point].append("second_pass")
                D = await d[actions.DECISIONS].find_one({"_id": did}) or {}
                case = await d[cases.CASES].find_one({"_id": cid})
                hold = await uploads.db()["storage_holds"].find_one({"_id": actions.legal_hold_id(cid)})
                row = await d[actions.HIDDEN].find_one({"_id": bid})
                s_ = D.get("state", "none")
                outcomes[s_] = outcomes.get(s_, 0) + 1
                if s_ == "prepared" or case.get("acting"):
                    viol[point].append("half_done")
                if s_ == "applied":
                    ok = (not case["open"] and case["legal"]["state"] == "applied" and hold and not hold.get("released_at")
                          and D.get("fresh_denied_at") and D.get("downstream_done_at"))
                    if instr == "restrict":
                        ok = ok and row and (row.get("legal") or {}).get("case") == cid
                    else:
                        ok = ok and (await d[cases.CASES].find_one({"_id": cid})).get("preserved_by") == cid and \
                            await d[actions.DECISIONS].count_documents({"subject": bid, "preserved_by": None}) == 0
                    if not ok:
                        viol[point].append(f"applied_without_effect:{instr}")
                else:
                    if not case["open"] or case["legal"]["state"] != "received":
                        viol[point].append("closed_without_applied")
                    if hold and not hold.get("released_at"):
                        viol[point].append("hold_left")
                    if row and (row.get("legal") or {}).get("case") == cid:
                        viol[point].append("legal_mark_left")
                if await d[actions.DECISIONS].count_documents({"case_id": cid, "state": "applied"}) > 1:
                    viol[point].append("applied_twice")
                # reset the subject for the next round (synthetic cases only)
                await d[actions.HIDDEN].delete_many({"_id": bid})
                await d[cases.CASES].update_one({"_id": cid}, {"$set": {"legal.state": "released"}})
                await uploads.db()["storage_holds"].update_one({"_id": actions.legal_hold_id(cid)},
                                                              {"$set": {"released_at": cases.clock()}})
        return kills, viol, outcomes

    kills, viol, outcomes = run(go)
    _measure("kills", {"kills_per_point": kills, "outcomes": outcomes, "violations": sum(len(v) for v in viol.values())})
    assert all(v == 20 for v in kills.values()), kills
    assert all(not v for v in viol.values()), json.dumps({k: v[:4] for k, v in viol.items() if v})


def test_legal_helpers_utc_and_ist():
    t = legal._received("2026-12-05T15:30:00+05:30", cases.clock())
    assert t.isoformat() == "2026-12-05T10:00:00+00:00" and policy.ist(t) == "2026-12-05 15:30 IST"
    assert policy.ist(t + policy.LEGAL_CLOCK) == "2026-12-05 18:30 IST"
