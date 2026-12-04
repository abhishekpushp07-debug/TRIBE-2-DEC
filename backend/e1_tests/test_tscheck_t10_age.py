"""T10-C T10-R2 / D-39 item 7: existing accounts with unknown or unconfirmed age confirm 18+ again at sign-in."""
import devhelp
import t10c as X


def setup(age):
    aid, [(sid, tok)] = devhelp.make_account(f"age{age[:4].lower()}", ["ios"])
    devhelp.run(lambda d: d.identity_accounts.update_one({"_id": aid}, {"$set": {"age_state": age, "security_version": 2, "identities_version": 3}}))
    return aid, sid, tok, X.acc_doc(aid)["email"]


def sessions_of(aid):
    return devhelp.run(lambda d: d.identity_sessions.count_documents({"account_id": aid}))


def test_reconfirm_unknown_and_unconfirmed():
    for age in ("teen_verified", "AGE_UNCONFIRMED"):
        aid, sid, tok, addr = setup(age)
        before, n0 = X.acc_doc(aid), sessions_of(aid)
        tk = X.ticket(addr)
        r = X.session("new", tk, age=None)
        assert r.status_code == 409 and r.json().get("needs_age_confirmation") is True, (age, r.text[:200])
        r = X.session("new", tk, age=False)
        assert r.status_code == 403 and r.json().get("under_18") is True, (age, r.text[:200])
        print(age, "decline:", r.status_code, r.json()["title"][:80])
        assert X.acc_doc(aid) is not None and X.acc_doc(aid)["age_state"] == age and sessions_of(aid) == n0
        assert X.call("new", "GET", "/auth/me", tok).status_code == 200  # existing session kept
        assert X.session("new", tk, age=True).status_code == 400  # declined ticket is spent
        r = X.session("new", X.ticket(addr), age=True)
        assert r.status_code == 200 and r.json()["account"]["id"] == aid, r.text[:200]
        after = X.acc_doc(aid)
        assert after["age_state"] == "AGE_DECLARED"
        for k in ("security_version", "identities_version", "schema_v"):
            assert after.get(k) == before.get(k), (k, before.get(k), after.get(k))
        r = X.session("new", X.ticket(addr), age=None)
        assert r.status_code == 200, r.text[:200]  # next sign-in: no prompt
        print(age, "ok sv", after.get("security_version"), "iv", after.get("identities_version"))


def test_confirmed_account_no_prompt():
    aid, _, _, addr = setup("AGE_DECLARED")
    r = X.session("new", X.ticket(addr), age=None)
    assert r.status_code == 200 and r.json()["account"]["id"] == aid


def test_locked_unknown_age_sees_lock_first():
    aid, _, _, addr = setup("teen_verified")
    lk = X.cli("lock", "--account", aid, "--reason", "owner_request")
    assert lk.get("security_state") == "LOCKED" or "error" not in lk, lk
    r = X.session("new", X.ticket(addr), age=None)
    print("locked+unknown age:", r.status_code, r.json().get("title", "")[:80])
    assert r.status_code == 403 and r.json().get("locked") is True and not r.json().get("needs_age_confirmation")
    assert X.acc_doc(aid)["age_state"] == "teen_verified"
    r = X.session("new", X.ticket(addr), age=True)
    assert r.status_code == 403 and r.json().get("locked") is True
    assert X.acc_doc(aid)["age_state"] == "teen_verified"  # no age write for a locked account
