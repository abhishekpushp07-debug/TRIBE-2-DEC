"""Account deletion, request and grace (Tribe 18 P3a, CS-024; REQ-111/112; D-65). Identity owns the workflow.

- `identity_deletions`: one document per account (`_id` = account ID). `state` is `pending` or `cancelled`, with
  `requested_at`, `effective_at` (14 days later) and `rev`, a compare-and-set revision for every change.
- Each change appends its security notice event (`identity.deletion_requested` / `identity.deletion_cancelled`, IDs
  only) to the document's own `pending_events` in the same write (the T13 outbox), so the notice can't be lost or
  doubled. The `security_notice` consumer sends it (one bilateral line, D-35).
- While pending, the account is **closing**. `Lifecycle` (installed into `policy.providers.REAL`) answers it, so
  `owner_facts` carries `closing` and the policy denies the card, preview, avatar and `filter_candidates`. Block and
  mute writes that target it get the canonical 404.
- The erase itself (the staged runner after `effective_at`) is P3b; nothing here deletes data.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from pymongo.errors import DuplicateKeyError

from modules.platform_events.producer import with_event
from modules.policy import providers

from . import devices, public

DELETIONS = "identity_deletions"
GRACE = timedelta(days=14)
FRESH_SIGN_IN = timedelta(minutes=10)
HIDDEN = ["pending", "erasing", "erased"]  # T18 P3b-1: closing from the request on; it never comes back
REQUESTED, CANCELLED = "identity.deletion_requested", "identity.deletion_cancelled"


def clock() -> datetime:
    return datetime.now(timezone.utc)


def _aware(dt):
    return dt if dt is None or dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def view(doc: dict | None) -> dict:
    if not doc or doc.get("state") != "pending":
        return {"state": "none" if not doc else doc["state"], "effective_at": None, "rev": (doc or {}).get("rev", 0)}
    return {"state": "pending", "effective_at": _aware(doc["effective_at"]), "requested_at": _aware(doc["requested_at"]),
            "rev": doc["rev"]}


async def status(d, account_id: str) -> dict:
    return view(await d[DELETIONS].find_one({"_id": account_id}, {"pending_events": 0}))


async def fresh_session(d, session_id: str) -> bool:
    """Proof by a sign-in within the last 10 minutes on this session (its `created_at` is the sign-in)."""
    s = await d.identity_sessions.find_one({"_id": session_id, "revoked_at": None}, {"created_at": 1})
    return bool(s) and clock() - _aware(s["created_at"]) <= FRESH_SIGN_IN


async def request(d, account_id: str, session_id: str) -> tuple[dict, bool]:
    """Start the grace period (idempotent: a pending request is returned as is). Returns (status, started now).
    Then every OTHER session is ended; this one stays so the member can cancel."""
    for _ in range(5):
        doc = await d[DELETIONS].find_one({"_id": account_id}, {"pending_events": 0})
        if doc and doc.get("state") == "pending":
            return view(doc), False
        now = clock()
        upd = await with_event(d, {"$set": {"state": "pending", "requested_at": now, "effective_at": now + GRACE},
                                   "$inc": {"rev": 1}}, REQUESTED, account_id, "rev")
        try:
            r = await d[DELETIONS].update_one({"_id": account_id, "rev": doc["rev"]} if doc else {"_id": account_id},
                                              upd, upsert=doc is None)
        except DuplicateKeyError:
            continue
        if r.matched_count == 1 or r.upserted_id is not None:
            await devices.end_others(d, account_id, session_id)
            return await status(d, account_id), True
    raise RuntimeError("deletion request: too much contention")


async def cancel(d, account_id: str, expected_rev: int) -> dict | None:
    """Cancel during grace: a compare-and-set on `rev` (and still before `effective_at`). None: nothing pending at
    that rev (the caller answers 409 with the current status)."""
    upd = await with_event(d, {"$set": {"state": "cancelled", "cancelled_at": clock()}, "$inc": {"rev": 1}},
                           CANCELLED, account_id, "rev")
    r = await d[DELETIONS].update_one({"_id": account_id, "state": "pending", "rev": expected_rev,
                                       "effective_at": {"$gt": clock()}}, upd)
    return await status(d, account_id) if r.modified_count == 1 else None


class Lifecycle:
    """The policy's lifecycle provider: an account with a pending deletion is closing."""
    def __init__(self, db):
        self.db = db

    async def closing(self, account_id: str) -> bool:
        return await self.db()[DELETIONS].find_one({"_id": account_id, "state": {"$in": HIDDEN}},
                                                   {"_id": 1}) is not None or await self.erased(account_id)

    async def closing_among(self, account_ids) -> frozenset[str]:
        ids = list(account_ids)
        if not ids:
            return frozenset()
        return frozenset([doc["_id"] async for doc in self.db()[DELETIONS].find(
            {"_id": {"$in": ids}, "state": {"$in": HIDDEN}}, {"_id": 1})]) | await public.erased(self.db(), ids)

    async def erased(self, account_id: str) -> bool:
        """T18 P3b-3: the erase register has the account (stage 7). Read from the register, not the deletion row,
        so a restored or lost deletion row changes nothing."""
        return bool(await public.erased(self.db(), [account_id]))


def install(db) -> None:
    providers.REAL.lifecycle = Lifecycle(db)
