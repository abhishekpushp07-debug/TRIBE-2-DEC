"""The avatar (Tribe 17 P3, CS-021; REQ-95..REQ-98).

1. The client uploads the original through the T16 contract (purpose `avatar`: reserve, then PUT).
2. `set_avatar(account, upload_id, expected_rev)` runs the sanitise step on the server:
   - decrypt the original (`reads.plaintext`);
   - decode it with Pillow, refusing anything above 4096 px a side or 25 MP before the pixels are decoded;
   - check the real format against the declared type;
   - apply the EXIF orientation;
   - copy the pixels into a fresh image, so no EXIF, GPS, XMP, ICC (colour is converted to sRGB first) or comment
     can travel;
   - re-encode it to WebP, at most 1024 px;
   - pin it as a fresh storage asset, the served variant (`uploads.store_variant`).
3. The original is revoked straight after the attempt, whether or not the attempt worked. It is never served, and
   T16 P6 retention disposes of it.
4. One compare-and-set on `profile_rev` points `fields.avatar.value` at the variant, bumps the epoch and emits
   `profile.changed`. The prior avatar stays readable until that write commits, and is then revoked.

Any failure (corrupt, bomb, wrong type, storage, a stale rev) leaves the prior avatar untouched, makes nothing
new readable, and is one problem code. `CHECKPOINT` (tests only) runs between the steps.
"""
from __future__ import annotations

import asyncio
import io
import warnings
from datetime import datetime, timezone

from PIL import Image, ImageCms, ImageOps

from modules import policy
from modules.platform_storage import reads, uploads
from modules.platform_storage.uploads import Problem as StorageProblem
from modules.policy import media, providers

from . import store

MAX_SIDE, MAX_PIXELS, OUT_SIDE = 4096, 25_000_000, 1024
FORMATS = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
CHECKPOINT = None  # tests: `async (step, account_id) -> None`


