"""Profiles (Tribe 17 P1, CS-019; REQ-85..REQ-88).

- One profile per account: `_id` is the account id. Fields `display_name`, `headline`, `pronouns`. P3 adds the
  avatar. Every field has its own audience, stored as a typed scope document (`policy.to_doc`).
- Defaults: display_name Campus, headline and pronouns Owner. This phase offers Owner, Campus and Public; the other
  lattice levels are representable (`policy.lattice`) and refused here as `profile_audience_unavailable`.
- Public needs the owner's public eligibility (provider; false for everyone until Tribe 23) and an explicit
  `public_assent` on that change. Both are decided by `policy.may_set`.
- An edit names the `profile_rev` the owner last saw. One compare-and-set on it: a mismatch is 409
  `profile_conflict`. A success bumps `profile_rev` and `policy_epoch` and appends `profile.changed` (IDs only) in
  the same document write (T13 outbox).
- Every read for another person goes through `read_for`, which loads the current document and asks
  `policy.decide` per field; nothing is cached, so an older epoch can never grant access (REQ-88). A denied field
  is absent: zero bytes.
- Profile values are never logged and never put in an event.
"""
from __future__ import annotations

import hashlib
import os
import secrets
from datetime import datetime, timezone

from motor.motor_asyncio import AsyncIOMotorClient
from pymongo.errors import DuplicateKeyError

from modules import policy
from modules.platform_events import restrictions
from modules.platform_events.producer import with_event
from modules.policy import providers
from modules.trust import revocations

from .migrations import read as _read
from .text import Invalid, clean

PROFILES = "profile_records"
RETIRED = "profile_retired_handles"  # T18 P3b-2: an erased profile's handle, never issued again (profile.0003)
FIELDS = ("display_name", "headline", "pronouns", "avatar")  # P3: avatar's value is its served asset id
DEFAULTS: dict[str, policy.Scope] = {"display_name": policy.CampusScope(), "headline": policy.OwnerScope(),
                                     "pronouns": policy.OwnerScope(), "avatar": policy.CampusScope()}
OFFERED = {"owner": policy.OwnerScope(), "campus": policy.CampusScope(), "public": policy.PublicScope()}
SELECTABLE = frozenset(OFFERED)
_client = None


def db():
    global _client
    if _client is None:
        _client = AsyncIOMotorClient(os.environ["MONGO_URL"], serverSelectionTimeoutMS=2000, tz_aware=True)
    return _client[os.environ.get("PROFILE_DB_NAME") or os.environ.get("IDENTITY_DB_NAME") or os.environ["DB_NAME"]]


class Problem(Exception):
    def __init__(self, status: int, code: str, title: str, **extra):
        super().__init__(code)
        self.status, self.code, self.title, self.extra = status, code, title, extra


def _now():
    return datetime.now(timezone.utc)


def _fields(doc: dict | None) -> dict[str, dict]:
    stored = (doc or {}).get("fields") or {}
    return {f: stored.get(f) or {"value": None, "scope": policy.to_doc(DEFAULTS[f])} for f in FIELDS}


async def new_handle(d) -> str:
    """P2 (REQ-90): the card's opaque handle. Random, so it says nothing about the email or the account id.
    T18 P3b-2: never a retired handle (an erased profile's), so an old link can never reach a new member."""
    for _ in range(5):
        h = "pf_" + secrets.token_hex(10)
        if await d[RETIRED].find_one({"handle": h}, {"_id": 1}) is None:
            return h
    raise RuntimeError("new_handle: no free handle")


async def retire_handle(d, handle: str) -> None:
    """Idempotent: an upsert on `handle` (unique, profile.0003); a second call for the same handle is a no-op."""
    try:
        await d[RETIRED].update_one({"handle": handle}, {"$setOnInsert": {"retired_at": _now()}}, upsert=True)
    except DuplicateKeyError:  # two concurrent first retirements: the index lets one in
        pass


async def ensure_handle(d, account_id: str) -> None:
    """Give an existing profile its handle (profiles created before P2); a no-op once it has one."""
    for _ in range(3):
        try:
            await d[PROFILES].update_one({"_id": account_id, "handle": {"$exists": False}},
                                         {"$set": {"handle": await new_handle(d)}})
            return
        except DuplicateKeyError:
            continue


def view(doc: dict | None) -> dict:
    """The owner's own view: every field with its value and audience kind."""
    return {"profile_rev": (doc or {}).get("profile_rev", 0), "policy_epoch": (doc or {}).get("policy_epoch", 0),
            "handle": (doc or {}).get("handle"),
            "fields": {f: {"value": shown(f, v.get("value")), "audience": v["scope"]["kind"]}
                       for f, v in _fields(doc).items()}}


