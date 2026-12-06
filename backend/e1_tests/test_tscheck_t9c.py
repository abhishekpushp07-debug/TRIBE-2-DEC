"""T9-C: backup-email rules, lock-vs-recovery race, identity versions, regression. No sink codes."""
import asyncio
import json
import uuid

import httpx

from devhelp import API, H, auth, make_account, run
from t9b import account, acc_email, audits, make_ticket

from modules.identity import accounts, security


def _bk(label):
    return f"delivered+t9c-tscheck-{label}-{uuid.uuid4().hex[:8]}@resend.dev"


def _add(acc, email):
    return run(lambda d: accounts.add_email(d, acc, email))


def _methods(tok):
    with httpx.Client(timeout=20) as c:
        r = c.get(f"{API}/auth/methods", headers=auth(tok))
        assert r.status_code == 200, r.text[:200]
        return r.json()


def _ident_count(acc):
    return run(lambda d: d.identity_identities.count_documents({"account_id": acc}))


# ---------------- JRN-11 / REQ-23, REQ-24
def test_cap_refuses_before_any_code():
    acc, [(sid, tok)] = make_account("cap", ["ios"])
    _add(acc, _bk("cap2"))
    em = acc_email(acc)
    run(lambda d: accounts.resolve_or_create(d, "google", "tscheck-g-" + uuid.uuid4().hex, em, True))
    assert _ident_count(acc) == 3
    m = _methods(tok)
    assert m["can_add_email"] is False and len(m["methods"]) == 3
    new = _bk("cap3")
    with httpx.Client(timeout=20) as c:
        r = c.post(f"{API}/auth/methods/email/request", json={"email": new}, headers=auth(tok))
    assert r.status_code == 409, r.status_code
    assert accounts.CAP in r.text, r.text[:200]
    async def scan(d):
        hits = {}
        for col in await d.list_collection_names():
            if col.startswith("identity_"):
                n = await d[col].count_documents({"$or": [{"email": new}, {"subject": new}]})
                if n:
                    hits[col] = n
        return hits
    from modules.identity import email_otp
    oid = email_otp.digest("otp-id", *email_otp._ids(new, "add:" + sid))
    assert run(lambda d: d.identity_otp.count_documents({"_id": oid})) == 0
    assert run(scan) == {}  # no code row, no ticket, nothing for the refused email
    assert _ident_count(acc) == 3


def test_last_method_and_backup_removal():
    acc, [(_, tok)] = make_account("last", ["ios"])
    m = _methods(tok)
    assert len(m["methods"]) == 1 and m["methods"][0]["removable"] is False
    with httpx.Client(timeout=20) as c:
        r = c.delete(f"{API}/auth/methods/{m['methods'][0]['id']}", headers=auth(tok))
        assert r.status_code == 409 and accounts.LAST in r.text, (r.status_code, r.text[:200])
        assert _ident_count(acc) == 1
        _add(acc, _bk("last2"))
        before = account(acc)
        m = _methods(tok)
        assert len(m["methods"]) == 2
        r = c.delete(f"{API}/auth/methods/{m['methods'][1]['id']}", headers=auth(tok))
        assert r.status_code == 200, r.text[:200]
        assert len(r.json()["methods"]) == 1 and r.json()["methods"][0]["id"] == m["methods"][0]["id"]
        after = account(acc)
        assert after["email"] == before["email"] and after["primary_identity"] == before["primary_identity"]
        assert c.get(f"{API}/auth/me", headers=auth(tok)).status_code == 200
        s = c.post(f"{API}/auth/session", json={"ticket": make_ticket(acc_email(acc)), "age_confirmed": True}, headers=H)
        assert s.status_code == 200 and s.json()["account"]["id"] == acc


def test_concurrent_removals_never_zero():
    for i in range(5):
        acc, [(_, tok)] = make_account(f"crm{i}", ["ios"])
        _add(acc, _bk(f"crm{i}"))
        ids = [x["id"] for x in _methods(tok)["methods"]]

        async def go():
            async with httpx.AsyncClient(timeout=20) as c:
                return await asyncio.gather(*[c.delete(f"{API}/auth/methods/{mid}", headers=auth(tok)) for mid in ids])
        res = asyncio.run(go())
        codes = sorted(r.status_code for r in res)
        assert _ident_count(acc) == 1, codes
        assert codes.count(200) == 1, codes


