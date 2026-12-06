"""T20w web check helper (tscheck accounts only; tokens/emails/references never printed).
usage: world | appeals | legal | cleanup"""
import datetime as dt
import json
import os
import sys
import uuid

sys.path.insert(0, "/app/backend/e1_tests")
import t20_world as w  # noqa: E402
from t20ui import cookies  # noqa: E402

F = "/tmp/t20w.json"


def load():
    return json.load(open(F)) if os.path.exists(F) else {"ids": []}


def save(o):
    old = load(); old.update(o); json.dump(old, open(F, "w"))


def main(a):
    if a[0] == "world":
        lead, rep, subj, cid, asset = w.hidden_case("wL", "wS", photo=True)
        m = w.acct("wM"); w.staff(m["id"], "lead")
        # a separate report case with a reporter note, claimed by lead N (the claimant)
        n, r2, s2 = w.acct("wN"), w.acct("wR2"), w.acct("wS2")
        assert w.report(r2, s2["handle"], cat="harassment", note="tscheck-secret-note-w20").status_code == 201
        c2 = w.case_for(s2["id"])
        w.staff(n["id"], "lead")
        cl = w.claim(n).json()["claim"]; assert cl["case_id"] == c2["_id"], cl
        for x, L in ((subj, "S"), (m, "M"), (n, "N")):
            cookies(x, L)
        did = w.notices(subj).json()["notices"][0]["decision_id"]
        save({"ids": load()["ids"] + w.IDS, "decision": did, "notes_case": c2["_id"], "subj": subj["id"], "N": n["id"]})
        print("ok")
    elif a[0] == "world2":
        save({"ids": load()["ids"]})
        lead = w.acct("w2L"); save({"ids": load()["ids"] + [lead["id"]]}); w.staff(lead["id"], "lead")
        import httpx, time
        rr, ss = w.acct("w2R"), w.acct("w2T"); save({"ids": load()["ids"] + [rr["id"], ss["id"]]})
        assert w.report(rr, ss["handle"], cat="impersonation", note="tscheck n").status_code == 201
        w.case_for(ss["id"])
        cl = w.claim(lead).json()["claim"]; cid = cl["case_id"]
        j = httpx.get(f"{w.API}/safety/cases/{cid}", headers=lead["h"], timeout=30).json(); print(cl.get("severity"), str(j)[:200])
        r = w.act(lead, cid, "hide_profile", j["rev"], j["subject"]["profile_rev"], reason="impersonation")
        assert r.status_code == 200, r.text[:300]
        sid = w.mdb().safety_cases.find_one({"_id": cid})["subject"]
        from modules.identity import sessions, accounts
        import devhelp, uuid as U
        async def f(d):
            doc = await d.identity_accounts.find_one({"_id": sid})
            acc = (await accounts.resolve_or_create(d, "email_otp", doc["email"], doc["email"], True))[0]
            return (await sessions.issue(d, acc, "ios")).access_token
        subj = {"id": sid, "h": devhelp.auth(devhelp.run(f))}
        cookies(subj, "S2")
        did = w.notices(subj).json()["notices"][0]["decision_id"]
        save({"ids": load()["ids"] + w.IDS, "decision2": did, "subj2": subj["id"]})
        print("ok")
    elif a[0] == "appeals2":
        o = load(); d = w.mdb()
        print("appeal_cases", d.safety_cases.count_documents({"kind": "appeal", "subject": o["subj2"]}))
    elif a[0] == "appeals":
        o = load(); d = w.mdb()
        print("appeal_cases", d.safety_cases.count_documents({"kind": "appeal", "subject": o["subj"]}))
    elif a[0] == "access":
        o = load(); d = w.mdb()
        rows = list(d.safety_access.find({"case_id": o["notes_case"]}, {"_id": 0, "purpose": 1}))
        print("access", [r.get("purpose") for r in rows])
    elif a[0] == "legal":
        ll, subj = w.acct("wLL"), w.acct("wLS"); w.staff(ll["id"], "lead", legal=True)
        ref = f"tscheck-ref-{uuid.uuid4().hex[:6]}"
        r = w.intake(ll["id"], subj["handle"], (dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=150)).isoformat(), ref=ref)
        assert r.returncode == 0, r.stdout[-200:]
        cookies(ll, "LL")
        save({"ids": load()["ids"] + w.IDS, "legal_case": json.loads(r.stdout)["case_id"], "ll": ll["id"]})
        open("/tmp/t20w_ref", "w").write(ref)
        print("ok")
    elif a[0] == "cleanup":
        o = load()
        if o.get("legal_case"):
            print("release", w.release(o["ll"], o["legal_case"]).returncode)
        w.IDS.extend(o["ids"])
        res, cases = w.cleanup()
        print("deleted", res)
        os.remove(F)


if __name__ == "__main__":
    main(sys.argv[1:])