def shown(field: str, value):
    """P3: the avatar is shown as `{asset_id}` (the client asks storage for a read grant); text fields as text."""
    if field == "avatar":
        return {"asset_id": value} if value else None
    return value


async def get(d, account_id: str) -> dict | None:
    return _read(PROFILES, await d[PROFILES].find_one({"_id": account_id}, {"pending_events": 0, "relay_fence": 0}))


async def commit(d, account_id: str, expected_rev: int, doc: dict | None, fields: dict[str, dict],
                 writer: str | None = None, narrowed: list[str] | None = None) -> bool:
    """The one profile write (T17-R3): a compare-and-set on `profile_rev` that bumps it and `policy_epoch` and appends
    `profile.changed` (IDs only). At `profile_rev` 0 it is the first write: an upsert that creates the record with
    its defaults and handle; a concurrent first write loses on the unique `_id` (DuplicateKeyError) or the filter.
    False means another write won (the caller answers 409).
    `writer` (T19 P3a-R1, D-77): a moderation decision ID, kept in `moderation_writes` (the last 20) in the same
    write, so a resumed action can tell its own effect from an author's edit. Never in a view or an event.
    `narrowed` (T21 P3, REQ-196): the fields whose audience narrows in this write; their one revocation entry and
    `trust.revoked` ride in the same pipeline, so they commit with the change or not at all."""
    now = _now()
    sets = {"fields": fields, "updated_at": now, **({} if doc else {"created_at": now, "handle": await new_handle(d)})}
    also = [revocations.pending(revocations.new_id(), revocations.entry("audience_narrowed", [account_id],
                                                                         fields=narrowed))] if narrowed else []
    pipeline = await with_event(d, {"$set": sets, "$inc": {"profile_rev": 1, "policy_epoch": 1}}, "profile.changed",
                                account_id, "profile_rev", also=also)
    if writer:
        pipeline.append({"$set": {"moderation_writes": {"$slice": [{"$concatArrays": [
            {"$ifNull": ["$moderation_writes", []]}, [{"$literal": writer}]]}, -20]}}})
    flt = {"_id": account_id, "profile_rev": expected_rev} if expected_rev else {"_id": account_id,
                                                                                   "profile_rev": {"$exists": False}}
    try:
        r = await d[PROFILES].update_one(flt, pipeline, upsert=not expected_rev)
    except DuplicateKeyError:
        return False
    return not (r.matched_count == 0 and r.upserted_id is None)


async def patch(d, account_id: str, expected_rev: int, changes: dict[str, dict], p=None) -> dict:
    doc = await get(d, account_id)
    if (doc or {}).get("profile_rev", 0) != expected_rev:
        raise Problem(409, "profile_conflict", "This profile changed since you loaded it. Reload and try again.",
                      profile_rev=(doc or {}).get("profile_rev", 0))
    current = _fields(doc)
    before = {f: v["scope"] for f, v in current.items()}
    owner = await providers.owner_facts(account_id, p)
    now = _now()
    for name, ch in changes.items():
        if name not in FIELDS:
            raise Problem(422, "profile_invalid", "That profile field does not exist.", field=name, rule="unknown_field")
        entry = dict(current[name])
        if name == "avatar" and "value" in ch:  # P3: only the avatar routes set or clear it
            raise Problem(422, "profile_invalid", "Set or remove the photo with the photo controls.", field=name,
                          rule="avatar_via_upload")
        if "value" in ch:
            try:
                entry["value"] = clean(name, ch["value"])
            except Invalid as e:
                raise Problem(422, "profile_invalid", "That value is not allowed for this field.", field=e.field,
                              rule=e.rule) from None
        kind = ch.get("audience") or entry["scope"]["kind"]
        scope = OFFERED.get(kind)
        if scope is None:
            raise Problem(422, "profile_audience_unavailable", "That audience is not available yet.", field=name)
        ok = policy.may_set(scope, bool(ch.get("public_assent")), owner.public_eligible, SELECTABLE)
        if not ok.allow:
            raise Problem(*{"public_ineligible": (403, "profile_public_ineligible",
                                                  "Public is not available for your account yet."),
                            "public_no_assent": (422, "profile_public_assent_required",
                                                 "Confirm that you want this field to be public."),
                            }.get(ok.reason, (422, "profile_audience_unavailable", "That audience is not available yet.")),
                          field=name)
        entry["scope"] = policy.to_doc(scope)
        entry["public_assent_at"] = now if policy.is_public(scope) else None
        if name == "display_name" and entry["value"] is None:
            raise Problem(422, "profile_invalid", "That value is not allowed for this field.", field=name,
                          rule="length")
        current[name] = entry
    narrowed = sorted(f for f in changes if doc is not None and policy.narrowed(before[f], current[f]["scope"]))
    if not await commit(d, account_id, expected_rev, doc, current, narrowed=narrowed):
        latest = await get(d, account_id)
        raise Problem(409, "profile_conflict", "This profile changed since you loaded it. Reload and try again.",
                      profile_rev=(latest or {}).get("profile_rev", 0))
    await ensure_handle(d, account_id)
    return view(await get(d, account_id))


