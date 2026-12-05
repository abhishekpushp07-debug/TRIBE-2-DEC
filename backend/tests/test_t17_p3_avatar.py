"""Tribe 17 P3 · CS-021 the avatar (REQ-95..REQ-98, JRN-74..JRN-77 backend; Q-4, Q-5). Fake store only (D-56)."""
import asyncio
import io
import json
import statistics
import time

import httpx
import pytest
from fastapi.exceptions import RequestValidationError
from PIL import Image, ImageCms

from modules.identity.tests.support import H, app as id_app, ident  # noqa: F401
from modules.platform_api import budgets
from modules.platform_api.budgets import BudgetMiddleware
from modules.platform_api.idempotency import IdempotencyMiddleware
from modules.platform_api.problems import validation_problem
from modules.platform_storage import reads, uploads
from modules.platform_storage import routes as storage_routes
from modules.policy import media, providers
from modules.policy.providers import CampusMembership
from modules.profile import avatar, routes as profile_routes, store
from tests.test_t16_p1_uploads import bulk, reserve, send, stor  # noqa: F401
from tests.test_t16_p2_reads import grant, rd  # noqa: F401
from tests.test_t17_p1_policy_profile import ME, World, _measure, me_id, prof, signed_in  # noqa: F401

AV = ME + "/avatar"


@pytest.fixture()
def av(prof, rd, monkeypatch):
    db, sink, fake = rd
    monkeypatch.setitem(media.RULES, "avatar", avatar.avatar_rule)  # the served rule (rd installs the T16 one)
    monkeypatch.setattr(avatar, "CHECKPOINT", None)
    return db, sink, fake


def run(fn):
    async def go():
        budgets.reset()
        a = id_app()
        for r in (profile_routes.router, profile_routes.cards, storage_routes.router):
            a.include_router(r)
        a.add_exception_handler(RequestValidationError, validation_problem)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=BudgetMiddleware(IdempotencyMiddleware(a))),
                                     base_url="http://t", headers=H, timeout=120) as c:
            return await fn(c)
    return asyncio.run(go())


def image(fmt="JPEG", size=(640, 480), meta=True, orientation=6, seed=1):
    im = Image.new("RGB", size, ((seed * 37) % 255, 90, 160))
    out, kw = io.BytesIO(), {}
    if meta:
        ex = Image.Exif()
        ex[0x0112] = orientation  # Orientation
        ex[0x010F] = "META_CAMERA_MAKE"  # Make
        ex[0x8825] = {1: "N", 2: (12.0, 58.0, 11.0), 3: "E", 4: (77.0, 35.0, 40.0)}  # GPS IFD
        kw = {"exif": ex.tobytes(), "icc_profile": ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()}
        if fmt in ("JPEG", "WEBP"):
            kw["xmp"] = b'<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:Description GPSLatitude="12,58N" META_XMP="1"/></x:xmpmeta>'
        if fmt == "JPEG":
            kw["comment"] = b"META_COMMENT"
    im.save(out, fmt, **kw)
    return out.getvalue()


CT = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
LEAKS = (b"Exif", b"GPS", b"xmpmeta", b"META_", b"ICCP", b"iCCP", b"eXIf", b"XMP ", b"adobe")


def metadata_of(webp: bytes) -> dict:
    """A metadata parser for the served variant: the RIFF chunks, Pillow's view, and a raw byte scan."""
    assert webp[:4] == b"RIFF" and webp[8:12] == b"WEBP"
    chunks, i = [], 12
    while i + 8 <= len(webp):
        tag, n = webp[i:i + 4], int.from_bytes(webp[i + 4:i + 8], "little")
        chunks.append(tag.decode())
        i += 8 + n + (n & 1)
    im = Image.open(io.BytesIO(webp))
    return {"chunks": chunks, "info": sorted(k for k in im.info if k not in ("loop", "background", "duration",
                                                                            "timestamp")),
            "exif_tags": len(im.getexif()), "leaks": [x.decode() for x in LEAKS if x in webp], "size": im.size}


async def upload(c, auth, body, ctype="image/jpeg"):
    g = (await reserve(c, auth, ctype=ctype, size=len(body))).json()
    r = await send(c, auth, g["upload_id"], g["upload_grant"], body, ctype=ctype)
    assert r.status_code == 200, r.text
    return g["upload_id"]


