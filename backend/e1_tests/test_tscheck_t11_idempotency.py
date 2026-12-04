"""T11-A · JRN-1..3 / REQ-1..6, Q-1, Q-2: Idempotency-Key on identity mutations, live over HTTP (:8001)."""
import asyncio
import secrets
import uuid

import httpx
import pytest

import devhelp as dh

API = dh.API
CREATED = []


@pytest.fixture(scope="module", autouse=True)
def _cleanup():
    yield
    dh.delete_accounts(CREATED)


def acct(label, devs):
    aid, ss = dh.make_account(f"t11i-{label}", devs)
    CREATED.append(aid)
    return aid, ss


def key():
    return "tscheck-" + secrets.token_hex(12)


def hk(tok, k):
    return {**dh.auth(tok), "Idempotency-Key": k}


async def _five(method, url, headers, json=None):
    """3 concurrent + 2 sequential repeats of the same request."""
    async with httpx.AsyncClient(timeout=30) as c:
        go = lambda: c.request(method, url, headers=headers, json=json)  # noqa: E731
        burst = await asyncio.gather(go(), go(), go())
        seq = [await go(), await go()]
    return list(burst) + seq


def _one_effect(rs):
    fresh = [r for r in rs if r.status_code < 300 and r.headers.get("idempotent-replayed") != "true"]
    replays = [r for r in rs if r.headers.get("idempotent-replayed") == "true"]
    busy = [r for r in rs if r.status_code == 409 and r.json().get("code") == "idempotency_in_progress"]
    assert len(fresh) == 1, [(r.status_code, r.headers.get("idempotent-replayed"), r.text[:80]) for r in rs]
    assert len(fresh) + len(replays) + len(busy) == 5, [(r.status_code, r.text[:80]) for r in rs]
    for r in replays:
        assert (r.status_code, r.content) == (fresh[0].status_code, fresh[0].content)
    for r in busy:
        assert r.headers.get("retry-after"), r.headers
    assert rs[-1].headers.get("idempotent-replayed") == "true"  # sequential ones always replay
    return fresh[0], len(replays), len(busy)


def test_rename_one_effect_conflict_and_cross_actor():
    _, [(s1, t1), (s2, _)] = acct("rename", ["ios", "web"])
    k = key()
    first, nrep, nbusy = _one_effect(asyncio.run(_five("PATCH", f"{API}/auth/devices/{s2}", hk(t1, k), {"label": "Lab Phone"})))
    assert first.status_code == 200 and first.json()["label"] == "Lab Phone"
    print("rename 5x:", first.status_code, "replays", nrep, "in_progress", nbusy)
    with httpx.Client(timeout=20) as c:
        r = c.patch(f"{API}/auth/devices/{s2}", json={"label": "Other"}, headers=hk(t1, k))
        assert r.status_code == 409 and r.json()["code"] == "idempotency_conflict", r.text[:200]
        assert r.headers["content-type"].startswith("application/problem+json")
        assert dh.session_doc(s2)["label"] == "Lab Phone"  # state unchanged
        # actor B reusing A's key on B's own device: runs fresh for B, never A's stored answer
        _, [(b1, tb), (b2, _)] = acct("rename-b", ["ios", "web"])
        rb = c.patch(f"{API}/auth/devices/{b2}", json={"label": "Lab Phone"}, headers=hk(tb, k))
        assert rb.status_code == 200 and rb.headers.get("idempotent-replayed") is None, rb.text[:200]
        assert rb.json()["id"] if "id" in rb.json() else True
        # B tries A's device with A's key: must not get A's replay (404/403-style refusal, not 200 replay)
        rx = c.patch(f"{API}/auth/devices/{s2}", json={"label": "Lab Phone"}, headers=hk(tb, k))
        assert rx.headers.get("idempotent-replayed") is None and rx.status_code >= 400, (rx.status_code, rx.text[:200])
        # invalid key formats -> canonical 400 problem, no effect
        for bad in ["short", "x" * 65, "bad key with spaces!!", "ünïcødé-ünïcødé-ü"]:
            try:
                rr = c.patch(f"{API}/auth/devices/{s2}", json={"label": "Nope"}, headers={**dh.auth(t1), "Idempotency-Key": bad})
            except Exception:  # non-latin header rejected client-side; skip
                continue
            assert rr.status_code == 400 and rr.json()["code"] == "invalid_idempotency_key", (bad, rr.status_code, rr.text[:120])
            assert rr.headers["content-type"].startswith("application/problem+json")
        assert dh.session_doc(s2)["label"] == "Lab Phone"
        # no header -> behaves as before
        rn = c.patch(f"{API}/auth/devices/{s2}", json={"label": "Plain"}, headers=dh.auth(t1))
        assert rn.status_code == 200 and rn.headers.get("idempotent-replayed") is None
        assert dh.session_doc(s2)["label"] == "Plain"


