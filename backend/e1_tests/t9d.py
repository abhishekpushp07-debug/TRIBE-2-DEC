"""T9-D CLI helper for browser checks. Tokens are kept in /tmp files, never printed.
  extra <email>         -> issue an android session on that email's account; prints 'sid acc'
  me <sid>              -> prints HTTP status of /auth/me with that session's token
  cursid <email>        -> newest live session id for the account
  acc <email>           -> account id
  newacc <email>        -> create account (devhelp-style) for that email; prints acc
  lock <email> / unlock <email>
"""
import json
import sys

import httpx

from devhelp import API, auth, run
from modules.identity import accounts, sessions
from t9b import lock, unlock, account


def acc_of(email):
    async def f(d):
        ident = await d.identity_identities.find_one({"email": email}) if "identity_identities" in await d.list_collection_names() else None
        if ident:
            return ident["account_id"]
        a = await d.identity_accounts.find_one({"email": email})
        return a and a["_id"]
    return run(f)


cmd, arg = sys.argv[1], sys.argv[2]
if cmd == "extra":
    async def f(d):
        acc, _ = await accounts.resolve_or_create(d, "email_otp", arg, arg, True)
        i = await sessions.issue(d, acc, "android")
        open(f"/tmp/t9d-{i.session_id}", "w").write(i.access_token)
        return i.session_id, acc.id
    print(*run(f))
elif cmd == "newacc":
    async def f(d):
        acc, _ = await accounts.resolve_or_create(d, "email_otp", arg, arg, True)
        return acc.id
    print(run(f))
elif cmd == "me":
    tok = open(f"/tmp/t9d-{arg}").read()
    print(httpx.get(f"{API}/auth/me", headers=auth(tok)).status_code)
elif cmd == "acc":
    print(acc_of(arg))
elif cmd == "cursid":
    a = acc_of(arg)
    s = run(lambda d: d.identity_sessions.find({"account_id": a, "revoked_at": None}).sort("created_at", -1).to_list(1))
    print(s[0]["_id"])
elif cmd == "lock":
    rc, out, err = lock(acc_of(arg))
    print(rc, json.dumps(out)[:200] if out else err[:200])
elif cmd == "unlock":
    a = acc_of(arg)
    rc, out, err = unlock(a, account(a).get("security_version", 0))
    print(rc, json.dumps(out)[:200] if out else err[:200])
