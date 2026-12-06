"""T19 P3a-2 iteration_22: Idempotency-Key gate on POST /safety/cases/{id}/actions (REQ-139) + staff key handling."""
import sys, time, subprocess, uuid
sys.path.insert(0, "/app/backend/e1_tests"); sys.path.insert(0, "/app/backend")
import requests, devhelp
from devhelp import API, H, auth
from modules.identity.accounts import ulid

R = []
def check(name, ok, info=""):
    R.append((name, bool(ok))); print(("PASS " if ok else "FAIL ") + name + (" :: " + str(info)[:300] if info and not ok else ""))

def ops(*args):
    p = subprocess.run([sys.executable, "-m", "modules.safety.ops", *args], cwd="/app/backend", capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr

async def dlq_open(d): return await d.events_dlq.count_documents({"state": "open"})
async def ctrl(d): return [x async for x in d.events_control.find({}, {"_id": 1, "paused": 1})]
dlq0 = devhelp.run(dlq_open); print("DLQ open before", dlq0, "control", devhelp.run(ctrl))

accs = devhelp.make_accounts("t19keygate-", 3)
ids = [a[0] for a in accs]; toks = [a[1][0][1] for a in accs]
A, B, M = range(3)  # A reporter/non-staff member, B subject, M moderator
case_ids, rep_ids = [], []
def gkey(): return f"t1-gate-{uuid.uuid4().hex}"
def body(rev=1, prev=0): return {"action": "dismiss", "reason_code": "no_violation", "expected_rev": rev, "expected_profile_rev": prev}
def post(path, hdrs, js): return requests.post(f"{API}{path}", headers=hdrs, json=js)

try:
    r = requests.patch(f"{API}/profile/me", headers=auth(toks[B]), json={"expected_rev": 0, "fields": {"display_name": {"value": "TEST_Gate", "audience": "campus"}}})
    check("profile B", r.status_code == 200, r.text); hb = r.json().get("handle")
    r = post("/reports", {**auth(toks[A]), "Idempotency-Key": gkey()}, {"kind": "profile", "handle": hb, "category": "harassment"})
    check("report 201", r.status_code == 201, r.text)
    async def find_case(d): return await d.safety_cases.find_one({"subject": ids[B], "open": True}, {"_id": 1, "rev": 1})
    case = None
    for _ in range(30):
        case = devhelp.run(find_case)
        if case: break
        time.sleep(1)
    check("triage created case", case, "no case"); cid = case["_id"]; case_ids.append(cid)
    unknown_cid = "case_" + ulid(int(time.time() * 1000))

    # ---- Non-staff member & signed-out: every key variant -> canonical 404, byte-identical to valid-key 404
    for who, hdr in (("member", auth(toks[A])), ("signed-out", dict(H))):
        for target in (cid, unknown_cid):
            path = f"/safety/cases/{target}/actions"
            ref = post(path, {**hdr, "Idempotency-Key": gkey()}, body())
            exp = {"type": "about:blank", "title": "Not Found", "status": 404, "instance": f"/api/v1{path}"}
            check(f"{who} {target==cid and 'real' or 'unknown'} valid key -> canonical 404", ref.status_code == 404 and ref.json() == exp, (ref.status_code, ref.text))
            for label, k in (("empty", ""), ("short", "short"), ("none", None), ("bad-chars", "!!!!!!!!!!!!!!!!!!!!"), ("too-long", "a" * 65)):
                h = {**hdr} if k is None else {**hdr, "Idempotency-Key": k}
                x = post(path, h, body())
                same = (x.status_code == 404 and x.content == ref.content
                        and x.headers.get("content-type") == ref.headers.get("content-type")
                        and x.headers.get("cache-control") == ref.headers.get("cache-control"))
                check(f"{who} {target==cid and 'real' or 'unknown'} key={label} -> byte-identical 404", same, (x.status_code, x.text, x.headers.get("content-type")))
        # unknown route comparison
        u = post("/safety/nope-route", {**hdr, "Idempotency-Key": "short"}, {})
        check(f"{who} unknown route short key -> 404", u.status_code == 404 and u.json().get("title") == "Not Found", (u.status_code, u.text))
    # malformed body + bad key as non-staff still 404 (no 422 oracle)
    x = post(f"/safety/cases/{cid}/actions", {**auth(toks[A]), "Idempotency-Key": "short"}, {"junk": 1})
    check("member bad key + bad body -> 404", x.status_code == 404, (x.status_code, x.text))
    async def idem_rows(d): return await d.api_idempotency.count_documents({"route": "safety.action"})
    n_idem_before_staff = devhelp.run(idem_rows)

    # ---- grant M, now a live staff claimant
    rc, out = ops("staff", "grant", "--account", ids[M], "--role", "moderator", "--lanes", "L,S0,S1,S2,S3", "--operator", "T1-tester", "--reason", "preview staff test keygate")
    check("grant moderator", rc == 0, out)
    r = post("/safety/claims", auth(toks[M]), None); cl = r.json().get("claim")
    check("mod claims case", cl and cl["case_id"] == cid, r.text); rev = cl["rev"]
    pb = requests.get(f"{API}/profile/me", headers=auth(toks[B])).json().get("profile_rev")
    path = f"/safety/cases/{cid}/actions"
    for label, k in (("empty", ""), ("short", "short"), ("bad-chars", "!!!!!!!!!!!!!!!!!!!!"), ("too-long", "a" * 65)):
        x = post(path, {**auth(toks[M]), "Idempotency-Key": k}, body(rev, pb))
        check(f"staff key={label} -> 400 invalid_idempotency_key", x.status_code == 400 and x.json().get("code") == "invalid_idempotency_key", (x.status_code, x.text))
    x = post(path, auth(toks[M]), body(rev, pb))
    check("staff no key -> 428 idempotency_key_required", x.status_code == 428 and x.json().get("code") == "idempotency_key_required"
          and "problem+json" in x.headers.get("content-type", ""), (x.status_code, x.text))
    c = devhelp.run(lambda d: d.safety_cases.find_one({"_id": cid}))
    check("400/428 applied nothing", c["rev"] == rev and c["open"] and not c.get("acting"))
    # staff on unknown case with valid key -> canonical 404 (exactly), with bad key -> 400 (staff already knows the route)
    x = post(f"/safety/cases/{unknown_cid}/actions", {**auth(toks[M]), "Idempotency-Key": gkey()}, body(rev, pb))
    check("staff unknown case valid key -> canonical 404", x.status_code == 404 and x.json().get("title") == "Not Found", (x.status_code, x.text))
    k = gkey()
    d1 = post(path, {**auth(toks[M]), "Idempotency-Key": k}, body(rev, pb))
    check("staff valid key -> 200 closed", d1.status_code == 200 and d1.json().get("state") == "closed" and d1.json().get("rev") == rev + 1, (d1.status_code, d1.text))
    check("first call not marked replayed", d1.headers.get("idempotent-replayed") is None, dict(d1.headers))
    d2 = post(path, {**auth(toks[M]), "Idempotency-Key": k}, body(rev, pb))
    check("replay identical body + Idempotent-Replayed: true", d2.status_code == 200 and d2.content == d1.content
          and d2.headers.get("idempotent-replayed") == "true", (d2.status_code, d2.text, d2.headers.get("idempotent-replayed")))
    d3 = post(path, {**auth(toks[M]), "Idempotency-Key": k}, {**body(rev, pb), "reason_code": "harassment"})
    check("same key different body -> 409 idempotency_conflict", d3.status_code == 409 and d3.json().get("code") == "idempotency_conflict", (d3.status_code, d3.text))
    rows = devhelp.run(lambda d: d.safety_decisions.find({"case_id": cid}).to_list(10))
    check("one decision row", len(rows) == 1, len(rows))
    # after revoke: same bad key -> 404 again (gate re-read every request)
    ops("staff", "revoke", "--account", ids[M], "--operator", "T1-tester", "--reason", "preview staff test keygate mid")
    x = post(path, {**auth(toks[M]), "Idempotency-Key": "short"}, body(rev, pb))
    check("revoked staff short key -> 404", x.status_code == 404 and x.json().get("title") == "Not Found", (x.status_code, x.text))
    x = post(path, {**auth(toks[M]), "Idempotency-Key": k}, body(rev, pb))
    check("revoked staff replay of stored key -> 404 (no replay leak)", x.status_code == 404 and x.headers.get("idempotent-replayed") is None, (x.status_code, x.text))
    print("api_idempotency safety.action rows before staff:", n_idem_before_staff)
    time.sleep(6)
    check("DLQ open unchanged", devhelp.run(dlq_open) == dlq0, (dlq0, devhelp.run(dlq_open)))
finally:
    ops("staff", "revoke", "--account", ids[M], "--operator", "T1-tester", "--reason", "preview staff test keygate done")
    rc, out = ops("staff", "list", "--operator", "T1-tester", "--reason", "preview staff check")
    print("staff list:", out.strip()[:300])
    time.sleep(4)
    async def clean(d):
        reps = [x["_id"] async for x in d.safety_reports.find({"reporter": {"$in": ids}}, {"_id": 1})]
        cids = list(set(case_ids + [x["_id"] async for x in d.safety_cases.find({"subject": {"$in": ids}}, {"_id": 1})]))
        decs = [x["_id"] async for x in d.safety_decisions.find({"case_id": {"$in": cids}}, {"_id": 1})]
        ents = ids + reps + cids + decs
        return {"hidden": (await d.safety_hidden.delete_many({"_id": {"$in": ids}})).deleted_count,
                "reports": (await d.safety_reports.delete_many({"_id": {"$in": reps}})).deleted_count,
                "cases": (await d.safety_cases.delete_many({"_id": {"$in": cids}})).deleted_count,
                "versions": (await d.safety_case_versions.delete_many({"case_id": {"$in": cids}})).deleted_count,
                "access": (await d.safety_access.delete_many({"case_id": {"$in": cids}})).deleted_count,
                "decisions": (await d.safety_decisions.delete_many({"case_id": {"$in": cids}})).deleted_count,
                "idem": (await d.api_idempotency.delete_many({"route": {"$in": ["safety.action", "safety.report"]}, "claimed_at": {"$exists": True}, "_id": {"$in": []}})).deleted_count,
                "_ents": ents}
    res = devhelp.run(clean); ents = res.pop("_ents"); print("cleanup", res)
    print("deleted accounts", devhelp.delete_accounts(ids))
    async def profs(d):
        return {c: (await d[c].delete_many({"_id": {"$in": ids}})).deleted_count for c in ("profiles", "profile_records")}
    print("profiles cleanup", devhelp.run(profs))
    time.sleep(5)
    async def outbox(d):
        return {"outbox": (await d.events_outbox.delete_many({"entity_id": {"$in": ents}})).deleted_count,
                "pending_left": await d.pending_events.count_documents({"entity_id": {"$in": ents}})}
    print("outbox cleanup", devhelp.run(outbox))
    print("DLQ open after", devhelp.run(dlq_open), "control", devhelp.run(ctrl))
    print("TOTAL", sum(ok for _, ok in R), "/", len(R)); print("FAILS", [n for n, ok in R if not ok])
