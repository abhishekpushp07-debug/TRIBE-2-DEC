"""Shared T19 synthetic world (tscheck accounts via devhelp, no sink codes). Tokens/emails never printed."""
import subprocess
import time
import uuid

import httpx

from devhelp import API, auth, make_accounts, delete_accounts


def mdb():
    import os
    from pymongo import MongoClient
    from modules.identity.accounts import db_name
    return MongoClient(os.environ["MONGO_URL"])[db_name()]

IDS: list = []  # every account this run created (cleanup by own ids)


def acct(label):
    (aid, [(sid, tok)]), = make_accounts(f"t19{label}", 1)
    IDS.append(aid)
    h = {**auth(tok), "X-Forwarded-For": f"10.9.{uuid.uuid4().int % 250}.{uuid.uuid4().int % 250}"}
    me = httpx.patch(f"{API}/profile/me", headers=h, timeout=30,
                     json={"expected_rev": 0, "fields": {"display_name": {"value": f"tscheck t19{label}"},
                                                        "headline": {"value": "tscheck headline", "audience": "owner"}}})
    if me.status_code != 200:
        me = httpx.patch(f"{API}/profile/me", headers=h, timeout=30,
                         json={"expected_rev": 0, "fields": {"display_name": {"value": f"tscheck t19{label}"}}})
    assert me.status_code == 200, me.text[:300]
    return {"id": aid, "sid": sid, "h": h, "handle": me.json()["handle"], "tok": tok}


def report(a, handle, cat="harassment", note="tscheck note", key=None, kind="profile"):
    h = {**a["h"], "Idempotency-Key": key or uuid.uuid4().hex}
    return httpx.post(f"{API}/reports", headers=h, json={"kind": kind, "handle": handle, "category": cat, "note": note}, timeout=30)


def case_for(subject_id, timeout=20):
    d = mdb(); end = time.time() + timeout
    while time.time() < end:
        c = d.safety_cases.find_one({"subject": subject_id, "open": True})
        if c and c.get("severity"):
            return c
        time.sleep(0.5)
    return d.safety_cases.find_one({"subject": subject_id})


def staff(aid, role):
    cmd = ["python", "-m", "modules.safety.ops", "staff", "grant", "--account", aid, "--role", role,
           "--lanes", "L,S0,S1,S2,S3", "--operator", "E1-tester", "--reason", "preview staff test"]
    r = subprocess.run(cmd, cwd="/app/backend", capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-300:]


def revoke(aid):
    subprocess.run(["python", "-m", "modules.safety.ops", "staff", "revoke", "--account", aid, "--operator", "E1-tester",
                    "--reason", "preview staff test done"], cwd="/app/backend", capture_output=True, text=True, timeout=60)


def act(s, case_id, action, rev, prev, reason="harassment", key=True, **kw):
    h = dict(s["h"])
    if key:
        h["Idempotency-Key"] = uuid.uuid4().hex
    return httpx.post(f"{API}/safety/cases/{case_id}/actions", headers=h, timeout=30,
                      json={"action": action, "reason_code": reason, "expected_rev": rev, "expected_profile_rev": prev, **kw})


def claim(s):
    return httpx.post(f"{API}/safety/claims", headers={**s["h"], "Idempotency-Key": uuid.uuid4().hex}, json={}, timeout=30)


def cleanup(extra_ids=()):
    ids = list(IDS) + list(extra_ids)
    for i in ids:
        revoke(i)
    d = mdb()
    case_ids = [c["_id"] for c in d.safety_cases.find({"subject": {"$in": ids}}, {"_id": 1})]
    d.safety_reports.delete_many({"$or": [{"reporter": {"$in": ids}}, {"subject": {"$in": ids}}]})
    holds = [x["hold_id"] for x in d.safety_decisions.find({"case_id": {"$in": case_ids}, "hold_id": {"$ne": None}}, {"hold_id": 1})]
    d.storage_holds.delete_many({"_id": {"$in": holds}, "reason": "case_evidence"})  # T20 P1: the decisions' evidence holds
    for coll in ("safety_case_versions", "safety_access", "safety_decisions", "safety_actions"):
        d[coll].delete_many({"case_id": {"$in": case_ids}})
    d.safety_cases.delete_many({"_id": {"$in": case_ids}})
    d.safety_hidden.delete_many({"_id": {"$in": ids}})
    d.safety_hidden.delete_many({"account": {"$in": ids}})
    d.safety_staff.delete_many({"_id": {"$in": ids}})
    d.safety_staff.delete_many({"account": {"$in": ids}})
    return delete_accounts(ids)
