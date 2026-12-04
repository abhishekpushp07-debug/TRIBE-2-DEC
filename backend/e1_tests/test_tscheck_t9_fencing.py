import asyncio
import uuid

import httpx

from devhelp import API, H, make_account, run
from t9b import account, acc_email, audits, lock, make_ticket, unlock


def _start(acc):
    with httpx.Client(timeout=20) as c:
        return c.post(f"{API}/auth/session", json={"ticket": make_ticket(acc_email(acc)), "age_confirmed": True}, headers=H)


def test_fencing_stale_and_replayed_unlock():
    acc, _ = make_account("fence", ["ios"])
    rc, out, _ = lock(acc)
    n = out["security_version"]
    rc, out, _ = unlock(acc, n - 1)
    assert rc == 2 and out["refused"] and out["state"] == "LOCKED"
    assert account(acc)["security_state"] == "LOCKED"
    assert any(a["action"] == "unlock_refused" and a["expected_version"] == n - 1 for a in audits(acc))
    rc, out, _ = unlock(acc, n)
    assert rc == 0 and out["state"] == "ACTIVE" and out["security_version"] == n + 1
    s = _start(acc)
    assert s.status_code == 200, s.status_code
    rc, out, _ = lock(acc)
    assert out["security_version"] == n + 2
    rc, out, _ = unlock(acc, n)  # replay
    assert rc == 2 and out["refused"] and account(acc)["security_state"] == "LOCKED"
    assert sum(a["action"] == "unlock_refused" for a in audits(acc)) == 2
    assert _start(acc).status_code == 403
    unlock(acc, n + 2)


def test_concurrent_unlocks_one_wins():
    from modules.identity import security
    acc, _ = make_account("fencerace", ["ios"])
    n = lock(acc)[1]["security_version"]

    async def f(d):
        return await asyncio.gather(*[security.unlock(d, acc, n, "tscheck-op") for _ in range(2)])
    res = run(f)
    assert sorted(r["refused"] for r in res) == [False, True], res
    assert account(acc)["security_version"] == n + 1 and account(acc)["security_state"] == "ACTIVE"
