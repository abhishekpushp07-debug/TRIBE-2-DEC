"""T17-C · JRN-74..JRN-77 avatar: in-process over ASGI with the FAKE store (no real provider writes), plus live :8001
probes that write nothing to the provider (bogus upload id, ghost asset grant)."""
import io
import sys

import httpx
import pytest
from PIL import Image

sys.path.insert(0, "/app/backend/e1_tests")
import t17  # noqa: E402

from tests.test_t17_p3_avatar import (  # noqa: E402,F401
    AV, ME, World, av, grant, image, me_id, metadata_of, prof, rd, read_avatar, run, set_av, signed_in, upload,
    ident, stor, bulk)
from modules.profile import avatar  # noqa: E402
from tests.test_t16_p1_uploads import reserve, send  # noqa: E402
from modules.profile import store  # noqa: E402
from modules.policy import providers  # noqa: E402
from modules.policy.providers import CampusMembership  # noqa: E402

GHOST = "ast_" + "0" * 26


def _png(size):
    out = io.BytesIO()
    Image.new("RGB", size, (1, 2, 3)).save(out, "PNG")
    return out.getvalue()


def test_jrn74_swap_serves_clean_webp_and_revokes_old_and_original(av):
    db, sink, fake = av

    async def go(c):
        auth = await signed_in(c, sink, "tscheck-e74@example.com")
        await c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {"display_name": {"value": "tscheck-e74"}}})
        r1 = await set_av(c, auth, image(size=(2000, 1500)))
        a1 = r1.json()["fields"]["avatar"]["value"]["asset_id"]
        orig2 = await upload(c, auth, image(size=(300, 300), seed=7))
        rev = (await c.get(ME, headers=auth)).json()["profile_rev"]
        r2 = await c.post(AV, headers=auth, json={"upload_id": orig2, "profile_rev": rev})
        a2 = r2.json()["fields"]["avatar"]["value"]["asset_id"]
        g = await grant(c, auth, a2)
        url = f"/api/v1/storage/media/{a2}"
        body = await c.get(url, headers={**auth, "x-read-grant": g.json()["read_grant"]})
        no_hdr = await c.get(url, headers=auth)
        return dict(r1=r1, a1=a1, a1_grant=(await grant(c, auth, a1)).status_code, a2=a2, g=g, body=body,
                    no_hdr=no_hdr.status_code, orig_grant=(await grant(c, auth, orig2)).status_code)
    o = run(go)
    print("JRN-74", o["r1"].status_code, o["a1_grant"], o["orig_grant"], o["body"].status_code, o["body"].headers.get("content-type"))
    m1 = None
    assert o["r1"].status_code == 200 and o["body"].status_code == 200
    assert o["body"].headers["content-type"] == "image/webp"
    m = metadata_of(o["body"].content)
    assert max(m["size"]) <= 1024 and m["leaks"] == [] and m["exif_tags"] == 0 and m["info"] == []
    assert o["a1_grant"] == 404, "old avatar must be revoked after swap"
    assert o["orig_grant"] == 404, "original must never be granted"
    assert o["no_hdr"] == 404 and o["g"].json()["read_grant"] not in str(o["g"].request.url)
    assert db.storage_assets.find_one({"_id": o["a1"]})["state"] == "revoked" and m1 is None


@pytest.mark.parametrize("case,declared,code", [
    ("corrupt", "image/jpeg", "avatar_corrupt"),
    ("disguised", "image/png", "avatar_type_mismatch"),
    ("huge", "image/png", "avatar_too_large_image")])