# ---------------- JRN-12 / REQ-25
def test_lock_beats_backup_sign_in_race():
    acc, _ = make_account("race", [])
    backup = _bk("race")
    _add(acc, backup)
    rounds = 50

    async def all_rounds():
        from motor.motor_asyncio import AsyncIOMotorClient
        import os
        cl = AsyncIOMotorClient(os.environ["MONGO_URL"], maxPoolSize=4, retryWrites=False)
        d = cl[accounts.db_name()]
        lost = 0
        try:
            async with httpx.AsyncClient(timeout=20) as c:
                for i in range(rounds):
                    t = make_ticket_async = None  # noqa
                    import secrets
                    from datetime import datetime, timedelta, timezone
                    from modules.identity import email_otp
                    t = secrets.token_urlsafe(32)
                    await d.identity_tickets.insert_one({"_id": email_otp.digest("ticket", t), "provider": "email_otp",
                                                         "subject": backup, "email": backup,
                                                         "expires_at": datetime.now(timezone.utc) + timedelta(minutes=10)})
                    s, lk = await asyncio.gather(
                        c.post(f"{API}/auth/session", json={"ticket": t, "age_confirmed": True}, headers=H),
                        security.lock(d, acc, "compromised", "tscheck-op"))
                    assert s.status_code in (200, 403), s.status_code
                    if s.status_code == 200:
                        assert s.json()["account"]["id"] == acc
                        me = await c.get(f"{API}/auth/me", headers=auth(s.json()["access_token"]))
                        assert me.status_code == 401, f"round {i}: raced token still valid"
                    else:
                        lost += 1
                        assert "access_token" not in s.text and "refresh_token" not in s.text
                    assert await d.identity_sessions.count_documents({"account_id": acc, "revoked_at": None}) == 0, i
                    assert await d.identity_tokens.count_documents({"account_id": acc}) == 0, i
                    u = await security.unlock(d, acc, lk["security_version"], "tscheck-op")
                    assert u["refused"] is False
            return lost
        finally:
            cl.close()
    lost = asyncio.run(all_rounds())
    au = run(lambda d: d.identity_audit.find({"account_id": acc}).to_list(1000))
    assert sum(a["action"] == "lock" for a in au) == rounds
    refused = [a for a in au if a["action"] == "sign_in_refused_locked"]
    assert len(refused) >= lost
    blob = json.dumps([{k: str(v) for k, v in a.items()} for a in au])
    assert "@" not in blob and "token" not in blob.lower() and "ticket" not in blob.lower()
    print(f"rounds={rounds} completion_lost_403={lost} refused_audits={len(refused)}")


# ---------------- JRN-13 / REQ-18, REQ-20, REQ-22
def test_identity_versions_and_same_account():
    acc, [(_, tok)] = make_account("ver", ["ios"])
    keys = ("security_version", "security_state", "age_state")
    b = account(acc)
    backup = _bk("ver")
    _add(acc, backup)
    a1 = account(acc)
    assert a1.get("identities_version", 0) == b.get("identities_version", 0) + 1
    assert all(a1.get(k) == b.get(k) for k in keys)
    with httpx.Client(timeout=20) as c:
        s = c.post(f"{API}/auth/session", json={"ticket": make_ticket(backup)}, headers=H)  # no age flag sent
        assert s.status_code == 200, s.text[:200]
        assert s.json()["account"]["id"] == acc and "needs_age_confirmation" not in s.text
        mid = [m["id"] for m in _methods(tok)["methods"]][1]
        assert c.delete(f"{API}/auth/methods/{mid}", headers=auth(tok)).status_code == 200
    a2 = account(acc)
    assert a2["identities_version"] == a1["identities_version"] + 1
    assert all(a2.get(k) == b.get(k) for k in keys)


# ---------------- JRN-14 / REQ-30 + Q-6
def test_flags_off_canonical_404():
    acc, [(_, tok)] = make_account("flg", ["ios"])
    hdr = {"Authorization": f"Bearer {tok}"}
    with httpx.Client(timeout=20) as c:
        ref = c.get("http://localhost:8001/api/v1/__nonexistent__")
        assert ref.status_code == 404
        refj = ref.json()
        paths = ["/auth/devices", "/auth/devices/ses_x", "/auth/devices/signout-others", "/auth/methods",
                 "/auth/methods/email/request", "/auth/methods/email/verify", "/auth/methods/mth_x"]
        bad = []
        for p in paths:
            for suffix in ("", "/"):
                for meth in ("GET", "POST", "PATCH", "DELETE"):
                    for body in (None, "{bad json"):
                        r = c.request(meth, f"{API}{p}{suffix}", headers={**hdr, "content-type": "application/json"},
                                      content=body)
                        j = r.json() if r.headers.get("content-type", "").startswith("application/") else None
                        norm = {k: v for k, v in (j or {}).items() if k != "instance"}
                        refn = {k: v for k, v in refj.items() if k != "instance"}
                        if r.status_code != 404 or norm != refn:
                            bad.append(f"{meth} {p}{suffix} body={bool(body)} -> {r.status_code} {r.text[:80]}")
        assert not bad, bad[:10]
