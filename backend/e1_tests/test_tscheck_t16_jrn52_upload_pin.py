"""JRN-52: reserve, upload and pin an avatar (live reserve + ONE real provider object of 32 KB under tribe/test/a)."""
import hashlib
import json
from datetime import datetime, timedelta, timezone

from t16a import (live_users, live_reserve, live_db, stor, ident, run, signed_in, reserve, send, KB)  # noqa: F401
from modules.platform_events import relay
from modules.platform_storage import crypto, provider, uploads


def test_live_reserve_returns_grant(live_users):
    acc, h = live_users[0]
    r = live_reserve(h, "image/png", 4 * KB)
    assert r.status_code == 201, r.text
    b = r.json()
    assert {"upload_id", "upload_grant", "expires_at"} <= set(b) and "tribe/" not in r.text
    ttl = datetime.fromisoformat(b["expires_at"].replace("Z", "+00:00")) - datetime.now(timezone.utc)
    assert timedelta(minutes=9) < ttl <= timedelta(minutes=10)
    a = live_db().storage_assets.find_one({"_id": b["upload_id"]})
    assert a["owner"] == acc and a["state"] == "reserved" and "pinned" not in a


def test_real_provider_pin_is_ciphertext(stor):
    db, sink, _ = stor
    provider.use(provider.Emergent())
    body = b"\xff\xd8\xff\xe0" + b"tscheck-t16a-" * 2600
    body = body[:32 * KB]

    async def go(c):
        auth = await signed_in(c, sink, "tscheck-t16a-real@example.com")
        r1 = await reserve(c, auth, size=len(body))
        assert r1.status_code == 201, r1.text
        g = r1.json()
        r2 = await send(c, auth, g["upload_id"], g["upload_grant"], body)
        assert r2.status_code == 200, r2.text
        p = db.storage_assets.find_one({"_id": g["upload_id"]})["pinned"]
        raw = await provider.current().get(p["path"])
        d = uploads.db()
        f = await relay.acquire(d, "tscheck-t16a", 30)
        await relay.relay_once(d, f)
        await relay.release(d, "tscheck-t16a", f)
        return g, r1, r2, raw

    g, r1, r2, raw = run(go)
    out = r2.json()
    assert out["status"] == "ready" and out["rev"] == 1 and out["size"] == len(body)
    assert out["sha256"] == hashlib.sha256(body).hexdigest()
    assert "tribe/" not in r1.text + r2.text
    a = db.storage_assets.find_one({"_id": g["upload_id"]})
    p = a["pinned"]
    assert a["state"] == "ready" and p["path"].startswith("tribe/test/") and p["wrapped_key"] and p["nonce"] and p["kid"]
    assert raw != body and not raw.startswith(b"\xff\xd8") and b"tscheck-t16a-" not in raw
    assert crypto.open_(raw, p["nonce"], p["wrapped_key"], p["kid"], g["upload_id"], 1) == body
    ev = db.events_outbox.find_one({"entity_id": g["upload_id"]})
    assert ev and ev["type"] == "storage.asset_ready"
    assert "path" not in json.dumps(ev, default=str) and "sha256" not in ev
