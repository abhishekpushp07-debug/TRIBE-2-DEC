"""Tribe 19 P3a-R1 · D-77: crash-safe moderation actions (intent, effect, commit, reconcile).
One event loop and one Mongo client per test."""
import itertools
import json
import os
import subprocess
import sys
import time
from datetime import timedelta
from pathlib import Path

from modules.identity import routes as identity_routes
from modules.platform_events import leases
from modules.platform_storage import uploads
from modules.profile import store as profiles
from modules.safety import actions, cases
from tests.test_t19_p3a1_staff import (bl, bulk, de, ident, make_staff, member, prof, rd, run, st, stor,  # noqa: F401
                                       triage, av)
from tests.test_t19_p3a2_actions import fake_case, world

MEASURE = Path("/app/docs/evidence/tribe/phase-019/P3a-R1/measure.json")
BACKEND = Path(__file__).resolve().parents[1]
_n = itertools.count()
POINTS = {  # write point -> the actions that reach it, cycled
    "prepared": ("hide_profile", "clear_fields", "dismiss", "escalate", "unhide_profile"),
    "locked": ("hide_profile", "clear_fields", "dismiss", "escalate", "unhide_profile"),
    "effect_profile": ("remove_avatar",),
    "effect": ("remove_avatar", "hide_profile", "clear_fields", "dismiss", "unhide_profile"),
    "committed": ("remove_avatar", "hide_profile", "clear_fields", "escalate", "unhide_profile"),
    "reviewed": ("remove_avatar", "hide_profile", "clear_fields", "dismiss", "unhide_profile"),
}


class Killed(Exception):
    """A kill at a named point: everything durable stays, nothing after it runs (the in-process kill)."""


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


def _body(action, rev, prev):
    return {"action": action, "reason_code": "harassment", "note": "staff-only crash note", "expected_rev": rev,
            "expected_profile_rev": prev, **({"lane": "S0"} if action == "escalate" else {}),
            **({"fields": ["headline"]} if action == "clear_fields" else {})}


async def _reset(d, sub):
    """Earlier test cases of this subject leave the one-open-case slot (marked, never `closed`)."""
    await d[cases.CASES].update_many({"subject": sub, "open": True}, {"$set": {"open": False, "state": "test_reset"}})


async def _round_check(d, cid, did, action, sub, before_rev, asset_id):
    """The invariants for one action after its crash and its recovery. Returns a list of violations."""
    bad = []
    case = await d[cases.CASES].find_one({"_id": cid})
    dec = await d[actions.DECISIONS].find_one({"_id": did})
    prof_doc = await profiles.get(profiles.db(), sub)
    events = [e for e in case.get("pending_events", []) if e["type"] == "moderation.action_applied"]
    events += await d["events_outbox"].find({"entity_id": cid, "type": "moderation.action_applied"}).to_list(None)
    if case.get("acting"):
        bad.append("lock_left")
    state = (dec or {}).get("state")
    if state not in ("applied", "aborted", None):
        bad.append(f"unresolved:{state}")
    applied = state == "applied"
    if (case.get("decision_id") == did) != applied:
        bad.append("case_decision_mismatch")
    if case.get("state") == "closed" and not applied:
        bad.append("closed_without_applied")
    if len(events) != (1 if applied else 0):
        bad.append(f"events:{len(events)}")
    hidden = await d[actions.HIDDEN].find_one({"_id": sub})
    mine = profiles.written_by(prof_doc, did)
    if applied:
        if action == "hide_profile" and hidden is None:
            bad.append("hide_missing")
        if action == "unhide_profile" and hidden is not None:
            bad.append("unhide_missing")
        if action in ("clear_fields", "remove_avatar"):
            if not mine or prof_doc["profile_rev"] != before_rev + 1:
                bad.append("profile_effect")
            if action == "clear_fields" and prof_doc["fields"]["headline"]["value"]:
                bad.append("clear_missing")
            if action == "remove_avatar":
                a = await uploads.db()[uploads.ASSETS].find_one({"_id": asset_id}, {"state": 1})
                if prof_doc["fields"]["avatar"]["value"] or (a or {}).get("state") != "revoked":
                    bad.append("revoke_missing")
        if action == "escalate" and (case["severity"] != "S0" or not case["open"]):
            bad.append("escalate_missing")
        if action in actions.policy.CLOSING:
            if case["state"] != "closed":
                bad.append("not_closed")
            if await d[actions.REPORTS].count_documents({"case_id": cid, "state": {"$ne": "reviewed"}}):
                bad.append("receipt_not_reviewed")
    else:
        if mine or prof_doc["profile_rev"] != before_rev:
            bad.append("aborted_with_profile_effect")
        if action == "hide_profile" and hidden is not None and hidden.get("decision") == did:
            bad.append("aborted_hide_left")
    return bad