async def set_av(c, auth, body, ctype="image/jpeg"):
    rev = (await c.get(ME, headers=auth)).json()["profile_rev"]
    return await c.post(AV, headers=auth, json={"upload_id": await upload(c, auth, body, ctype), "profile_rev": rev})


async def read_avatar(c, auth, aid):
    g = await grant(c, auth, aid)
    if g.status_code != 201:
        return g.status_code, None
    r = await c.get(f"/api/v1/storage/media/{aid}", headers={**auth, "x-read-grant": g.json()["read_grant"]})
    return r.status_code, r.content


# ------------------------------------------------------------------------------------------- JRN-74, Q-4
def test_jrn74_set_avatar_serves_only_a_sanitised_variant_and_never_the_original(av):
    db, sink, fake = av

    async def go(c):
        auth = await signed_in(c, sink, "p3a@example.com")
        rev = (await c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {"display_name": {"value": "Av"}}})).json()["profile_rev"]
        orig = await upload(c, auth, image())
        r = await c.post(AV, headers=auth, json={"upload_id": orig, "profile_rev": rev})
        aid = r.json()["fields"]["avatar"]["value"]["asset_id"]
        return r, orig, aid, await read_avatar(c, auth, aid), await grant(c, auth, orig)
    r, orig, aid, (st, body), orig_grant = run(go)
    assert r.status_code == 200, r.text and r.json()["fields"]["avatar"]["audience"] == "campus"
    assert aid != orig and db.storage_assets.find_one({"_id": aid})["variant"] == "served"
    assert db.storage_assets.find_one({"_id": orig})["state"] == "revoked" and orig_grant.status_code == 404
    m = metadata_of(body)
    assert st == 200 and m["size"] == (480, 640)  # EXIF orientation 6 applied, then every tag dropped
    assert m["leaks"] == [] and m["exif_tags"] == 0 and m["info"] == [] and set(m["chunks"]) <= {"VP8 ", "VP8L", "VP8X", "ALPH"}


def test_q4_fifty_fixture_images_leave_zero_metadata_bytes():
    rows, leaked = [], 0
    for i in range(50):
        fmt = ("JPEG", "PNG", "WEBP")[i % 3]
        size = [(320, 240), (1600, 1200), (3000, 2000), (800, 800), (64, 4000)][i % 5]
        out = avatar.sanitise(image(fmt, size, orientation=(1, 3, 6, 8)[i % 4], seed=i), CT[fmt])
        m = metadata_of(out)
        leaked += len(m["leaks"]) + m["exif_tags"] + len(m["info"]) + len(set(m["chunks"]) - {"VP8 ", "VP8L", "VP8X", "ALPH"})
        assert max(m["size"]) <= 1024
        rows.append(m["chunks"])
    assert leaked == 0
    _measure("Q-4", {"images": 50, "formats": ["JPEG", "PNG", "WEBP"], "input_metadata": ["EXIF (Make, Orientation)",
                     "GPS IFD", "XMP (JPEG, WebP)", "ICC", "JPEG comment"], "metadata_items_in_served": leaked,
                     "served_chunks_seen": sorted({c for r in rows for c in r})})


# ------------------------------------------------------------------------------------------------ REQ-97
@pytest.mark.parametrize("case,code", [("corrupt", "avatar_corrupt"), ("bomb_side", "avatar_too_large_image"),
                                       ("bomb_pixels", "avatar_too_large_image"), ("wrong_type", "avatar_type_mismatch")])
def test_req97_refusals_are_problem_codes(case, code):
    raw = {"corrupt": b"\xff\xd8\xff\xe0" + b"\x00garbage" * 64,
           "bomb_side": image("PNG", (5000, 10), meta=False),
           "bomb_pixels": image("PNG", (4096, 4096), meta=False)[:0] or image("PNG", (4000, 4000), meta=False),
           "wrong_type": image("JPEG", (64, 64), meta=False)}[case]
    declared = "image/png" if case != "wrong_type" else "image/webp"
    if case == "corrupt":
        declared = "image/jpeg"
    if case == "bomb_pixels":
        avatar.MAX_PIXELS, saved = 15_000_000, avatar.MAX_PIXELS
    try:
        with pytest.raises(avatar.Refused) as e:
            avatar.sanitise(raw, declared)
    finally:
        if case == "bomb_pixels":
            avatar.MAX_PIXELS = saved
    assert e.value.code == code


