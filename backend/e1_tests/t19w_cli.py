"""19w web-check helper (tscheck accounts only; no tokens/emails printed).
usage: setup | report <from> <to> [cat] | grant <L> | revoke <L> | edit <L> | settle <L-staff> | cleanup"""
import json
import sys
import time
import uuid
from urllib.parse import urlsplit

sys.path.insert(0, "/app/backend/e1_tests")
import httpx  # noqa: E402

import devhelp  # noqa: E402
from dotenv import dotenv_values
import t19_world as w  # noqa: E402
from modules.identity import accounts, sessions  # noqa: E402

HOST = urlsplit(dotenv_values("/app/frontend/.env")["REACT_APP_BACKEND_URL"]).hostname  # from the env (D-103)
F = "/tmp/t19w.json"


def load():
    return json.load(open(F))


def hdr(x):
    return {"x-tribe-app-version": "1.0.0", "Authorization": f"Bearer {x['tok']}",
            "X-Forwarded-For": f"10.8.{uuid.uuid4().int % 250}.{uuid.uuid4().int % 250}"}


def web(label):
    async def f(d):
        email = f"delivered+t9a-tscheck-t19w{label}-{uuid.uuid4().hex[:8]}@resend.dev"
        acc, _ = await accounts.resolve_or_create(d, "email_otp", email, email, True)
        i = await sessions.issue(d, acc, "web")
        return acc.id, i.access_token, i.refresh_token
    aid, at, rt = devhelp.run(f)
    x = {"id": aid, "tok": at}
    me = httpx.patch(f"{w.API}/profile/me", headers=hdr(x), timeout=30,
                     json={"expected_rev": 0, "fields": {"display_name": {"value": f"tscheck t19w {label}"}}}).json()
    e = time.time() + 86400
    ck = [{"name": "tribe_at", "value": at, "domain": HOST, "path": "/api", "secure": True, "httpOnly": True, "sameSite": "None", "expires": e},
          {"name": "tribe_rt", "value": rt, "domain": HOST, "path": "/api/v1/auth", "secure": True, "httpOnly": True, "sameSite": "None", "expires": e}]
    json.dump(ck, open(f"/tmp/t19w_{label}_cookies.json", "w"))
    x["handle"] = me["handle"]
    return x


def main(a):
    if a[0] == "setup":
        o = {L: web(L) for L in ("R", "S", "B", "X", "C", "D")}
        print("block", httpx.post(f"{w.API}/blocks", headers=hdr(o["R"]), json={"handle": o["X"]["handle"]}, timeout=30).status_code)
        w.staff(o["S"]["id"], "lead")
        json.dump(o, open(F, "w"))
        print("ok")
        return
    o = load()
    if a[0] == "report":
        x = o[a[1]]
        r = httpx.post(f"{w.API}/reports", headers={**hdr(x), "Idempotency-Key": uuid.uuid4().hex}, timeout=30,
                       json={"kind": "profile", "handle": o[a[2]]["handle"], "category": a[3] if len(a) > 3 else "harassment", "note": "tscheck"})
        print("report", r.status_code)
        c = w.case_for(o[a[2]]["id"])
        print("case", bool(c and c.get("open")))
    elif a[0] == "grant":
        w.staff(o[a[1]]["id"], "lead"); print("granted")
    elif a[0] == "revoke":
        w.revoke(o[a[1]]["id"]); print("revoked")
    elif a[0] == "edit":
        x = o[a[1]]
        me = httpx.get(f"{w.API}/profile/me", headers=hdr(x), timeout=30).json()
        rev = me["profile_rev"]
        r = httpx.patch(f"{w.API}/profile/me", headers=hdr(x), timeout=30,
                        json={"expected_rev": rev, "fields": {"display_name": {"value": f"tscheck edited {uuid.uuid4().hex[:4]}"}}})
        print("edit", r.status_code)
    elif a[0] == "settle":  # dismiss every open case of OUR subjects via the staff API
        s = {"h": hdr(o[a[1]])}
        ids = [o[k]["id"] for k in o]
        d = w.mdb()
        for c in d.safety_cases.find({"subject": {"$in": ids}, "open": True}):
            pass
        for _ in range(10):
            r = w.claim(s)
            cl = r.json().get("claim") if r.status_code == 200 else None
            if not cl:
                break
            cs = httpx.get(f"{w.API}/safety/cases/{cl['case_id']}", headers=s["h"], timeout=30).json()
            if cs.get("subject_id") not in ids and cs.get("subject", {}).get("id") not in ids and False:
                break
            print("act", w.act(s, cl["case_id"], "dismiss", cs.get("rev"), cs["subject"]["profile_rev"],
                               reason=(cs.get("vocab", {}).get("reason_codes") or ["harassment"])[0]).status_code)
        print("settled")
    elif a[0] == "cookies":  # fresh web session for an existing tscheck account
        for L in a[1:]:
            async def f(d, aid=o[L]["id"]):
                doc = await d.identity_accounts.find_one({"_id": aid})
                acc = (await accounts.resolve_or_create(d, "email_otp", doc["email"], doc["email"], True))[0]
                i = await sessions.issue(d, acc, "web")
                return i.access_token, i.refresh_token
            at, rt = devhelp.run(f)
            e = time.time() + 86400
            json.dump([{"name": "tribe_at", "value": at, "domain": HOST, "path": "/api", "secure": True, "httpOnly": True, "sameSite": "None", "expires": e},
                       {"name": "tribe_rt", "value": rt, "domain": HOST, "path": "/api/v1/auth", "secure": True, "httpOnly": True, "sameSite": "None", "expires": e}],
                      open(f"/tmp/t19w_{L}_cookies.json", "w"))
            o[L]["tok"] = at
        json.dump(o, open(F, "w")); print("cookies ok")
    elif a[0] == "cleanup":
        ids = [o[k]["id"] for k in o]
        print("deleted", w.cleanup(ids))


if __name__ == "__main__":
    main(sys.argv[1:])
