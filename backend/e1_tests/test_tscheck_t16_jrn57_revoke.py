"""JRN-57: owner revoke (idempotent) and T14 watermark refuse outstanding grants; revoke between fetch and send sends nothing."""
from t16b import _close_clients, ident, rd, stor, bulk, run, signed_in, grant, fetch, uploaded, canonical_404, A  # noqa: F401
from modules.platform_events import restrictions
from modules.platform_storage import reads, uploads


def test_revoke_and_watermark(rd):
    db, sink, fake = rd

    async def go(c):
        a = await signed_in(c, sink, "tscheck-t16b-j57a@example.com")
        b = await signed_in(c, sink, "tscheck-t16b-j57b@example.com", "9.9.9.22")
        aa, _ = await uploaded(c, a)
        ba, _ = await uploaded(c, b)
        ga = [(await grant(c, a, aa)).json()["read_grant"] for _ in range(5)]
        gb = [(await grant(c, b, ba)).json()["read_grant"] for _ in range(5)]
        r1 = await c.post(f"{A}/{aa}/revoke", headers=a)
        r2 = await c.post(f"{A}/{aa}/revoke", headers=a)
        restrictions.restrict(db, db.storage_assets.find_one({"_id": ba})["owner"], "erasure", "tests")
        after = [await fetch(c, a, aa, g) for g in ga] + [await fetch(c, b, ba, g) for g in gb]
        new = [await grant(c, a, aa), await grant(c, b, ba)]
        # revoke injected between fetch and send
        cc = await signed_in(c, sink, "tscheck-t16b-j57c@example.com", "9.9.9.23")
        ca, _ = await uploaded(c, cc)
        owner = db.storage_assets.find_one({"_id": ca})["owner"]
        g = (await grant(c, cc, ca)).json()["read_grant"]
        d = uploads.db()
        try:
            body, _ = await reads.read(d, owner, ca, g, checkpoint=lambda: reads.revoke(d, ca, "system"))
            mid = len(body)
        except uploads.Problem as e:
            mid = e.status
        return r1, r2, after, new, mid

    r1, r2, after, new, mid = run(go)
    assert r1.status_code == 200 and r1.json()["status"] == "revoked" and r2.status_code == 200
    assert all(canonical_404(x, str(x.request.url.path)) for x in after)
    assert sum(len(x.content) for x in after if x.status_code == 200) == 0
    assert [n.status_code for n in new] == [404, 404]
    assert mid == 404