def test_q5_a_hundred_swaps_with_failures_at_every_step_never_leave_no_readable_avatar(av, monkeypatch):
    db, sink, fake = av
    seen = {"moments": 0, "unreadable": 0, "invalid_served": 0, "failed": 0, "ok": 0}

    async def check(owner):
        doc = await store.get(store.db(), owner)
        cur = (doc["fields"].get("avatar") or {}).get("value")
        seen["moments"] += 1
        a = await uploads.db()[uploads.ASSETS].find_one({"_id": cur}) if cur else None
        if not (a and await reads.readable(uploads.db(), a) and await media.allowed(uploads.db(), owner, a)):
            seen["unreadable"] += 1
        elif a.get("variant") != "served":
            seen["invalid_served"] += 1

    async def go(c):
        auth = await signed_in(c, sink, "p3q5@example.com")
        owner = await me_id(c, auth)
        await c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {"display_name": {"value": "Q5"}}})
        assert (await set_av(c, auth, image(size=(200, 200)))).status_code == 200  # the first avatar
        plan = ["ok", "fetch", "sanitise", "store", "swap"]
        for i in range(100):
            fail = plan[i % 5]

            async def cp(step, acc, fail=fail):
                await check(acc)
                if step == fail == "fetch" or step == fail == "store":
                    fake.fail_next = 50  # the provider fails every try
                if step == fail == "sanitise":
                    raise avatar.Refused("avatar_corrupt")
                if step == fail == "swap":  # another device edits first: the CAS loses
                    d = store.db()
                    await d[store.PROFILES].update_one({"_id": acc}, {"$inc": {"profile_rev": 1}})
            monkeypatch.setattr(avatar, "CHECKPOINT", cp)
            r = await set_av(c, auth, image(size=(120 + i, 90), seed=i))
            fake.fail_next = 0
            seen["ok" if r.status_code == 200 else "failed"] += 1
            if fail != "ok":
                assert r.status_code in (409, 422, 503) and r.json()["code"] in (
                    "profile_conflict", "avatar_corrupt", "storage_unavailable"), r.text
            await check(owner)
        cur = (await c.get(ME, headers=auth)).json()["fields"]["avatar"]["value"]["asset_id"]
        st, body = await read_avatar(c, auth, cur)
        return st, metadata_of(body), owner
    st, m, owner = run(go)
    assert seen["unreadable"] == 0 and seen["invalid_served"] == 0 and seen["ok"] == 20 and seen["failed"] == 80
    assert st == 200 and m["leaks"] == []
    live = db.storage_assets.count_documents({"owner": owner, "purpose": "avatar", "state": "ready"})
    assert live == 1  # only the current variant is ready; every original and every failed or replaced variant is revoked
    _measure("Q-5", {"swaps": 100, "succeeded": seen["ok"], "failed_by_step": {s: 20 for s in ("fetch", "sanitise", "store",
                     "swap")}, "moments_checked": seen["moments"], "no_readable_avatar": seen["unreadable"],
                     "invalid_variant_served": seen["invalid_served"], "ready_avatar_assets_after": live})


# ------------------------------------------------------------------------------------------- JRN-76, REQ-98
def test_jrn76_avatar_grant_follows_the_profile_avatar_audience(av):
    db, sink, fake = av

    async def go(c):
        oa = await signed_in(c, sink, "p3o@example.com")
        va = await signed_in(c, sink, "p3v@example.com", "9.9.9.8")
        owner, viewer = await me_id(c, oa), await me_id(c, va)
        w = World(owner)
        providers.use(w.providers())
        await c.patch(ME, headers=oa, json={"expected_rev": 0, "fields": {"display_name": {"value": "Own", "audience": "campus"}}})
        r = await set_av(c, oa, image(size=(100, 100)))
        aid, h = r.json()["fields"]["avatar"]["value"]["asset_id"], r.json()["handle"]
        out = {"stranger": (await grant(c, va, aid)).status_code}
        w.campus[viewer] = CampusMembership("CAMPUS_A_001", True, True)
        out["campus_mate"] = (await grant(c, va, aid)).status_code
        out["card"] = (await c.get(f"/api/v1/profiles/{h}/card", headers=va)).json()["fields"].get("avatar")
        rev = (await c.get(ME, headers=oa)).json()["profile_rev"]
        await c.patch(ME, headers=oa, json={"expected_rev": rev, "fields": {"avatar": {"audience": "owner"}}})
        out["after_narrowing"] = (await grant(c, va, aid)).status_code
        out["owner"] = (await grant(c, oa, aid)).status_code
        unknown = await grant(c, va, "ast_" + "0" * 26)
        out["same_404"] = (await grant(c, va, aid)).content.replace(aid.encode(), b"X") == unknown.content.replace(b"ast_" + b"0" * 26, b"X")
        out["patch_value"] = (await c.patch(ME, headers=oa, json={"expected_rev": rev + 1, "fields": {"avatar": {"value": aid}}})).json()["rule"]
        return out, aid
    out, aid = run(go)
    assert out["stranger"] == 404 and out["campus_mate"] == 201 and out["card"] == {"asset_id": aid}
    assert out["after_narrowing"] == 404 and out["owner"] == 201 and out["same_404"]
    assert out["patch_value"] == "avatar_via_upload"