def subject(doc: dict | None, owner, state: str = "active") -> policy.Subject:
    """The policy subject from the current stored document. An unreadable audience is denied (Owner never leaks)."""
    fas = {}
    for f, v in _fields(doc).items():
        try:
            scope = policy.from_doc(v.get("scope"))
        except policy.UnknownAudience:
            scope = policy.OwnerScope()
        fas[f] = policy.FieldAudience(scope, bool(v.get("public_assent_at")))
    state = "hidden" if getattr(owner, "moderation_hidden", False) and state == "active" else state  # T19 P3a-2
    state = "closing" if getattr(owner, "closing", False) and state in ("active", "hidden") else state  # T18 P3a
    state = "erased" if getattr(owner, "erased", False) else state  # T18 P3b-3: erased dominates
    return policy.Subject(owner_id=doc["_id"], fields=fas, epoch=doc.get("policy_epoch", 0), state=state,
                          owner_campus_id=owner.campus_id, owner_tribe_id=owner.tribe_id,
                          owner_public_eligible=owner.public_eligible)


async def read_for(d, viewer_id: str | None, owner_id: str, client: str = "current", p=None) -> dict[str, str | None]:
    """The fields of `owner_id`'s profile that `viewer_id` may see now, and nothing else (REQ-85, REQ-88)."""
    doc = await get(d, owner_id)
    if doc is None:
        return {}
    subj = subject(doc, await providers.owner_facts(owner_id, p))
    who = await providers.viewer(viewer_id, owner_id, client, p)
    return {f: shown(f, v["value"]) for f, v in _fields(doc).items() if policy.decide(who, subj, f).allow}


# ------------------------------------------------------------------------------------------- P2: the card
CLOSED = "closed"


async def _state(d, owner_id: str) -> str:
    """A closed or erased account (the T14 restriction watermark) has no card."""
    return CLOSED if await restrictions.watermarks(d, [owner_id]) else "active"


def _visible(doc: dict, subj: policy.Subject, who: policy.Viewer) -> tuple[dict, list]:
    fields, klass = {}, []
    for f, v in _fields(doc).items():
        dec = policy.decide(who, subj, f)
        if dec.allow and v.get("value") is not None:  # P3: an unset field (no avatar yet) is not shown at all
            fields[f] = shown(f, v["value"])
            klass.append(f"{f}:{dec.reason}")
    return fields, klass


def etag(doc: dict, klass: list) -> str:
    """REQ-90: hash(profile_rev, policy_epoch, viewer class). The class is which fields the viewer may see and why,
    so two viewers who see the same thing share it, and any narrowing changes it."""
    raw = f"{doc.get('profile_rev', 0)}|{doc.get('policy_epoch', 0)}|{','.join(sorted(klass))}"
    return '"' + hashlib.sha256(raw.encode()).hexdigest()[:32] + '"'


async def card(d, viewer_id: str | None, handle: str, client: str = "current", p=None) -> tuple[dict, str] | None:
    """The card `viewer_id` may see now: (body, ETag), or None for every unavailable reason alike (REQ-91)."""
    doc = _read(PROFILES, await d[PROFILES].find_one({"handle": handle}, {"pending_events": 0, "relay_fence": 0}))
    if doc is None:
        return None
    subj = subject(doc, await providers.owner_facts(doc["_id"], p), await _state(d, doc["_id"]))
    fields, klass = _visible(doc, subj, await providers.viewer(viewer_id, doc["_id"], client, p))
    if not fields:
        return None
    body = {"handle": handle, "fields": fields}
    m = await providers.mute_for(viewer_id, doc["_id"], p)  # T18 P2: the viewer's own mute marker, viewer only
    if m is not None:
        until = m["until"]
        body["muted"] = {"until": until.isoformat() if until else None}
        klass = [*klass, f"muted:{body['muted']['until']}"]  # a mute or re-mute changes the viewer's ETag only
    return body, etag(doc, klass)


