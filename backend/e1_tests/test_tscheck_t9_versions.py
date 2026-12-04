from devhelp import make_account, run
from t9b import account, lock, unlock


def _strip(doc):
    return {k: v for k, v in doc.items() if k not in ("security_version", "security_state", "lock_reason", "policy_epoch",
                                                 "pending_events", "relay_fence")}  # T13: event bookkeeping


def test_only_security_fields_move():
    acc, _ = make_account("ver", ["ios"])
    before = account(acc)
    n = lock(acc)[1]["security_version"]
    mid = account(acc)
    assert mid["security_state"] == "LOCKED" and mid["security_version"] == before.get("security_version", 0) + 1
    assert unlock(acc, n)[0] == 0
    after = account(acc)
    for k in ("identities_version", "age_state"):
        assert before.get(k) == mid.get(k) == after.get(k), k
    assert _strip(before) == _strip(mid) == _strip(after)


def test_pre_tribe9_account_is_version_zero():
    acc, _ = make_account("legacy", ["ios"])
    run(lambda d: d.identity_accounts.update_one({"_id": acc}, {"$unset": {"security_version": "", "identities_version": "", "security_state": ""}}))
    doc = account(acc)
    assert "security_version" not in doc and "identities_version" not in doc
    rc, out, _ = lock(acc)
    assert rc == 0 and out["security_version"] == 1
    rc, out, _ = unlock(acc, 1)
    assert rc == 0 and out["state"] == "ACTIVE" and out["security_version"] == 2
    assert "identities_version" not in account(acc)
