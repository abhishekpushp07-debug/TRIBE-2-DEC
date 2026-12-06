"""JRN-56: owner read grant + media bytes/headers; every refusal is the canonical 404; 401; tampered tag 503."""
import json
from datetime import datetime, timedelta, timezone
import httpx
from t16b import _close_clients, ident, rd, stor, bulk, run, signed_in, reserve, send, png, jpeg, grant, fetch, uploaded, canonical_404, KB, M  # noqa: F401
from modules.platform_storage import uploads


def test_owner_read_and_refusals(rd):
    db, sink, fake = rd

    async def go(c):
        o = await signed_in(c, sink, "tscheck-t16b-j56o@example.com")
        x = await signed_in(c, sink, "tscheck-t16b-j56x@example.com", "9.9.9.21")
        aid, body = await uploaded(c, o, png(2 * KB), "image/png")
        g = await grant(c, o, aid)
        gj = g.json()
        ok = await fetch(c, o, aid, gj["read_grant"])
        uses = [(await fetch(c, o, aid, gj["read_grant"])).status_code for _ in range(3)]
        ref = {"other_grant": await grant(c, x, aid),
               "other_uses_owner_grant": await fetch(c, x, aid, (await grant(c, o, aid)).json()["read_grant"]),
               "missing": await fetch(c, o, aid, None), "wrong": await fetch(c, o, aid, "z" * 43),
               "ghost": await grant(c, o, "ast_" + "1" * 26)}
        g2 = (await grant(c, o, aid)).json()["read_grant"]
        await uploads.db().storage_grants.update_one({"_id": uploads.grant_digest(g2)},
                                                     {"$set": {"expires_at": datetime.now(timezone.utc) - timedelta(seconds=1)}})
        ref["expired"] = await fetch(c, o, aid, g2)
        rid = (await reserve(c, o, size=10)).json()["upload_id"]
        ref["not_ready"] = await grant(c, o, rid)
        signed_out = await c.get(f"{M}/{aid}", headers={"x-read-grant": gj["read_grant"]})
        # tamper
        aid2, _ = await uploaded(c, o, jpeg(2 * KB))
        p = db.storage_assets.find_one({"_id": aid2})["pinned"]["path"]
        ct, t = fake.objects[p]
        fake.objects[p] = (ct[:-1] + bytes([ct[-1] ^ 1]), t)
        tam = await fetch(c, o, aid2, (await grant(c, o, aid2)).json()["read_grant"])
        return aid, body, g, gj, ok, uses, ref, signed_out, tam

    aid, body, g, gj, ok, uses, ref, so, tam = run(go)
    assert g.status_code == 201 and gj["max_uses"] == 3
    ttl = (datetime.fromisoformat(gj["expires_at"]) - datetime.now(timezone.utc)).total_seconds()
    assert 45 < ttl <= 60
    assert ok.status_code == 200 and ok.content == body
    h = ok.headers
    assert h["cache-control"] == "private, no-store" and h["x-content-type-options"] == "nosniff"
    assert h["content-type"] == "image/png" and h["content-disposition"] == f'inline; filename="avatar-{aid}.png"'
    assert "tribe/" not in json.dumps(dict(h))
    assert uses == [200, 200, 404]
    unknown = httpx.post("http://localhost:8001/api/v1/tscheck-no-such-route", timeout=10)  # live, no write
    assert unknown.status_code == 404 and unknown.headers["content-type"] == "application/problem+json"
    for k, r in ref.items():
        assert canonical_404(r, str(r.request.url.path)), k
        u = unknown.json(); u["instance"] = r.json()["instance"]
        assert r.json() == u, k  # same shape as unknown route
    assert so.status_code == 401
    assert tam.status_code == 503 and tam.content and b"\xff\xd8" not in tam.content
