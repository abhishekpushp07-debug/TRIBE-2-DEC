"""Upload authority: reserve, then upload, verify, encrypt and pin (Tribe 16 P1, CS-175; REQ-62..REQ-69; D-56).

- **Reserve (REQ-65):** the purpose's allowlist, size cap and per-user quota are checked; the asset is `reserved`
  and a single-use grant is issued. The grant is bound to the user, the asset, the purpose, the exact size and the
  content type, and it lasts 10 minutes. Only its sha256 is stored (`storage_grants`).
- **Upload (REQ-66, REQ-67):** the grant is checked read-only first, so a bad body never spends it. The body must be
  exactly the declared size, with the declared content type, and its magic bytes must match (Q-2). Then the grant is
  claimed in one compare-and-set (`issued` -> `claimed`), so a replay, a second concurrent use, an expired grant
  or a use after finalize is refused (Q-1).
- **Store (REQ-62, REQ-63):** each try gets a new random path `tribe/a/<asset_id>/<rev>-<random>`, so no path is
  ever written twice, and a new data key (crypto.seal). The path is recorded in Mongo before the put, so Mongo knows
  every object it ever wrote (P3 counts the leftovers). Transient failures (ConnectTimeout, 5xx) are retried up to
  3 tries with full jitter. Paths are never returned to clients.
- **Pin (REQ-64, REQ-69):** one compare-and-set moves the asset `reserved` (rev 0) -> `ready` (rev 1) with the
  pinned revision (path, sha256, size, type, nonce, wrapped key, kid) and appends `storage.asset_ready` (IDs only)
  to the asset's `pending_events` in the same write: the T13 outbox. Only then is the grant `used`.
- **Failure:** if every try fails, the claim is released (`claimed` -> `issued`), so the client may retry with the
  same grant while it is valid, and the answer is `503 storage_unavailable` with `Retry-After`.
"""
from __future__ import annotations

import asyncio
import hashlib
import os
import random
import secrets
from datetime import datetime, timedelta, timezone

from motor.motor_asyncio import AsyncIOMotorClient

from modules.platform_events.producer import with_event

from . import breaker, crypto, provider, usage
from .purposes import PURPOSES, sniff

ASSETS, GRANTS, AUDIT = "storage_assets", "storage_grants", "storage_audit"
GRANT_TTL = timedelta(minutes=10)
# P3 (REQ-74, Q-9): a send holds a claim on its asset for at most CLAIM_LEASE. The pin requires the claim still live;
# the sweeper only abandons a reservation past its deadline whose claim is gone or expired. Whichever compare-and-set
# lands first decides, so a stalled upload is decided deterministically. It covers 3 put tries of 20 s plus backoff.
CLAIM_LEASE = timedelta(seconds=120)
PATH_ROOT = "tribe/a"  # tests use tribe/test/a (D-56)
TRIES, BACKOFF_BASE, BACKOFF_CAP = 3, 0.2, 2.0
_B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
_client: AsyncIOMotorClient | None = None


def db():
    global _client
    if _client is None:
        _client = AsyncIOMotorClient(os.environ["MONGO_URL"], serverSelectionTimeoutMS=2000, tz_aware=True)
    return _client[os.environ.get("STORAGE_DB_NAME") or os.environ.get("IDENTITY_DB_NAME") or os.environ["DB_NAME"]]


class Problem(Exception):
    def __init__(self, status: int, code: str, title: str, retry_after: int | None = None):
        super().__init__(code)
        self.status, self.code, self.title, self.retry_after = status, code, title, retry_after


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def asset_id() -> str:
    n = (int(_now().timestamp() * 1000) << 80) | int.from_bytes(os.urandom(10), "big")
    return "ast_" + "".join(_B32[(n >> (5 * i)) & 31] for i in reversed(range(26)))


def grant_digest(grant: str) -> str:
    return hashlib.sha256(grant.encode()).hexdigest()


def base_type(content_type: str | None) -> str:
    return (content_type or "").split(";")[0].strip().lower()


async def _audit(d, kind: str, aid: str | None, purpose: str | None, actor: str | None, code: str | None = None):
    await d[AUDIT].insert_one({"at": _now(), "kind": kind, "asset_id": aid, "purpose": purpose, "actor": actor,
                               **({"code": code} if code else {})})