class Refused(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


TITLES = {"avatar_corrupt": "This image couldn't be read. Try another photo.",
          "avatar_too_large_image": "This image is too large. Use one up to 4096 pixels a side.",
          "avatar_type_mismatch": "This file isn't the image type it says it is."}


def sanitise(raw: bytes, declared: str) -> bytes:
    """The served variant's bytes (WebP, at most 1024 px, pixels only), or Refused."""
    with warnings.catch_warnings():
        warnings.simplefilter("error", Image.DecompressionBombWarning)
        try:
            im = Image.open(io.BytesIO(raw))
            w, h = im.size
        except Exception:  # noqa: BLE001
            raise Refused("avatar_corrupt") from None
        if max(w, h) > MAX_SIDE or w * h > MAX_PIXELS:
            raise Refused("avatar_too_large_image")
        if FORMATS.get(im.format) != declared:
            raise Refused("avatar_type_mismatch")
        try:
            im.load()
            im = ImageOps.exif_transpose(im)
            icc = im.info.get("icc_profile")
            mode = "RGBA" if im.mode in ("RGBA", "LA", "PA") or "transparency" in im.info else "RGB"
            im = im.convert(mode)
            if icc:  # convert to sRGB, then drop the profile
                src = ImageCms.ImageCmsProfile(io.BytesIO(icc))
                im = ImageCms.profileToProfile(im, src, ImageCms.createProfile("sRGB"), outputMode=mode) or im
            im.thumbnail((OUT_SIDE, OUT_SIDE), Image.Resampling.LANCZOS)
        except (Image.DecompressionBombError, Image.DecompressionBombWarning):
            raise Refused("avatar_too_large_image") from None
        except Exception:  # noqa: BLE001
            raise Refused("avatar_corrupt") from None
    fresh = Image.new(mode, im.size)
    fresh.putdata(list(im.getdata()))  # pixels only: no info, exif, xmp, icc or comment can travel
    out = io.BytesIO()
    fresh.save(out, "WEBP", quality=82, method=4)
    return out.getvalue()


async def _step(name: str, account_id: str):
    if CHECKPOINT:
        await CHECKPOINT(name, account_id)


def _now():
    return datetime.now(timezone.utc)


async def _cas(d, account_id: str, expected_rev: int, doc: dict | None, value: str | None,
               writer: str | None = None) -> bool:
    fields = store._fields(doc)  # the defaults when there is no record yet (T17-R3)
    fields["avatar"] = {**fields["avatar"], "value": value}
    return await store.commit(d, account_id, expected_rev, doc, fields, writer)  # the same first-write upsert as PATCH


def _conflict(rev: int):
    return store.Problem(409, "profile_conflict", "This profile changed since you loaded it. Reload and try again.",
                         profile_rev=rev)


async def set_avatar(account_id: str, upload_id: str, expected_rev: int) -> dict:
    d, sd = store.db(), uploads.db()
    doc = await store.get(d, account_id)  # None for a new account: its first write creates the record (T17-R3)
    if (doc or {}).get("profile_rev", 0) != expected_rev:
        raise _conflict((doc or {}).get("profile_rev", 0))
    original = await uploads.original(sd, upload_id, account_id, "avatar")
    if original is None:
        raise store.Problem(422, "avatar_upload_invalid", "Upload the photo again, then try once more.")
    prior = store._fields(doc)["avatar"].get("value")
    variant = None
    try:
        await _step("fetch", account_id)
        raw, _ = await reads.plaintext(sd, upload_id)
        await _step("sanitise", account_id)
        clean = await asyncio.to_thread(sanitise, raw, original["content_type"])
        await _step("store", account_id)
        variant = await uploads.store_variant(sd, account_id, "avatar", clean, "image/webp", upload_id)
        await _step("swap", account_id)
        if not await _cas(d, account_id, expected_rev, doc, variant):
            raise _conflict(((await store.get(d, account_id)) or {}).get("profile_rev", 0))
    except Refused as e:
        await _drop(sd, variant)
        raise store.Problem(422, e.code, TITLES[e.code]) from None
    except StorageProblem as e:
        await _drop(sd, variant)
        raise store.Problem(e.status, e.code, "Your photo couldn't be saved right now. Try again in a moment.") from None
    except BaseException:
        await _drop(sd, variant)
        raise
    finally:
        await reads.revoke(sd, upload_id, "system")  # the original is never served
    if prior:
        await reads.revoke(sd, prior, "system")  # only after the swap committed
    await store.ensure_handle(d, account_id)
    return store.view(await store.get(d, account_id))


async def _drop(sd, variant: str | None):
    if variant:
        await reads.revoke(sd, variant, "system")


async def remove_avatar(account_id: str, expected_rev: int, writer: str | None = None, revoke: bool = True) -> dict:
    """`writer` (T19 P3a-R1): a moderation decision ID. When its write is already in, only the (idempotent) revoke
    is left, and that is the caller's, from the asset ID it recorded. `revoke=False`: the caller revokes (it records
    the asset first, so a crash between the two writes can finish the revoke)."""
    d, sd = store.db(), uploads.db()
    doc = await store.get(d, account_id)
    if writer and store.written_by(doc, writer):
        return store.view(doc)
    if (doc or {}).get("profile_rev", 0) != expected_rev:
        raise _conflict((doc or {}).get("profile_rev", 0))
    prior = store._fields(doc)["avatar"].get("value")
    if not prior:  # T17-R3: nothing to remove (a new account, or no photo): a no-op, nothing written
        return store.view(doc)
    if not await _cas(d, account_id, expected_rev, doc, None, writer):
        raise _conflict(((await store.get(d, account_id)) or {}).get("profile_rev", 0))
    if prior and revoke:
        await reads.revoke(sd, prior, "system")
    return store.view(await store.get(d, account_id))


async def avatar_rule(_sd, actor: str, asset: dict) -> bool:
    """REQ-98: a read grant for an avatar asset needs it to be the owner's current avatar and the profile's `avatar`
    field to be allowed for this viewer by `policy.decide`."""
    d = store.db()
    doc = await store.get(d, asset.get("owner"))
    if doc is None or (doc.get("fields", {}).get("avatar") or {}).get("value") != asset.get("_id"):
        return False
    subj = store.subject(doc, await providers.owner_facts(doc["_id"]), await store._state(d, doc["_id"]))
    if policy.decide(await providers.viewer(actor, doc["_id"]), subj, "avatar").allow:
        return True
    # T19 P3a-1 (REQ-141): a staff-bound grant, for a reviewer holding a live claim on a case about this member,
    # when the member shares the avatar beyond Owner
    from modules.safety.staff import claims_subject  # noqa: PLC0415 - safety owns grants and claims
    return "avatar" in subj.fields and policy.staff_visible(subj.fields["avatar"]) and \
        await claims_subject(actor, doc["_id"])


media.register("avatar", avatar_rule)