def test_remove_avatar_is_a_cas_and_revokes_the_asset(av):
    db, sink, fake = av

    async def go(c):
        auth = await signed_in(c, sink, "p3r@example.com")
        await c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {"display_name": {"value": "Rm"}}})
        r = await set_av(c, auth, image(size=(80, 80)))
        aid, rev = r.json()["fields"]["avatar"]["value"]["asset_id"], r.json()["profile_rev"]
        stale = await c.delete(f"{AV}?profile_rev={rev - 1}", headers=auth)
        ok = await c.delete(f"{AV}?profile_rev={rev}", headers=auth)
        return stale, ok, aid, (await grant(c, auth, aid)).status_code
    stale, ok, aid, g = run(go)
    assert stale.status_code == 409 and stale.json()["code"] == "profile_conflict"
    assert ok.status_code == 200 and ok.json()["fields"]["avatar"]["value"] is None
    assert db.storage_assets.find_one({"_id": aid})["state"] == "revoked" and g == 404


def test_sanitise_runs_in_the_upload_pool_and_a_5mb_original_p95(av, bulk):
    db, sink, fake = av
    assert budgets.classify(AV) == "upload" and budgets.classify(ME) == "protected"
    big = Image.effect_noise((2400, 2400), 90).convert("RGB")
    buf = io.BytesIO()
    big.save(buf, "JPEG", quality=97)
    raw = buf.getvalue()
    while len(raw) > 5 * 1024 * 1024:
        buf = io.BytesIO()
        big.save(buf, "JPEG", quality=90)
        raw = buf.getvalue()
        big = big.resize((int(big.width * 0.95), int(big.height * 0.95)))

    async def go(c):
        auth = await signed_in(c, sink, "p3big@example.com")
        await c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {"display_name": {"value": "Big"}}})
        ms = []
        for _ in range(12):
            t = time.perf_counter()
            r = await set_av(c, auth, raw)
            ms.append((time.perf_counter() - t) * 1000)
            assert r.status_code == 200, r.text
        return ms
    ms = run(go)
    q = statistics.quantiles(ms, n=20)
    _measure("sanitise_5mb", {"original_bytes": len(raw), "runs": 12, "p50_ms": round(statistics.median(ms)),
                              "p95_ms": round(q[18]), "pool": "upload", "path": "upload + sanitise + variant + swap"})
    assert json.dumps(ms)


def test_profile_text_routes_never_touch_storage_even_with_the_breaker_open(av, monkeypatch):
    db, sink, fake = av
    from modules.platform_storage import breaker, provider

    class Tripwire:
        name = "tripwire"

        async def put(self, *a):
            raise AssertionError("storage touched")
        get = health = put

    async def go(c):
        auth = await signed_in(c, sink, "p3t@example.com")
        provider.use(Tripwire())
        monkeypatch.setattr(breaker.BREAKER, "state", "open")
        monkeypatch.setattr(breaker.BREAKER, "open_until", breaker.clock() + 1e6)
        p = await c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {"display_name": {"value": "Txt"}}})
        out = [p.status_code, (await c.get(ME, headers=auth)).status_code,
               (await c.get(f"{ME}/preview?as=guest", headers=auth)).status_code,
               (await c.get(f"/api/v1/profiles/{p.json()['handle']}/card", headers=auth)).status_code,
               (await c.post(AV, headers=auth, json={"upload_id": "ast_x", "profile_rev": 1})).status_code]
        provider.use(fake)
        return out
    assert run(go) == [200, 200, 200, 200, 503]  # only the avatar route is behind the breaker, and it fails fast