async def reserve(d, actor: str, purpose: str, content_type: str, size: int) -> dict:
    p = PURPOSES.get(purpose)
    if p is None:
        raise Problem(400, "purpose_unknown", "This kind of upload isn't supported.")
    ctype = base_type(content_type)
    if ctype not in p.types:
        raise Problem(415, "type_not_allowed", "This file type isn't allowed here.")
    if size > p.max_bytes:
        raise Problem(413, "too_large", "This file is too large.")
    now = _now()
    used = await d[ASSETS].count_documents({"owner": actor, "purpose": purpose, "created_at": {"$gte": now - timedelta(days=1)}})
    if used >= p.daily_quota:  # P4: the per-user cap answers `storage_quota`
        raise Problem(429, "storage_quota", "You've reached today's upload limit. Try again tomorrow.",
                      usage.to_midnight(now))
    try:
        await usage.check_put(d, purpose, size, now)
    except usage.Capped as e:
        raise Problem(e.status, e.code, "Uploads are paused right now. Try again later.", e.retry_after) from None
    aid, grant = asset_id(), secrets.token_urlsafe(32)
    expires = now + GRANT_TTL
    await d[ASSETS].insert_one({"_id": aid, "owner": actor, "purpose": purpose, "state": "reserved",
                                "content_type": ctype, "size": size, "rev": 0, "created_at": now,
                                "deadline": expires, "attempts": []})
    await d[GRANTS].insert_one({"_id": grant_digest(grant), "kind": "upload", "asset_id": aid, "owner": actor,
                                "purpose": purpose, "size": size, "content_type": ctype, "state": "issued",
                                "issued_at": now, "expires_at": expires})
    await _audit(d, "reserved", aid, purpose, actor)
    return {"upload_id": aid, "upload_grant": grant, "expires_at": expires, "size": size, "content_type": ctype}


def _refusal_for(g: dict | None, aid: str, actor: str, now: datetime) -> Problem | None:
    if g is None or g.get("kind") != "upload" or g["asset_id"] != aid or g["owner"] != actor:
        return Problem(403, "grant_invalid", "This upload link isn't valid.")
    if g["state"] != "issued":
        return Problem(409, "grant_used", "This upload link was already used.")
    if _utc(g["expires_at"]) <= now:
        return Problem(403, "grant_expired", "This upload link has expired. Start the upload again.")
    return None


async def _put_with_retries(d, aid: str, rev: int, body: bytes, ctype: str, tries: dict):
    """(path, sealed) of the try that stored; raises Problem when none did. `tries` counts puts and failures."""
    store = provider.current()
    for i in range(TRIES):
        try:
            sealed = crypto.seal(body, aid, rev)
        except crypto.NoMasterKey:
            raise Problem(503, "storage_unavailable", "Uploads are unavailable right now. Try again later.", 30) from None
        path = f"{PATH_ROOT}/{aid}/{rev}-{secrets.token_hex(8)}"
        recorded = await d[ASSETS].update_one(  # Mongo first: every object ever written is indexed (REQ-64)
            {"_id": aid, "state": "reserved"},
            {"$push": {"attempts": {"path": path, "bytes": len(sealed.ciphertext), "at": _now()}}})
        if recorded.matched_count == 0:
            raise Problem(409, "upload_closed", "This upload can no longer be completed. Start it again.")
        tries["put_attempts"] += 1
        try:
            await breaker.call(store.put, path, sealed.ciphertext, "application/octet-stream")
            return path, sealed
        except breaker.Open as e:  # P5: opened mid-send: stop trying at once
            raise Problem(503, "storage_unavailable", "We couldn't store this file right now. Try again in a moment.",
                          e.retry_after) from None
        except provider.Transient:
            tries["failures"] += 1
            if i + 1 < TRIES:
                await asyncio.sleep(random.uniform(0, min(BACKOFF_CAP, BACKOFF_BASE * 2 ** i)))
        except provider.Refused:
            tries["failures"] += 1
            break
    raise Problem(503, "storage_unavailable", "We couldn't store this file right now. Try again in a moment.", 2)


