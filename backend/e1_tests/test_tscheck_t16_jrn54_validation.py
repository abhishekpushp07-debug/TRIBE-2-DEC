"""JRN-54: bad type, size and magic bytes (live, nothing reaches the provider) + flag off (test db)."""
import httpx

from t16a import (live_users, live_reserve, live_put, live_db, code, LIVE, stor, ident, run, signed_in,  # noqa: F401
                  reserve, send, problem, jpeg, png, UP, KB, MB)
from modules.platform_flags import cli as flags_cli, store
from modules.platform_storage import uploads


def test_live_refusals(live_users):
    acc, h = live_users[0]
    r = live_reserve(h, "image/gif")
    assert r.status_code == 415 and code(r) == "type_not_allowed", r.text
    r = live_reserve(h, "image/jpeg", 5 * MB + 1)
    assert r.status_code == 413 and code(r) == "too_large", r.text
    anon = httpx.post(LIVE, json={"purpose": "avatar", "content_type": "image/jpeg", "size": 10},
                      headers={"x-tribe-app-version": "1.0.0"})
    assert anon.status_code == 401
    g = live_reserve(h, "image/jpeg", 2 * KB).json()
    r = live_put(h, g["upload_id"], g["upload_grant"], jpeg(2 * KB - 10))
    assert r.status_code == 400 and code(r) == "size_mismatch", r.text
    r = live_put(h, g["upload_id"], g["upload_grant"], png(2 * KB))  # PNG bytes declared as JPEG
    assert r.status_code == 415 and code(r) == "type_mismatch", r.text
    d = live_db()
    gr = d.storage_grants.find_one({"_id": uploads.grant_digest(g["upload_grant"])})
    a = d.storage_assets.find_one({"_id": g["upload_id"]})
    assert gr["state"] == "issued" and a["state"] == "reserved" and "pinned" not in a and a.get("attempts") == []


def test_flag_off_canonical_404(stor):
    db, sink, _ = stor

    async def go(c):
        auth = await signed_in(c, sink, "tscheck-t16a-j54@example.com")
        flags_cli.set_rule(db, "platform.storage_uploads", "environment", "preview", False, "tscheck", "off")
        store.reset_cache()
        return await reserve(c, auth), await c.put(f"{UP}/ast_X", content=b"x", headers={**auth, "x-upload-grant": "g"})

    for r in run(go):
        assert r.status_code == 404 and r.json()["title"] == "Not Found", r.text
