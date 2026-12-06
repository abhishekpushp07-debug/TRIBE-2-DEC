"""Tribe 9 P3 · CS-005 backup email (REQ-19..REQ-25, JRN-10..JRN-13, Q-5, Q-6 for the new routes)."""
import asyncio
import random
import secrets
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from starlette.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.identity import accounts, email_otp, routes, security  # noqa: E402
from modules.identity.tests.support import H, app, client, code_from, ident, set_flag  # noqa: E402,F401
from modules.identity.tests.test_signout import bearer, sign_in  # noqa: E402
from tests.not_here import canonical, shape  # noqa: E402
from tests.test_t9_p2_lock import op, versions  # noqa: E402

M, ME, S = "/api/v1/auth/methods", "/api/v1/auth/me", "/api/v1/auth/session"


def b(r):
    return {**H, **bearer(r["access_token"])}


def add(tc, sink, me, email):
    n = len(sink)
    r = tc.post(f"{M}/email/request", headers=b(me), json={"email": email})
    if r.status_code != 200:
        return r
    assert len(sink) == n + 1 and "add this email" in sink[-1]["subject"]
    return tc.post(f"{M}/email/verify", headers=b(me), json={"email": email, "code": code_from(sink[-1])})


def test_jrn10_backup_email_listed_masked_and_opens_the_same_account(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        me = sign_in(tc, sink, "main@example.com").json()
        r = add(tc, sink, me, "Backup@Example.org")
        listed = tc.get(M, headers=b(me)).json()
        tc.post("/api/v1/auth/signout", headers=b(me))
        again = sign_in(tc, sink, "backup@example.org").json()
    assert r.status_code == 200 and [m["display"] for m in r.json()["methods"]] == ["m…@example.com", "b…@example.org"]
    assert listed == r.json() and listed["can_add_email"] is False and all(m["id"].startswith("mth_") for m in listed["methods"])
    assert "backup" not in str(listed).lower().replace("b…@", "")  # Q-4: never the full address
    assert again["account"]["id"] == me["account"]["id"]


def test_add_code_is_scoped_and_bound_to_the_session(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        me = sign_in(tc, sink, "scope@example.com").json()
        other = sign_in(tc, sink, "scope@example.com").json()  # same account, another session
        assert tc.post(f"{M}/email/request", headers=b(me), json={"email": "new@example.org"}).status_code == 200
        code = code_from(sink[-1])
        as_sign_in = tc.post("/api/v1/auth/email/verify", json={"email": "new@example.org", "code": code})
        other_session = tc.post(f"{M}/email/verify", headers=b(other), json={"email": "new@example.org", "code": code})
        mine = tc.post(f"{M}/email/verify", headers=b(me), json={"email": "new@example.org", "code": code})
        reuse = tc.post(f"{M}/email/verify", headers=b(me), json={"email": "new@example.org", "code": code})
    assert as_sign_in.status_code == 400 and other_session.status_code == 400  # not a sign-in code, not that session's
    assert mine.status_code == 200 and reuse.status_code == 400  # single use


def test_jrn11_owned_email_cap_and_last_method(ident):
    db, sink, google_users = ident
    with TestClient(app(), headers=H) as tc:
        a = sign_in(tc, sink, "owner-a@example.com").json()
        bb = sign_in(tc, sink, "owner-b@example.com").json()
        n = len(sink)
        owned = add(tc, sink, a, "owner-b@example.com")
        sent_for_owned = len(sink) - n  # the code was sent: the refusal came only after it
        own = add(tc, sink, a, "owner-a@example.com")
        assert add(tc, sink, a, "second-a@example.org").status_code == 200
        n = len(sink)
        third = tc.post(f"{M}/email/request", headers=b(a), json={"email": "third-a@example.org"})
        cap_sent = len(sink) - n
        only = tc.get(M, headers=b(bb)).json()["methods"]
        last = tc.delete(f"{M}/{only[0]['id']}", headers=b(bb))
        foreign = tc.delete(f"{M}/{only[0]['id']}", headers=b(a))
        made_up = tc.delete(f"{M}/mth_000000000000000000000000", headers=b(a))
        after_b = tc.get(M, headers=b(bb)).json()
    assert owned.status_code == 409 and owned.json()["title"] == accounts.CANT_ADD and sent_for_owned == 1
    assert own.status_code == 409 and own.json()["title"] == accounts.CANT_ADD
    assert third.status_code == 409 and third.json()["title"] == accounts.CAP and cap_sent == 0
    assert last.status_code == 409 and last.json()["title"] == accounts.LAST and after_b["methods"] == only
    assert foreign.status_code == made_up.status_code == 404
    assert shape(foreign, strict=True) == shape(made_up, strict=True) and foreign.json() == canonical(foreign.json()["instance"])


def test_google_cap_and_google_links_through_a_backup_email(ident):
    db, sink, google_users = ident
    with TestClient(app(), headers=H) as tc:
        me = sign_in(tc, sink, "g-main@example.com").json()
        assert add(tc, sink, me, "g-backup@example.org").status_code == 200
        google_users["sid-b"] = {"id": "g-sub-b", "email": "G-Backup@example.org"}
        t = tc.post("/api/v1/auth/google/exchange", json={"session_id": "sid-b"}).json()
        g = tc.post(S, json={"ticket": t["ticket"]}).json()
        methods = tc.get(M, headers=b(me)).json()
        google_users["sid-c"] = {"id": "g-sub-c", "email": "g-backup@example.org"}  # a second Google: over the cap
        t2 = tc.post("/api/v1/auth/google/exchange", json={"session_id": "sid-c"}).json()
    assert g["account"]["id"] == me["account"]["id"] and t["needs_age_confirmation"] is False
    assert [m["provider"] for m in methods["methods"]] == ["email_otp", "email_otp", "google"] and not methods["can_add_email"]
    assert t2["needs_age_confirmation"] is True  # not linked: a new person would have to confirm 18+ first
    assert db.identity_identities.count_documents({"account_id": me["account"]["id"]}) == 3


def test_removing_the_primary_email_moves_the_display_email_and_stops_it_opening_the_account(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        me = sign_in(tc, sink, "first@example.com").json()
        add(tc, sink, me, "keep@example.org")
        first = tc.get(M, headers=b(me)).json()["methods"][0]
        r = tc.delete(f"{M}/{first['id']}", headers=b(me))
        shown = tc.get(ME, headers=b(me)).json()["account"]["email_masked"]
        tc.post("/api/v1/auth/email/request", json={"email": "first@example.com"})
        v = tc.post("/api/v1/auth/email/verify", json={"email": "first@example.com", "code": code_from(sink[-1])}).json()
    assert r.status_code == 200 and [m["display"] for m in r.json()["methods"]] == ["k…@example.org"]
    assert shown == "k…@example.org" and v["needs_age_confirmation"] is True


def test_jrn13_versions_move_separately(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        me = sign_in(tc, sink, "ver@example.com").json()
        acc = me["account"]["id"]
        v0 = versions(db, acc)
        op(security.lock, acc, "test_drill", "op")
        v1 = versions(db, acc)
        op(security.unlock, acc, 1, "op")
        v2 = versions(db, acc)
        me = sign_in(tc, sink, "ver@example.com").json()
        add(tc, sink, me, "ver-b@example.org")
        v3 = versions(db, acc)
        mid = tc.get(M, headers=b(me)).json()["methods"][1]["id"]
        tc.delete(f"{M}/{mid}", headers=b(me))
        v4 = versions(db, acc)
    assert v0[:3] == (0, 0, "AGE_DECLARED")
    assert v1[:3] == (1, 0, "AGE_DECLARED") and v2[:3] == (2, 0, "AGE_DECLARED")
    assert v3[:3] == (2, 1, "AGE_DECLARED") and v4[:3] == (2, 2, "AGE_DECLARED")


def test_jrn12_q5_lock_wins_against_backup_sign_in_50_rounds(ident):
    """Each round: a backup-email sign-in completion and an operator lock start together. 0 sessions may stay alive."""
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        me = sign_in(tc, sink, "race@example.com").json()
        assert add(tc, sink, me, "race-b@example.org").status_code == 200
        tc.post("/api/v1/auth/signout", headers=b(me))
    acc = me["account"]["id"]

    async def rounds():
        d, out = routes.db(), {"refused": 0, "issued_then_revoked": 0, "alive": 0}
        async with client(app()) as c:
            d = routes.db()
            for i in range(50):
                t = secrets.token_urlsafe(32)
                await d.identity_tickets.insert_one({"_id": email_otp.digest("ticket", t), "provider": "email_otp",
                                                     "subject": "race-b@example.org", "email": "race-b@example.org",
                                                     "expires_at": datetime.now(timezone.utc) + timedelta(minutes=5)})
                async def late_lock():  # a jitter of 0-6 ms moves the lock across the whole completion
                    await asyncio.sleep(random.uniform(0, 0.006))
                    return await security.lock(d, acc, "test_drill", "op")
                r, lk = await asyncio.gather(c.post(S, json={"ticket": t}), late_lock())
                alive = await d.identity_sessions.count_documents({"account_id": acc, "revoked_at": None})
                out["alive"] += alive
                out["refused" if r.status_code == 403 else "issued_then_revoked"] += 1
                assert r.status_code in (200, 403), r.text
                assert (await security.unlock(d, acc, lk["security_version"], "op"))["refused"] is False
        return out
    out = asyncio.run(rounds())
    refused_audits = db.identity_audit.count_documents({"account_id": acc, "action": "sign_in_refused_locked"})
    assert out["alive"] == 0 and out["refused"] + out["issued_then_revoked"] == 50, out
    assert refused_audits >= out["refused"]  # every refused completion is audited (a fenced one too)
    print(f"\nQ-5: {out} refused_audits={refused_audits}")


def test_flag_off_methods_routes_are_the_canonical_404(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        me = sign_in(tc, sink, "moff@example.com").json()
        set_flag(db, "identity.backup_email", False)
        from modules.platform_flags import store
        store.reset_cache()
        ref = tc.delete(f"{M}/mth_made_up", headers=b(me))
        rs = [tc.get(M, headers=b(me)),
              tc.post(f"{M}/email/request", headers={**b(me), "content-type": "application/json"}, content=b"{bad"),
              tc.post(f"{M}/email/verify", headers=b(me), json={"email": "x@example.org", "code": "123456"})]
    for r in [ref] + rs:
        assert r.status_code == 404 and shape(r, strict=True) == shape(ref, strict=True), r.text