async def upload(d, actor: str, aid: str, grant: str, content_type: str | None, chunks) -> dict:
    gid, now = grant_digest(grant or ""), _now()
    g = await d[GRANTS].find_one({"_id": gid})
    refused = _refusal_for(g, aid, actor, now)
    if refused:
        raise refused
    if base_type(content_type) != g["content_type"]:
        raise Problem(415, "type_mismatch", "The file type doesn't match the upload.")
    parts, n = [], 0
    async for c in chunks:  # streamed; refused as soon as it passes the declared size
        n += len(c)
        if n > g["size"]:
            raise Problem(400, "size_mismatch", "The file size doesn't match the upload.")
        parts.append(c)
    body = b"".join(parts)
    if n != g["size"]:
        raise Problem(400, "size_mismatch", "The file size doesn't match the upload.")
    if sniff(body[:16]) != g["content_type"]:
        raise Problem(415, "type_mismatch", "The file's contents don't match its type.")
    sha = hashlib.sha256(body).hexdigest()
    claim = secrets.token_hex(8)
    took = await d[GRANTS].find_one_and_update({"_id": gid, "state": "issued", "expires_at": {"$gt": _now()}},
                                               {"$set": {"state": "claimed", "claim": claim, "claimed_at": _now()}})
    if took is None:  # lost a race with another use, or it expired meanwhile
        raise _refusal_for(await d[GRANTS].find_one({"_id": gid}), aid, actor, _now()) or \
            Problem(409, "grant_used", "This upload link was already used.")
    rev = 1
    tries = {"put_attempts": 0, "failures": 0}
    try:
        held = await d[ASSETS].update_one({"_id": aid, "state": "reserved"}, {"$set": {
            "claim": {"id": claim, "until": _now() + CLAIM_LEASE}, "claimed_at": _now()}})
        if held.matched_count == 0:  # abandoned by the sweeper (P3): never revived
            raise Problem(409, "upload_closed", "This upload can no longer be completed. Start it again.")
        path, sealed = await _put_with_retries(d, aid, rev, body, g["content_type"], tries)
    except BaseException as e:
        if tries["put_attempts"]:
            await usage.count(d, g["purpose"], **tries)  # P4: one $inc for the whole failed send
        await d[GRANTS].update_one({"_id": gid, "state": "claimed", "claim": claim},
                                   {"$set": {"state": "issued"}, "$unset": {"claim": "", "claimed_at": ""}})
        await d[ASSETS].update_one({"_id": aid, "claim.id": claim}, {"$unset": {"claim": ""}})
        await _audit(d, "put_failed", aid, g["purpose"], actor, getattr(e, "code", type(e).__name__))
        raise
    pinned = {"rev": rev, "path": path, "sha256": sha, "size": n, "content_type": g["content_type"],
              "nonce": sealed.nonce, "wrapped_key": sealed.wrapped_key, "kid": sealed.kid, "pinned_at": _now()}
    pipeline = await with_event(d, {"$set": {"state": "ready", "pinned": pinned, "ready_at": _now()},
                                    "$inc": {"rev": 1}, "$unset": ["claim"]}, "storage.asset_ready", aid, "rev")
    # P3: only while this send's claim is live; a put that "succeeds" after abandonment never revives the asset
    done = await d[ASSETS].update_one({"_id": aid, "state": "reserved", "rev": 0, "claim.id": claim,
                                       "claim.until": {"$gt": _now()}}, pipeline)
    if done.matched_count == 0:
        raise Problem(409, "upload_closed", "This upload can no longer be completed. Start it again.")
    await d[GRANTS].update_one({"_id": gid, "claim": claim}, {"$set": {"state": "used", "used_at": _now()}})
    await usage.count(d, g["purpose"], bytes_put=n, objects_put=1, bytes_pinned=len(sealed.ciphertext), **tries)
    await _audit(d, "pinned", aid, g["purpose"], actor)
    return {"upload_id": aid, "status": "ready", "rev": rev, "size": n, "sha256": sha}


async def store_variant(d, owner: str, purpose: str, body: bytes, ctype: str, source: str) -> str:
    """T17 P3 (REQ-96): pin server-made bytes (the sanitised avatar) as a fresh asset: a fresh path, a fresh data
    key, the same Mongo-first attempt index, breaker and retries as `upload`. Marked `variant: served`, with the
    original's id. Problem 503 `storage_unavailable` when it cannot be stored (the asset is then left reserved
    for the P3 sweeper to abandon and shred)."""
    aid, now = asset_id(), _now()
    await d[ASSETS].insert_one({"_id": aid, "owner": owner, "purpose": purpose, "state": "reserved",
                                "content_type": ctype, "size": len(body), "rev": 0, "created_at": now,
                                "deadline": now + GRANT_TTL, "attempts": [], "variant": "served", "source": source})
    tries = {"put_attempts": 0, "failures": 0}
    try:
        path, sealed = await _put_with_retries(d, aid, 1, body, ctype, tries)
    except BaseException:
        if tries["put_attempts"]:
            await usage.count(d, purpose, **tries)
        raise
    pinned = {"rev": 1, "path": path, "sha256": hashlib.sha256(body).hexdigest(), "size": len(body),
              "content_type": ctype, "nonce": sealed.nonce, "wrapped_key": sealed.wrapped_key, "kid": sealed.kid,
              "pinned_at": _now()}
    pipeline = await with_event(d, {"$set": {"state": "ready", "pinned": pinned, "ready_at": _now()},
                                    "$inc": {"rev": 1}}, "storage.asset_ready", aid, "rev")
    await d[ASSETS].update_one({"_id": aid, "state": "reserved", "rev": 0}, pipeline)
    await usage.count(d, purpose, bytes_put=len(body), objects_put=1, bytes_pinned=len(sealed.ciphertext), **tries)
    await _audit(d, "pinned_variant", aid, purpose, owner)
    return aid


async def original(d, aid: str, owner: str, purpose: str) -> dict | None:
    """T17 P3: an owner's ready, client-uploaded asset (not a variant), for the sanitise step; None otherwise."""
    return await d[ASSETS].find_one({"_id": aid, "owner": owner, "purpose": purpose, "state": "ready",
                                     "variant": {"$exists": False}}, {"content_type": 1, "size": 1})
