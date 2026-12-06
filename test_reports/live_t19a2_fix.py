"""T19 P3a-2 iteration_21 live re-verify: claim-before-rev (404 no oracle), 428 Idempotency-Key, lock release, quick regression."""
import sys, json, time, subprocess, uuid
sys.path.insert(0, "/app/backend/e1_tests"); sys.path.insert(0, "/app/backend")
import requests, devhelp
from devhelp import API, H, auth
from datetime import datetime, timezone, timedelta
from modules.identity.accounts import ulid

R = []
def check(name, ok, info=""):
    R.append((name, bool(ok))); print(("PASS " if ok else "FAIL ") + name + (" :: " + str(info)[:400] if info and not ok else ""))

def ops(*args):
    p = subprocess.run([sys.executable, "-m", "modules.safety.ops", *args], cwd="/app/backend", capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr

async def dlq_open(d): return await d.events_dlq.count_documents({"state": "open"})
async def ctrl(d): return [x async for x in d.events_control.find({}, {"_id": 1, "paused": 1})]
dlq0 = devhelp.run(dlq_open); print("DLQ open before", dlq0, "control", devhelp.run(ctrl))

accs = devhelp.make_accounts("t19p3a2fix-", 4)
ids = [a[0] for a in accs]; toks = [a[1][0][1] for a in accs]
A, B, L, M = range(4)
case_ids = []
def key(): return {"Idempotency-Key": f"t1-act-{uuid.uuid4().hex}"}
def act(tok, cid, action, rev, prev, k=None, **kw):
    body = {"action": action, "reason_code": kw.pop("code", "harassment"), "expected_rev": rev, "expected_profile_rev": prev, **kw}
    return requests.post(f"{API}/safety/cases/{cid}/actions", headers={**auth(tok), **(key() if k is None else k)}, json=body)
def prev(tok): return requests.get(f"{API}/profile/me", headers=auth(tok)).json().get("profile_rev")
def strip(j): return {k: v for k, v in j.items() if k != "instance"}
async def cdoc_of(cid):
    async def f(d): return await d.safety_cases.find_one({"_id": cid})
    return devhelp.run(f)

try:
    r = requests.patch(f"{API}/profile/me", headers=auth(toks[B]), json={"expected_rev": 0, "fields": {"display_name": {"value": "TEST_Bob", "audience": "campus"}}})
    check("profile B", r.status_code == 200, r.text); hb = r.json().get("handle")
    r = requests.post(f"{API}/reports", headers={**auth(toks[A]), **key()}, json={"kind": "profile", "handle": hb, "category": "harassment"})
    check("report 201", r.status_code == 201, r.text)
    async def find_case(d): return await d.safety_cases.find_one({"subject": ids[B], "open": True}, {"_id": 1, "rev": 1})
    case = None
    for _ in range(30):
        case = devhelp.run(find_case)
        if case: break
        time.sleep(1)
    check("triage created case", case, "no case"); cid = case["_id"]; case_ids.append(cid)
    for i, role in ((L, "lead"), (M, "moderator")):
        rc, out = ops("staff", "grant", "--account", ids[i], "--role", role, "--lanes", "L,S0,S1,S2,S3", "--operator", "T1-tester", "--reason", "preview staff test p3a2 fix")
        check(f"grant {role}", rc == 0, out)

    unknown_cid = "case_" + ulid(int(time.time() * 1000))
    pb = prev(toks[B])
    # FIX 2 non-staff: canonical 404 even without key
    ref = requests.post(f"{API}/safety/nope-route", headers=auth(toks[A]))
    r = act(toks[A], cid, "dismiss", 1, pb, k={})
    check("non-staff, no key -> canonical 404", r.status_code == 404 and strip(r.json()) == strip(ref.json()), (r.status_code, r.text))
    r = requests.post(f"{API}/safety/cases/{cid}/actions", headers=H, json={})
    check("signed-out -> 404", r.status_code == 404, r.status_code)

    # moderator M claims
    r = requests.post(f"{API}/safety/claims", headers=auth(toks[M])); cl = r.json()["claim"]
    check("mod claims case", cl and cl["case_id"] == cid, r.text); rev = cl["rev"]

    # FIX 1: non-claimant L (lead)
    u = act(toks[L], unknown_cid, "dismiss", 1, pb)
    variants = {"right rev": act(toks[L], cid, "dismiss", rev, pb), "stale rev": act(toks[L], cid, "dismiss", rev + 5, pb),
                "stale rev+prof": act(toks[L], cid, "dismiss", rev + 5, pb + 3), "no key": act(toks[L], cid, "dismiss", rev + 5, pb, k={})}
    check("unknown ULID case -> 404", u.status_code == 404, (u.status_code, u.text))
    for n, x in variants.items():
        if n == "no key":
            print("non-claimant staff no key ->", x.status_code, x.json().get("code"))
            continue
        check(f"non-claimant {n} -> 404 identical to unknown", x.status_code == 404 and strip(x.json()) == strip(u.json())
              and x.headers.get("content-type") == u.headers.get("content-type"), (x.status_code, x.text))
    c = devhelp.run(lambda d: d.safety_cases.find_one({"_id": cid}))
    check("non-claimant probes changed nothing", c["rev"] == rev and c["claim"]["by"] == ids[M] and not c.get("acting"), {k: c.get(k) for k in ("rev", "acting")})

    # FIX 2: claimant without key -> 428
    for hk in ({}, {"Idempotency-Key": ""}):
        r = act(toks[M], cid, "dismiss", rev, pb, k=hk)
        check(f"claimant key={hk!r} -> 428 idempotency_key_required", r.status_code == 428 and r.json().get("code") == "idempotency_key_required"
              and "problem+json" in r.headers.get("content-type", ""), (r.status_code, r.text))
    c = devhelp.run(lambda d: d.safety_cases.find_one({"_id": cid}))
    check("428 applied nothing", c["rev"] == rev and c["open"] and not c.get("acting"))

    # FIX 1: claimant with stale rev -> 409, claim kept
    r = act(toks[M], cid, "dismiss", rev + 1, pb)
    check("claimant stale rev -> 409 case_changed", r.status_code == 409 and r.json().get("code") == "case_changed", r.text)
    r = act(toks[M], cid, "dismiss", rev, pb + 1)
    check("claimant stale profile rev -> 409 subject_changed", r.status_code == 409 and r.json().get("code") == "subject_changed", r.text)
    c = devhelp.run(lambda d: d.safety_cases.find_one({"_id": cid}))
    check("claim kept after 409s", c["open"] and c["rev"] == rev and c["claim"]["by"] == ids[M] and not c.get("acting"))

    # regression: moderator lead-only refusal, then clear_fields headline? use dismiss with replay
    r = act(toks[M], cid, "hide_profile", rev, pb)
    check("mod hide -> 403 action_not_allowed", r.status_code == 403 and r.json().get("code") == "action_not_allowed", r.text)
    k = key()
    d1 = act(toks[M], cid, "dismiss", rev, pb, k=k, code="no_violation", note="TEST_note_fix")
    check("claimant dismiss 200 closed", d1.status_code == 200 and d1.json()["state"] == "closed" and d1.json()["rev"] == rev + 1, d1.text)
    d2 = act(toks[M], cid, "dismiss", rev, pb, k=k, code="no_violation", note="TEST_note_fix")
    check("replay identical", d2.status_code == 200 and d2.json() == d1.json(), (d2.status_code, d2.text))
    check("note not in response", "TEST_note_fix" not in d1.text)
    # FIX 1: closed case with stale rev -> 404 (claimant and other)
    for n, tk, rv in (("ex-claimant closed stale", toks[M], rev), ("ex-claimant closed current", toks[M], rev + 1), ("lead closed stale", toks[L], rev)):
        x = act(tk, cid, "dismiss", rv, pb)
        check(f"{n} -> 404 identical to unknown", x.status_code == 404 and strip(x.json()) == strip(u.json()), (x.status_code, x.text))
    mine = requests.get(f"{API}/reports/mine", headers=auth(toks[A])).json()["reports"]
    check("report reviewed", mine and mine[0]["state"] == "reviewed", [m.get("state") for m in mine])
    rows = devhelp.run(lambda d: d.safety_decisions.find({"case_id": cid}).to_list(10))
    check("one decision row", len(rows) == 1 and rows[0]["action"] == "dismiss", len(rows))

    # FIX 3 live proxy: lead-held ULID case, expired lock cleared; escalate then unhide regression
    now = datetime.now(timezone.utc)
    cid2 = "case_" + ulid(int(time.time() * 1000) + 1)
    async def ins(d):
        await d.safety_cases.insert_one({"_id": cid2, "subject": ids[B], "open": True, "state": "open", "severity": "S2", "due_at": now + timedelta(hours=36),
                                          "rev": 1, "report_count": 0, "links": {}, "created_at": now, "acting": None,
                                          "claim": {"by": ids[L], "fence": 1, "until": now + timedelta(minutes=15)}})
    devhelp.run(ins); case_ids.append(cid2)
    async def lock(d): await d.safety_cases.update_one({"_id": cid2}, {"$set": {"acting": {"token": "TEST", "until": now + timedelta(seconds=30)}}})
    devhelp.run(lock)
    r = act(toks[L], cid2, "escalate", 1, prev(toks[B]), code="needs_senior_review", lane="S0")
    check("live acting lock -> 409 case_changed", r.status_code == 409 and r.json().get("code") == "case_changed", r.text)
    async def unlock(d): await d.safety_cases.update_one({"_id": cid2}, {"$set": {"acting": None}})
    devhelp.run(unlock)
    r = act(toks[L], cid2, "escalate", 1, prev(toks[B]), code="needs_senior_review", lane="S0")
    check("escalate 200 open", r.status_code == 200 and r.json()["state"] == "open", r.text)
    r = act(toks[L], cid2, "clear_fields", 2, prev(toks[B]), fields=["headline"])
    print("clear_fields headline ->", r.status_code, r.text[:120])
    c2 = devhelp.run(lambda d: d.safety_cases.find_one({"_id": cid2}))
    rv2 = c2["rev"]
    r = act(toks[L], cid2, "unhide_profile", rv2, prev(toks[B]), code="no_violation")
    check("unhide 200 closed", r.status_code == 200 and r.json()["state"] == "closed", r.text)
    c2 = devhelp.run(lambda d: d.safety_cases.find_one({"_id": cid2}))
    check("no lingering acting lock", not c2.get("acting"))
    time.sleep(5)
    check("DLQ open unchanged", devhelp.run(dlq_open) == dlq0, (dlq0, devhelp.run(dlq_open)))
finally:
    for i in (L, M):
        ops("staff", "revoke", "--account", ids[i], "--operator", "T1-tester", "--reason", "preview staff test p3a2 fix done")
    rc, out = ops("staff", "list", "--operator", "T1-tester", "--reason", "preview staff check")
    print("staff list:", out.strip()[:300])
    async def clean(d):
        reps = [x["_id"] async for x in d.safety_reports.find({"reporter": {"$in": ids}}, {"_id": 1})]
        cids = list(set(case_ids + [x["_id"] async for x in d.safety_cases.find({"subject": {"$in": ids}}, {"_id": 1})]))
        return {"hidden": (await d.safety_hidden.delete_many({"_id": {"$in": ids}})).deleted_count,
                "reports": (await d.safety_reports.delete_many({"_id": {"$in": reps}})).deleted_count,
                "cases": (await d.safety_cases.delete_many({"_id": {"$in": cids}})).deleted_count,
                "versions": (await d.safety_case_versions.delete_many({"case_id": {"$in": cids}})).deleted_count,
                "access": (await d.safety_access.delete_many({"case_id": {"$in": cids}})).deleted_count,
                "decisions": (await d.safety_decisions.delete_many({"case_id": {"$in": cids}})).deleted_count}
    print("cleanup", devhelp.run(clean))
    print("deleted accounts", devhelp.delete_accounts(ids))
    async def profs(d):
        return {c: (await d[c].delete_many({"_id": {"$in": ids}})).deleted_count for c in ("profiles", "profile_records")}
    print("profiles cleanup", devhelp.run(profs))
    print("DLQ open after", devhelp.run(dlq_open), "control", devhelp.run(ctrl))
    print("TOTAL", sum(ok for _, ok in R), "/", len(R)); print("FAILS", [n for n, ok in R if not ok])