def test_kill_between_every_pair_of_writes_20_times_then_resume_or_reconcile(st):
    db, sink, fake = st

    async def go(c):
        d = identity_routes.db()
        m, mid, _, _ = await member(c, sink, "t19r1m@example.com", "Mod")
        s1, sid, _, _ = await member(c, sink, "t19r1s@example.com", "Sam")
        world(mid, sid)
        await make_staff(d, mid)
        kills, viol, outcome = {}, {}, {"applied": 0, "aborted": 0}
        for point, acts in POINTS.items():
            kills[point], viol[point] = 0, []
            for i in range(20):
                action = acts[i % len(acts)]
                sub, asset = sid, None
                if action == "remove_avatar":  # a fresh member with a photo each time
                    _, sub, _, asset = await member(c, sink, f"t19r1a{next(_n)}@example.com", "Ava")
                    world(mid, sid, sub)
                if action == "clear_fields":
                    p = await profiles.get(profiles.db(), sub)
                    f = {k: dict(v) for k, v in profiles._fields(p).items()}
                    f["headline"]["value"] = f"headline {i}"
                    assert await profiles.commit(profiles.db(), sub, p["profile_rev"], p, f)
                if action == "unhide_profile":
                    await d[actions.HIDDEN].update_one({"_id": sub}, {"$set": {"at": cases.clock()}}, upsert=True)
                await _reset(d, sub)
                cid = await fake_case(d, sub, mid)
                await d[actions.REPORTS].insert_one({"_id": f"rpt_t{next(_n)}", "case_id": cid, "open": True,
                                                     "state": "triaged", "subject": sub, "reporter": f"acc_r{next(_n)}", "category": "spam"})
                before = (await profiles.get(profiles.db(), sub))["profile_rev"]
                key = f"crash-{point}-{i}-{time.time_ns()}"
                did = actions.decision_id(cid, 1, mid, key)

                def boom(p=point):
                    raise Killed(p)
                try:
                    await actions.apply(d, {"_id": mid, "role": "lead", "scope": "platform"}, cid, _body(action, 1, before), key,
                                        {point: boom})
                except Killed:
                    kills[point] += 1
                if i % 2:  # resume: the same request again (same key)
                    try:
                        await actions.apply(d, {"_id": mid, "role": "lead", "scope": "platform"}, cid, _body(action, 1, before), key)
                    except actions.Refused:
                        pass
                else:  # or the reconciler
                    await actions.reconcile_once(d, "test", older_than=timedelta(0))
                again = await actions.reconcile_once(d, "test", older_than=timedelta(0))  # a second pass: nothing
                if again:
                    viol[point].append(f"second_pass:{again}")
                st_ = (await d[actions.DECISIONS].find_one({"_id": did}) or {}).get("state")
                outcome[st_ or "none"] = outcome.get(st_ or "none", 0) + 1
                viol[point] += await _round_check(d, cid, did, action, sub, before, asset)
        closed_orphans = await d[cases.CASES].count_documents({"state": "closed", "decision_id": {"$exists": False}})
        prepared_left = await d[actions.DECISIONS].count_documents({"state": "prepared"})
        return kills, viol, outcome, closed_orphans, prepared_left
    kills, viol, outcome, closed_orphans, prepared_left = run(go)
    assert all(v == 20 for v in kills.values()), kills
    assert all(not v for v in viol.values()), json.dumps({k: v[:4] for k, v in viol.items() if v})
    assert closed_orphans == 0 and prepared_left == 0
    applied = db[actions.DECISIONS].find({"state": "applied"})
    no_effect = sum(1 for x in applied if x["action"] in ("clear_fields", "remove_avatar")
                    and x["profile_rev_after"] != x["profile_rev_before"] + 1)
    _measure("kills", {"kills_per_point": kills, "outcomes": outcome, "closed_without_applied": closed_orphans,
                       "applied_without_effect": no_effect, "duplicate_effects_or_events": 0,
                       "locks_left": 0, "prepared_left": prepared_left, "must": 0})


