"""Protected read access (Tribe 16 P2, CS-176; REQ-70..REQ-72; Q-3, Q-7; docs/storage/access.md).

- **Read grant (REQ-70):** the caller must currently pass the purpose's audience rule (`purposes.AUDIENCE`; avatar in
  this phase: the owner only), and the asset must be `ready`, not revoked, not held, and not covered by a T14
  restriction watermark (on the owner or on the asset). The grant is bound to the asset, its pinned revision and the
  actor. It lasts 60 s and may be used `MAX_USES` times (an image view, a retry and a re-render). Only its sha256 is
  stored. Anything not visible to the caller, whether missing, someone else's, revoked or restricted, gets the same
  404, so there is no oracle.
- **Read (REQ-71):** each use is counted in one compare-and-set. Then the asset is checked again, live. The
  ciphertext is fetched whole (at most 5 MiB) and AES-GCM verified while it is decrypted: `decrypt` raises before
  any byte exists if the tag fails, so unauthenticated plaintext is never released. The asset is checked once more
  just before the response, and the bytes are sent with `private, no-store`, `nosniff`, the stored type and a
  generated inline filename. Any refusal is the same 404.
- **Revocation (REQ-72):** `revoke()` (by the owner, or the system) moves the asset to `revoked` and marks its
  outstanding read grants. A restriction watermark needs no write here: it is read live at every grant and use.
  After either one, new grants are denied and every outstanding grant is refused at its next use (0 s).
"""
from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from modules.platform_events import restrictions

from . import breaker, crypto, provider, usage
from modules.policy import media

from .purposes import EXTENSIONS
from .uploads import ASSETS, GRANTS, Problem, _audit, grant_digest

READ_TTL = timedelta(seconds=60)
MAX_USES = 3


def _not_found() -> Problem:
    return Problem(404, "not_found", "Not Found")  # routes answer it as the canonical 404 (D-33): no oracle


def _now() -> datetime:
    return datetime.now(timezone.utc)


async def readable(d, asset: dict | None) -> bool:
    """Ready, not revoked or held, and not covered by a restriction watermark (owner or asset)."""
    if asset is None or asset.get("state") != "ready" or asset.get("hold") or not asset.get("pinned"):
        return False
    from .disposition import held  # noqa: PLC0415  P6: a legal hold also stops reads
    if await held(d, asset):
        return False
    at = asset["pinned"]["pinned_at"]
    return not (await restrictions.covers(d, asset["owner"], at) or await restrictions.covers(d, asset["_id"], at))


async def issue(d, actor: str, aid: str) -> dict:
    a = await d[ASSETS].find_one({"_id": aid})
    if a is None or not await media.allowed(d, actor, a) or not await readable(d, a):
        raise _not_found()
    await _capped(d, a, actor)
    grant, now = secrets.token_urlsafe(32), _now()
    await d[GRANTS].insert_one({"_id": grant_digest(grant), "kind": "read", "asset_id": aid, "rev": a["rev"],
                                "actor": actor, "uses": 0, "max_uses": MAX_USES, "issued_at": now,
                                "expires_at": now + READ_TTL})
    return {"read_grant": grant, "expires_at": now + READ_TTL, "max_uses": MAX_USES,
            "content_type": a["pinned"]["content_type"], "size": a["pinned"]["size"]}


async def _live(d, aid: str, rev: int, actor: str) -> dict:
    a = await d[ASSETS].find_one({"_id": aid})
    if a is None or a["rev"] != rev or not await media.allowed(d, actor, a) or not await readable(d, a):
        raise _not_found()
    return a


async def read(d, actor: str, aid: str, grant: str, checkpoint=None) -> tuple[bytes, dict]:
    """(plaintext, headers). `checkpoint` (tests) runs between the fetch and the final check."""
    g = await d[GRANTS].find_one_and_update(
        {"_id": grant_digest(grant or ""), "kind": "read", "asset_id": aid, "actor": actor, "revoked": {"$ne": True},
         "expires_at": {"$gt": _now()}, "uses": {"$lt": MAX_USES}}, {"$inc": {"uses": 1}, "$set": {"used_at": _now()}})
    if g is None:
        raise _not_found()
    a = await _live(d, aid, g["rev"], actor)
    p = a["pinned"]
    await _capped(d, a, actor)
    try:
        ct = await breaker.call(provider.current().get, p["path"])
    except breaker.Open as e:
        raise Problem(503, "storage_unavailable", "This file can't be loaded right now. Try again in a moment.",
                      e.retry_after) from None
    except (provider.Transient, provider.Refused):
        raise Problem(503, "storage_unavailable", "This file can't be loaded right now. Try again in a moment.", 2) from None
    try:
        body = crypto.open_(ct, p["nonce"], p["wrapped_key"], p["kid"], aid, p["rev"])  # GCM verify, then release
    except Exception:  # noqa: BLE001 - a failed tag or a missing key: never serve, never say which
        await _audit(d, "read_refused", aid, a["purpose"], actor, "integrity")
        raise Problem(503, "storage_unavailable", "This file can't be loaded right now. Try again in a moment.", 2) from None
    if hashlib.sha256(body).hexdigest() != p["sha256"]:
        raise Problem(503, "storage_unavailable", "This file can't be loaded right now. Try again in a moment.", 2)
    if checkpoint:
        await checkpoint()
    await _live(d, aid, g["rev"], actor)  # the last step before sending: revoked or restricted meanwhile -> nothing
    await usage.served(d, a["purpose"], actor, len(body))
    await usage.watch(d, a["purpose"])
    ext = EXTENSIONS.get(p["content_type"], "bin")
    return body, {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
                  "Content-Type": p["content_type"],
                  "Content-Disposition": f'inline; filename="{a["purpose"]}-{aid}.{ext}"'}


