"""T10-C JRN-3 / REQ-5, REQ-13, Q-4: T9-C1 (:8003) and current (:8001) on the same DB, interleaved; then catch-up to v1."""
import subprocess

import pytest

import devhelp
import t10c as X
from modules.identity import accounts

pytestmark = pytest.mark.skipif(not X.old_up(), reason="old binary not running on :8003")
NEW_FIELDS = {"schema_v", "security_version", "identities_version", "security_state"}
ALLOWED_GONE = {"lock_reason"}


class Flow:
    def __init__(self):
        self.steps, self.err5xx, self.errors, self.lost, self.keys = 0, 0, [], [], set()

    def r(self, side, *a, expect=None, **kw):
        r = X.call(side, *a, **kw)
        self.steps += 1
        if r.status_code >= 500:
            self.err5xx += 1
        if expect is not None and r.status_code != expect:
            self.errors.append(f"{side} {a[0]} {a[1]} -> {r.status_code} want {expect}: {r.text[:120]}")
        return r

    def snap(self, aid, step):
        now = set(X.acc_doc(aid) or {})
        gone = (self.keys - now) - ALLOWED_GONE
        if gone:
            self.lost.append(f"{step}: {sorted(gone)}")
        self.keys = now


def one_account(first, f: Flow):
    a, b = first, ("new" if first == "old" else "old")
    addr = X.email(f"mix{first}")
    s1 = X.session(a, X.ticket(addr), device="ios")
    f.steps += 1
    assert s1.status_code == 200, s1.text[:200]
    aid, t1, sid1 = s1.json()["account"]["id"], s1.json()["access_token"], s1.json()["session_id"]
    f.snap(aid, "create")
    for side in (a, b):
        f.r(side, "GET", "/auth/me", t1, expect=200)
    s2 = X.session(b, X.ticket(addr), device="android")
    f.steps += 1
    assert s2.status_code == 200, s2.text[:200]
    t2, sid2, rt2 = s2.json()["access_token"], s2.json()["session_id"], s2.json()["refresh_token"]
    f.snap(aid, "second-device")
    if not {"schema_v"} <= f.keys and first == "new":
        f.errors.append("new binary did not write schema_v")
    lst = f.r(a, "GET", "/auth/devices", t1, expect=200)
    assert {d["id"] for d in lst.json()["devices"]} >= {sid1, sid2}
    f.r(b, "PATCH", f"/auth/devices/{sid2}", t1, expect=200, json={"label": "tscheck phone"})
    lst = f.r(a, "GET", "/auth/devices", t2, expect=200)
    assert any(d["id"] == sid2 and d["label"] == "tscheck phone" for d in lst.json()["devices"])
    f.snap(aid, "rename")
    # backup identity in-process (no sink codes), list + remove across binaries
    backup = X.email(f"bk{first}")
    devhelp.run(lambda d: accounts.add_email(d, aid, backup))
    f.snap(aid, "add-backup")
    m = f.r(b, "GET", "/auth/methods", t1, expect=200).json()
    f.r(a, "GET", "/auth/methods", t1, expect=200)
    bk = [x for x in m["methods"] if x.get("id") and not x.get("primary", False)] if "methods" in m else []
    if bk:
        f.r(a, "DELETE", f"/auth/methods/{bk[-1]['id']}", t1, expect=200)
        f.snap(aid, "remove-backup")
    else:
        f.errors.append(f"backup method not listed: keys={list(m)}")
    # refresh on each binary
    rr = f.r(a, "POST", "/auth/refresh", json={"refresh_token": rt2}, expect=200)
    t2 = rr.json().get("access_token", t2)
    f.r(b, "GET", "/auth/me", t2, expect=200)
    # end device 2 on b, its token dead on a
    f.r(b, "DELETE", f"/auth/devices/{sid2}", t1, expect=200)
    f.r(a, "GET", "/auth/me", t2, expect=401)
    f.snap(aid, "end-device")
    # lock via CURRENT CLI, enforced by both
    lk = X.cli("lock", "--account", aid, "--reason", "owner_request")
    f.steps += 1
    f.snap(aid, "lock")
    for side in ("old", "new"):
        r = f.r(side, "GET", "/auth/me", t1)
        if r.status_code not in (401, 403):
            f.errors.append(f"{side} /me after lock -> {r.status_code}")
        r = X.session(side, X.ticket(addr))
        f.steps += 1
        if r.status_code != 403:
            f.errors.append(f"{side} sign-in while locked -> {r.status_code}")
    sv = X.acc_doc(aid).get("security_version")
    ul = X.cli("unlock", "--account", aid, "--expected-version", str(sv))
    f.steps += 1
    s3 = X.session(b, X.ticket(addr))
    f.steps += 1
    if s3.status_code != 200:
        f.errors.append(f"{b} sign-in after unlock -> {s3.status_code} lock={lk} unlock={ul}")
    f.snap(aid, "unlock+signin")
    return aid


def test_mixed_old_and_new_binaries():
    f = Flow()
    ids = []
    for first in ("old", "new", "old", "new"):
        f.keys = set()
        ids.append(one_account(first, f))
    docs = [X.acc_doc(i) for i in ids]
    print("steps", f.steps, "5xx", f.err5xx, "errors", f.errors, "lost", f.lost)
    print("schema_v per account", [(i[-6:], d.get("schema_v"), sorted(NEW_FIELDS & set(d))) for i, d in zip(ids, docs)])
    assert f.err5xx == 0 and not f.errors and not f.lost


def test_catch_up_lifts_v0_to_v1():
    print("below v1 before rerun", devhelp.run(lambda d: d.identity_accounts.count_documents(
        {"$or": [{"schema_v": {"$exists": False}}, {"schema_v": {"$lt": 1}}]})))
    p = subprocess.run(["/root/.venv/bin/python", "-m", "modules.platform_schema.cli", "rerun",
                        "identity.0011_backfill_accounts_v1"], cwd="/app/backend", capture_output=True, text=True, timeout=180)
    print("rerun rc", p.returncode, p.stdout[-400:], p.stderr[-200:])
    below = devhelp.run(lambda d: d.identity_accounts.count_documents(
        {"$or": [{"schema_v": {"$exists": False}}, {"schema_v": {"$lt": 1}}]}))
    print("below v1 after rerun", below)
    assert p.returncode == 0 and below == 0