def test_jrn75_refusal_keeps_prior_avatar(av, case, declared, code):
    db, sink, fake = av
    raw = {"corrupt": b"\xff\xd8\xff\xe0" + b"\x00tscheck" * 64,
           "disguised": image("JPEG", (64, 64), meta=False),
           "huge": _png((4100, 8))}[case]

    async def go(c):
        auth = await signed_in(c, sink, f"tscheck-e75{case}@example.com")
        owner = await me_id(c, auth)
        await c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {"display_name": {"value": "tscheck-e75"}}})
        a1 = (await set_av(c, auth, image(size=(100, 100)))).json()["fields"]["avatar"]["value"]["asset_id"]
        ready_before = db.storage_assets.count_documents({"owner": owner, "state": "ready"})
        if case == "disguised":  # the upload sniff refuses first (415); the avatar sanitiser also refuses it
            g = (await reserve(c, auth, ctype=declared, size=len(raw))).json()
            bad = await send(c, auth, g["upload_id"], g["upload_grant"], raw, ctype=declared)
            with pytest.raises(avatar.Refused) as e:
                avatar.sanitise(raw, "image/webp")
            assert e.value.code == code
        else:
            bad = await set_av(c, auth, raw, ctype=declared)
        st, _ = await read_avatar(c, auth, a1)
        cur = (await c.get(ME, headers=auth)).json()["fields"]["avatar"]["value"]["asset_id"]
        ready_after = db.storage_assets.count_documents({"owner": owner, "state": "ready"})
        return bad, st, cur, a1, ready_before, ready_after
    bad, st, cur, a1, rb, ra = run(go)
    print("JRN-75", case, bad.status_code, bad.text[:160], st, rb, ra)
    if case == "disguised":
        assert bad.status_code == 415 and bad.json()["code"] == "type_mismatch"
    else:
        assert bad.status_code == 422 and bad.json()["code"] == code
    assert st == 200 and cur == a1 and ra == rb


def test_jrn76_audience_stranger_campus_mate_owner_only(av):
    db, sink, fake = av

    async def go(c):
        oa = await signed_in(c, sink, "tscheck-e76o@example.com")
        va = await signed_in(c, sink, "tscheck-e76v@example.com", "9.9.9.7")
        owner, viewer = await me_id(c, oa), await me_id(c, va)
        w = World(owner)
        providers.use(w.providers())
        await c.patch(ME, headers=oa, json={"expected_rev": 0, "fields": {"display_name": {"value": "tscheck", "audience": "campus"}}})
        aid = (await set_av(c, oa, image(size=(90, 90)))).json()["fields"]["avatar"]["value"]["asset_id"]
        s = await grant(c, va, aid)
        ghost = await grant(c, va, GHOST)
        w.campus[viewer] = CampusMembership("CAMPUS_A_001", True, True)
        mate = (await grant(c, va, aid)).status_code
        pv = await store.preview(store.db(), owner, "campus", p=w.providers())
        assert pv["fields"].get("avatar") == {"asset_id": aid}, pv  # campus preview (fixture campus) shows the avatar
        rev = (await c.get(ME, headers=oa)).json()["profile_rev"]
        await c.patch(ME, headers=oa, json={"expected_rev": rev, "fields": {"avatar": {"audience": "owner"}}})
        return s, ghost, aid, mate, (await grant(c, va, aid)).status_code, (await grant(c, oa, aid)).status_code
    s, ghost, aid, mate, narrowed, own = run(go)
    print("JRN-76", s.status_code, s.text, mate, narrowed, own)
    assert s.status_code == 404 and dict(s.headers).get("content-type") == ghost.headers.get("content-type")
    assert s.content.replace(aid.encode(), b"X") == ghost.content.replace(GHOST.encode(), b"X")
    assert mate == 201 and narrowed == 404 and own == 201


def test_live_avatar_routes_refuse_without_provider_writes():
    (oa, oh), = t17.users("e74live", 1)
    try:
        with t17.client() as c:
            rev = c.patch(t17.ME, headers=oh, json={"expected_rev": 0, "fields": {
                "display_name": {"value": "tscheck-e74live"}}}).json()["profile_rev"]
            r = c.post(t17.ME + "/avatar", headers=oh, json={"upload_id": "upl_" + "0" * 26, "profile_rev": rev})
            g = c.post(f"{t17.API}/storage/assets/{GHOST}/read-grant", headers=oh)
            anon = c.post(t17.ME + "/avatar", headers=t17.devhelp.H, json={"upload_id": "x", "profile_rev": 0})
        print("LIVE avatar", r.status_code, r.text[:160], g.status_code, anon.status_code)
        assert r.status_code == 422 and r.json()["code"] == "avatar_upload_invalid"
        assert g.status_code == 404 and anon.status_code == 401
    finally:
        t17.cleanup([oa])