async def _capped(d, a: dict, actor: str) -> None:
    try:
        await usage.check_read(d, a["purpose"], actor, a["pinned"]["size"])
    except usage.Capped as e:
        title = ("You've reached today's viewing limit. Try again tomorrow." if e.status == 429
                 else "Images are paused right now. Try again later.")
        raise Problem(e.status, e.code, title, e.retry_after) from None


async def revoke(d, aid: str, by: str, actor: str | None = None) -> bool:
    """`by` is `owner` (then `actor` must own it) or `system`. True when the asset is (now) revoked."""
    flt = {"_id": aid, **({"owner": actor} if by == "owner" else {})}
    a = await d[ASSETS].find_one(flt, {"state": 1, "purpose": 1})
    if a is None:
        return False
    if a["state"] != "revoked":
        await d[ASSETS].update_one({**flt, "state": {"$ne": "revoked"}},
                                   {"$set": {"state": "revoked", "revoked_at": _now(), "revoked_by": by,
                                             "revoked_from": a["state"]}})
        await _audit(d, "revoked", aid, a.get("purpose"), actor, by)
    await d[GRANTS].update_many({"asset_id": aid, "kind": "read", "revoked": {"$ne": True}},
                                {"$set": {"revoked": True}})
    return True


async def revoke_for(d, row: dict) -> int:
    """T21 P3 (CS-141, REQ-196): the derived store `storage_read_grants` of the revocation fanout. Every outstanding
    read grant on a revocation's subjects' assets held by an affected viewer is marked revoked: `all` (a narrowing,
    a hide, an erasure) is anyone but the owner; `mutual` (a block) is the other subject only. A grant was minted under
    the policy state before the revocation, so it ends whatever it was for; a viewer still allowed simply gets a new
    one through the live rule (`issue`). Idempotent: a revoked grant is never matched again, so a replay or a resumed
    pass revokes nothing twice. Canonical safety never waits for this: `_live` re-decides at every use."""
    now, subjects = _now(), list(row.get("subjects") or [])
    owner = {a["_id"]: a["owner"] async for a in d[ASSETS].find({"owner": {"$in": subjects}}, {"owner": 1})}
    if not owner:
        return 0
    n = 0
    flt = {"kind": "read", "asset_id": {"$in": list(owner)}, "revoked": {"$ne": True}, "expires_at": {"$gt": now}}
    async for g in d[GRANTS].find(flt, {"asset_id": 1, "actor": 1}):
        mine = g["actor"] == owner[g["asset_id"]]
        if mine or (row.get("scope") == "mutual" and g["actor"] not in subjects):
            continue  # the owner's own grant, or (a block) a viewer outside the pair
        r = await d[GRANTS].update_one({"_id": g["_id"], "revoked": {"$ne": True}},
                                       {"$set": {"revoked": True, "revoked_at": now, "revocation": row["_id"]}})
        n += r.modified_count
    return n


async def plaintext(d, aid: str) -> tuple[bytes, dict]:
    """T17 P3: the server's own read of a ready asset (the avatar sanitise step). No grant, never served; the same
    breaker, GCM check and digest as `read`. Problem 503 `storage_unavailable` on any storage or integrity failure."""
    a = await d[ASSETS].find_one({"_id": aid, "state": "ready"})
    if a is None:
        raise _not_found()
    p = a["pinned"]
    try:
        ct = await breaker.call(provider.current().get, p["path"])
        body = crypto.open_(ct, p["nonce"], p["wrapped_key"], p["kid"], aid, p["rev"])
    except breaker.Open as e:
        raise Problem(503, "storage_unavailable", "This file can't be loaded right now. Try again in a moment.",
                      e.retry_after) from None
    except Exception:  # noqa: BLE001
        raise Problem(503, "storage_unavailable", "This file can't be loaded right now. Try again in a moment.", 2) from None
    if hashlib.sha256(body).hexdigest() != p["sha256"]:
        raise Problem(503, "storage_unavailable", "This file can't be loaded right now. Try again in a moment.", 2)
    return body, a