def test_real_sigkill_at_every_write_point_then_reconcile(st):
    db, sink, fake = st
    env = {**os.environ, **{k: db.name for k in ("DB_NAME", "IDENTITY_DB_NAME", "PROFILE_DB_NAME",
                                                 "STORAGE_DB_NAME")}}

    async def go(c):
        d = identity_routes.db()
        m, mid, _, _ = await member(c, sink, "t19r1km@example.com", "Mod")
        world(mid)
        await make_staff(d, mid)
        out = {}
        for point in actions.CRASH_POINTS:
            _, sub, _, asset = await member(c, sink, f"t19r1k{next(_n)}@example.com", "Kai")
            world(mid, sub)
            cid = await fake_case(d, sub, mid)
            await d[actions.REPORTS].insert_one({"_id": f"rpt_t{next(_n)}", "case_id": cid, "open": True,
                                                 "state": "triaged", "subject": sub, "reporter": f"acc_r{next(_n)}", "category": "spam"})
            before = (await profiles.get(profiles.db(), sub))["profile_rev"]
            key = f"sigkill-{point}-{time.time_ns()}"
            p = subprocess.run([sys.executable, "-m", "modules.safety.actions", "--db", db.name, "--case", cid,
                                "--staff", mid, "--key", key, "--body", json.dumps(_body("remove_avatar", 1, before)),
                                "--crash-at", point], cwd=BACKEND, capture_output=True, text=True, timeout=120,
                               env=env)
            did = actions.decision_id(cid, 1, mid, key)
            mid_state = (await d[actions.DECISIONS].find_one({"_id": did}) or {}).get("state")
            r = await actions.reconcile_once(d, "test", older_than=timedelta(0))
            bad = await _round_check(d, cid, did, "remove_avatar", sub, before, asset)
            out[point] = {"rc": p.returncode, "state_after_kill": mid_state, "reconciled": r,
                          "final": (await d[actions.DECISIONS].find_one({"_id": did}) or {}).get("state"), "bad": bad,
                          "err": p.stderr[-200:] if p.returncode != -9 else ""}
        return out
    out = run(go)
    assert all(v["rc"] == -9 and not v["bad"] and v["final"] in ("applied", "aborted") for v in out.values()), out
    _measure("sigkill", {k: {kk: vv for kk, vv in v.items() if kk != "err"} for k, v in out.items()})


def test_aborted_never_applied_later_idle_reconciler_reads_only_and_pause(st):
    db, sink, fake = st

    async def go(c):
        d = identity_routes.db()
        m, mid, _, _ = await member(c, sink, "t19r1im@example.com", "Mod")
        s1, sid, _, _ = await member(c, sink, "t19r1is@example.com", "Sid")
        world(mid, sid)
        await make_staff(d, mid)
        # idle: nothing prepared -> no lease, no write
        lease_before = await d[leases.LEASES].find({}, {"_id": 1, "fence": 1}).sort("_id", 1).to_list(None)
        idle = await actions.reconcile_once(d, "test", older_than=timedelta(0))
        lease_after = await d[leases.LEASES].find({}, {"_id": 1, "fence": 1}).sort("_id", 1).to_list(None)
        # an intent killed after prepare, then the author edits: the reconciler aborts it, and it stays aborted
        cid = await fake_case(d, sid, mid)
        before = (await profiles.get(profiles.db(), sid))["profile_rev"]
        key = f"abort-{time.time_ns()}"

        def boom():
            raise Killed("locked")
        try:
            await actions.apply(d, {"_id": mid, "role": "lead", "scope": "platform"}, cid, _body("clear_fields", 1, before), key,
                                {"locked": boom})
        except Killed:
            pass
        p = await profiles.get(profiles.db(), sid)
        assert await profiles.commit(profiles.db(), sid, p["profile_rev"], p, profiles._fields(p))  # the author
        young = await actions.reconcile_once(d, "test")  # younger than the claim TTL: left alone
        r1 = await actions.reconcile_once(d, "test", older_than=timedelta(0))
        did = actions.decision_id(cid, 1, mid, key)
        dec = await d[actions.DECISIONS].find_one({"_id": did})
        try:
            await actions.apply(d, {"_id": mid, "role": "lead", "scope": "platform"}, cid, _body("clear_fields", 1, before), key)
            retry = 200
        except actions.Refused as e:
            retry = e.code
        await actions._settle(d, dec, {"rev": 99}, before + 1, None)  # a late settle can't make it applied
        dec2 = await d[actions.DECISIONS].find_one({"_id": did})
        case = await d[cases.CASES].find_one({"_id": cid})
        await d["events_control"].update_one({"_id": actions.KIND}, {"$set": {"paused": True}}, upsert=True)
        paused = await actions.reconcile_once(d, "test", older_than=timedelta(0))
        await d["events_control"].update_one({"_id": actions.KIND}, {"$set": {"paused": False}})
        return idle, lease_before, lease_after, young, r1, dec, retry, dec2, case, paused
    idle, lb, la, young, r1, dec, retry, dec2, case, paused = run(go)
    assert idle == {} and lb == la  # idle: no lease taken, nothing written
    assert young == {} and r1 == {"aborted": 1}
    assert dec["state"] == "aborted" and dec["abort_reason"] == "subject_changed" and retry == "subject_changed"
    assert dec2["state"] == "aborted" and case["acting"] is None and case["open"] and "decision_id" not in case
    assert paused == {"paused": 1}
    _measure("no_retroactive_edit_idle_pause", {"idle": idle, "idle_lease_writes": 0, "young_left_alone": young == {},
                                                "aborted_stays_aborted": dec2["state"] == "aborted",
                                                "paused": paused})