async def staff_view(d, owner_id: str, p=None) -> dict:
    """T19 P3a-1 (REQ-141): what a safety reviewer with a live claim sees of `owner_id`: the fields shared beyond
    Owner, decided by `policy.staff_visible`. Owner-only fields are never in it. The avatar is `{asset_id}`."""
    doc = await get(d, owner_id)
    if doc is None:
        return {}
    subj = subject(doc, await providers.owner_facts(owner_id, p), await _state(d, owner_id))
    return {f: shown(f, v["value"]) for f, v in _fields(doc).items()
            if v.get("value") is not None and f in subj.fields and policy.staff_visible(subj.fields[f])}


SYNTHETIC = "synthetic_preview_viewer"


async def preview(d, account_id: str, as_: str, p=None) -> dict:
    """REQ-94: the owner's own card as a synthetic guest or same-campus member sees it, decided by the policy."""
    doc = await get(d, account_id)
    if doc is None:
        return {"as": as_, "fields": {}}
    owner = await providers.owner_facts(account_id, p)
    subj = subject(doc, owner, await _state(d, account_id))
    who = policy.Viewer() if as_ == "guest" else policy.Viewer(
        account_id=SYNTHETIC, campus_id=owner.campus_id, campus_active=owner.campus_id is not None,
        campus_verified=owner.campus_id is not None)
    return {"as": as_, "fields": _visible(doc, subj, who)[0]}


# ------------------------------------------------------------------------------- T18 P1: for relationships (block)
async def account_for_handle(d, handle: str) -> str | None:
    """The account behind an opaque card handle, or None. For the block routes, which address members by handle."""
    if not isinstance(handle, str) or not 1 <= len(handle) <= 40:
        return None
    doc = await d[PROFILES].find_one({"handle": handle}, {"_id": 1})
    return doc["_id"] if doc else None


async def handles_for(d, account_ids: list[str]) -> dict[str, str]:
    """account id -> handle, for the blocked list (only handles, never another field)."""
    return {doc["_id"]: doc["handle"] async for doc in d[PROFILES].find({"_id": {"$in": account_ids}},
                                                                        {"handle": 1}) if doc.get("handle")}


def written_by(doc: dict | None, writer: str) -> bool:
    """T19 P3a-R1: whether this moderation decision's profile write is already in (see `commit`)."""
    return writer in ((doc or {}).get("moderation_writes") or [])


async def bump_policy_epoch(d, account_id: str) -> None:
    """T18 P1 (REQ-101): a relationship changed, so every cached card or ETag of this profile is stale. A profile that
    doesn't exist yet has nothing cached, so nothing is created."""
    await d[PROFILES].update_one({"_id": account_id}, {"$inc": {"policy_epoch": 1}})


async def erase(d, account_id: str) -> dict:
    """T18 P3b-2 (CS-024), the erase runner's stage 4. The handle is retired for good first, then one
    compare-and-set tombstones the record: state erased, every field value gone, the handle unset, rev and epoch
    bumped, one IDs-only `profile.changed`. The filter (`state != erased`) means a resume appends no second event."""
    doc = await d[PROFILES].find_one({"_id": account_id}, {"handle": 1, "state": 1})
    if doc is None:  # T21 P3: no profile, yet the stage was reached: its one entry is the ledger row itself
        await revocations.record(d, f"erasure:{account_id}", revocations.entry("erasure", [account_id]))
        return {"purged": {"profile_fields": 0}}
    if doc.get("handle"):
        await retire_handle(d, doc["handle"])
    if doc.get("state") != "erased":  # T21 P3: the erasure's one revocation entry rides in the tombstone write
        also = [revocations.pending(revocations.new_id(f"erasure:{account_id}"),
                                    revocations.entry("erasure", [account_id]))]
        pipeline = await with_event(d, {"$set": {"state": "erased", "fields": {}, "erased_at": _now()},
                                        "$inc": {"profile_rev": 1, "policy_epoch": 1}, "$unset": ["handle"]},
                                    "profile.changed", account_id, "profile_rev", also=also)
        await d[PROFILES].update_one({"_id": account_id, "state": {"$ne": "erased"}}, pipeline)
    return {"purged": {"profile_fields": 1},
            "retained_restricted": {"profile_records": "the IDs-only tombstone (state erased)",
                                    "profile_retired_handles": "the retired handle, kept for good"}}
