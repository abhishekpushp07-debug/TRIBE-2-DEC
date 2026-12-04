"""T9-A row 4: JRN-7, REQ-8 old/imported session docs."""
from datetime import datetime, timedelta, timezone

import httpx

from devhelp import API, auth, make_account, run
from modules.identity.accounts import ulid


def test_legacy_rows():
    acc, ss = make_account("legacy", ["ios"])
    (s_cur, tok), = ss
    old = datetime.now(timezone.utc) - timedelta(days=90)
    ids = ["ses_" + ulid() + "A", "ses_" + ulid() + "B", "ses_" + ulid() + "C", "ses_" + ulid() + "D"]
    docs = [
        {"_id": ids[0], "account_id": acc, "device": "android", "created_at": old, "revoked_at": None},  # no last_used_at
        {"_id": ids[1], "account_id": acc, "device": "web", "last_used_at": old, "revoked_at": None},  # no created_at
        {"_id": ids[2], "account_id": acc, "device": "ios", "created_at": old, "last_used_at": old, "revoked_at": None,
         "label": "Bad\x00\x07label " + "y" * 45},
        {"_id": ids[3], "account_id": acc, "device": "toaster", "created_at": "2020-01-01", "last_used_at": "yesterday"},  # no revoked_at, bad types
    ]
    run(lambda d: d.identity_sessions.insert_many(docs))
    try:
        with httpx.Client(timeout=30) as c:
            orders = []
            for _ in range(3):
                r = c.get(f"{API}/auth/devices", headers=auth(tok))
                assert r.status_code == 200, r.text[:200]
                orders.append([d["id"] for d in r.json()["devices"]])
                byid = {d["id"]: d for d in r.json()["devices"]}
            assert orders[0] == orders[1] == orders[2]
            assert set(ids[:3]) <= set(byid) and s_cur in byid
            assert byid[ids[0]]["last_active"] == "earlier"
            assert byid[ids[1]]["created"] == "earlier"
            assert byid[ids[2]]["label"] is None
            if ids[3] in byid:
                assert byid[ids[3]]["device"] == "unknown" and byid[ids[3]]["created"] == "earlier"
            # paging with small pages over mixed rows: no dupes, no skips
            seen, cur = [], None
            for _ in range(10):
                b = c.get(f"{API}/auth/devices", params={"limit": 1, **({"cursor": cur} if cur else {})}, headers=auth(tok)).json()
                seen += [d["id"] for d in b["devices"]]
                cur = b["next_cursor"]
                if not cur:
                    break
            assert seen == orders[0], (seen, orders[0])
            print("ids3_listed:", ids[3] in byid)
    finally:
        run(lambda d: d.identity_sessions.delete_many({"_id": {"$in": ids}}))