def test_device_end_one_effect():
    _, [(s1, t1), (s2, _)] = acct("end", ["ios", "web"])
    first, nrep, nbusy = _one_effect(asyncio.run(_five("DELETE", f"{API}/auth/devices/{s2}", hk(t1, key()))))
    assert first.status_code == 200 and dh.session_doc(s2)["revoked_at"] is not None, first.text[:200]
    with httpx.Client(timeout=20) as c:  # without a key, a second end is refused: replays really were replays
        assert c.delete(f"{API}/auth/devices/{s2}", headers=dh.auth(t1)).status_code == 404
    print("end 5x:", first.status_code, first.text[:80], "replays", nrep, "busy", nbusy)


def test_signout_others_one_effect_and_conflict():
    _, ss = acct("others", ["ios", "web", "android", "web"])
    (s1, t1) = ss[0]
    k = key()
    first, nrep, nbusy = _one_effect(asyncio.run(_five("POST", f"{API}/auth/devices/signout-others", hk(t1, k))))
    assert first.status_code == 200 and first.json()["ended"] == 3, first.text[:200]
    assert all(dh.session_doc(s)["revoked_at"] is not None for s, _ in ss[1:])
    assert dh.session_doc(s1)["revoked_at"] is None
    with httpx.Client(timeout=20) as c:
        r = c.post(f"{API}/auth/devices/signout-others", json={"x": 1}, headers=hk(t1, k))
        assert r.status_code == 409 and r.json()["code"] == "idempotency_conflict", r.text[:200]
    print("signout-others 5x: ended", first.json()["ended"], "replays", nrep, "busy", nbusy)


def test_backup_add_and_remove_one_effect():
    _, [(s1, t1)] = acct("backup", ["ios"])
    email = f"delivered+tscheck-t11i-bk-{uuid.uuid4().hex[:8]}@resend.dev"
    code = dh.scoped_code(email, s1)
    with httpx.Client(timeout=20) as c:
        m0 = c.get(f"{API}/auth/methods", headers=dh.auth(t1))
        if m0.status_code == 404:
            pytest.skip("backup methods flag off on this pod")
    first, nrep, nbusy = _one_effect(asyncio.run(_five("POST", f"{API}/auth/methods/email/verify", hk(t1, key()),
                                                        {"email": email, "code": code})))
    assert first.status_code == 200, first.text[:200]
    methods = first.json()["methods"]
    added = [m for m in methods if m.get("kind", m.get("type")) != "primary" and m not in m0.json()["methods"]]
    assert len(methods) == len(m0.json()["methods"]) + 1, methods
    mid = added[0]["id"]
    rem, nrep2, nbusy2 = _one_effect(asyncio.run(_five("DELETE", f"{API}/auth/methods/{mid}", hk(t1, key()))))
    assert rem.status_code == 200 and len(rem.json()["methods"]) == len(m0.json()["methods"]), rem.text[:200]
    with httpx.Client(timeout=20) as c:
        assert c.delete(f"{API}/auth/methods/{mid}", headers=dh.auth(t1)).status_code == 404
    print("backup add replays", nrep, "busy", nbusy, "| remove replays", nrep2, "busy", nbusy2)


def test_signout_one_effect():
    _, [(s1, t1), (s2, t2)] = acct("signout", ["ios", "web"])
    first, nrep, nbusy = _one_effect(asyncio.run(_five("POST", f"{API}/auth/signout", hk(t1, key()))))
    assert first.status_code == 200 and dh.session_doc(s1)["revoked_at"] is not None, first.text[:200]
    assert dh.session_doc(s2)["revoked_at"] is None  # only this device
    print("signout 5x:", first.status_code, "replays", nrep, "busy", nbusy)
