"""T20 Expo check helper (tscheck accounts only; tokens/emails/references never printed).
usage: appeal | legal | cleanup"""
import json
import sys
import time
import datetime as dt
import uuid
from urllib.parse import urlsplit

sys.path.insert(0, "/app/backend/e1_tests")
import devhelp  # noqa: E402
from dotenv import dotenv_values
import t20_world as w  # noqa: E402
from modules.identity import sessions, accounts  # noqa: E402

HOST = urlsplit(dotenv_values("/app/frontend/.env")["REACT_APP_BACKEND_URL"]).hostname  # from the env (D-103)
F = "/tmp/t20ui.json"


def cookies(x, L):
    async def f(d):
        doc = await d.identity_accounts.find_one({"_id": x["id"]})
        acc = (await accounts.resolve_or_create(d, "email_otp", doc["email"], doc["email"], True))[0]
        i = await sessions.issue(d, acc, "web")
        return i.access_token, i.refresh_token
    at, rt = devhelp.run(f); e = time.time() + 86400
    json.dump([{"name": "tribe_at", "value": at, "domain": HOST, "path": "/api", "secure": True, "httpOnly": True, "sameSite": "None", "expires": e},
               {"name": "tribe_rt", "value": rt, "domain": HOST, "path": "/api/v1/auth", "secure": True, "httpOnly": True, "sameSite": "None", "expires": e}],
              open(f"/tmp/t20ui_{L}_cookies.json", "w"))


def save(o):
    old = json.load(open(F)) if __import__("os").path.exists(F) else {}
    old.update(o); json.dump(old, open(F, "w"))


def main(a):
    if a[0] == "appeal":
        lead, rep, subj, cid, asset = w.hidden_case("aL", "aS", photo=True)
        m = w.acct("aM"); w.staff(m["id"], "moderator")
        cookies(subj, "S"); cookies(m, "M")
        did = w.notices(subj).json()["notices"][0]["decision_id"]
        save({"ids": w.IDS + json.load(open(F)).get("ids", []) if __import__("os").path.exists(F) else w.IDS, "decision": did})
        print("ok")
    elif a[0] == "legal":
        ll, subj = w.acct("bLL"), w.acct("bS"); w.staff(ll["id"], "lead", legal=True)
        ref = f"tscheck-ref-{uuid.uuid4().hex[:6]}"
        r = w.intake(ll["id"], subj["handle"], (dt.datetime.now(dt.timezone.utc) - dt.timedelta(minutes=150)).isoformat(), ref=ref)
        assert r.returncode == 0, r.stdout[-200:]
        cid = json.loads(r.stdout)["case_id"]
        cookies(ll, "LL")
        o = json.load(open(F)) if __import__("os").path.exists(F) else {}
        save({"ids": o.get("ids", []) + w.IDS, "legal_case": cid, "ll": ll["id"]})
        open("/tmp/t20ui_ref", "w").write(ref)
        print("ok")
    elif a[0] == "cleanup":
        o = json.load(open(F))
        if o.get("legal_case"):
            print("release", w.release(o["ll"], o["legal_case"]).returncode)
        w.IDS.extend(o.get("ids", []))
        print("deleted", w.cleanup()[0])
        import os; os.remove(F)


if __name__ == "__main__":
    main(sys.argv[1:])
