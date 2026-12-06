"""JRN-53: grant replay, expiry, foreign grant, concurrent double use."""
import asyncio
from datetime import datetime, timedelta, timezone

from t16a import (live_users, live_reserve, live_put, live_db, code, stor, bulk, ident, run, signed_in,  # noqa: F401
                  reserve, send, problem, jpeg, UP, KB)
from modules.platform_storage import uploads


def test_live_foreign_and_expired_grant(live_users):
    (a1, h1), (a2, h2) = live_users
    g = live_reserve(h1).json()
    body = jpeg(2 * KB)
    r = live_put(h2, g["upload_id"], g["upload_grant"], body)  # another user's grant
    assert r.status_code == 403, r.text
    d = live_db()
    d.storage_grants.update_one({"_id": uploads.grant_digest(g["upload_grant"]), "owner": a1},
                                {"$set": {"expires_at": datetime.now(timezone.utc) - timedelta(seconds=5)}})
    r = live_put(h1, g["upload_id"], g["upload_grant"], body)
    assert r.status_code == 403 and code(r) == "grant_expired", r.text
    assert d.storage_assets.find_one({"_id": g["upload_id"]})["state"] == "reserved"


def test_replay_and_concurrent_double_use(stor, bulk):
    db, sink, fake = stor
    body = jpeg(4 * KB)

    async def go(c):
        auth = await signed_in(c, sink, "tscheck-t16a-j53@example.com")
        g = (await reserve(c, auth, size=len(body))).json()
        ok = await send(c, auth, g["upload_id"], g["upload_grant"], body)
        replay = await send(c, auth, g["upload_id"], g["upload_grant"], jpeg(4 * KB))
        g2 = (await reserve(c, auth, size=len(body))).json()
        race = await asyncio.gather(*[send(c, auth, g2["upload_id"], g2["upload_grant"], body) for _ in range(2)])
        return g, ok, replay, g2, race

    g, ok, replay, g2, race = run(go)
    assert ok.status_code == 200
    before = db.storage_assets.find_one({"_id": g["upload_id"]})["pinned"]
    problem(replay, 409, "grant_used")
    after = db.storage_assets.find_one({"_id": g["upload_id"]})
    assert after["rev"] == 1 and after["pinned"]["path"] == before["path"]
    assert sorted(r.status_code for r in race) == [200, 409], [r.text for r in race]
    a2 = db.storage_assets.find_one({"_id": g2["upload_id"]})
    assert a2["rev"] == 1 and len([p for p in fake.puts if g2["upload_id"] in p]) == 1
