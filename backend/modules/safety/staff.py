"""Safety staff: grants, claims and the audited case read (Tribe 19 P3a-1, CS-135; REQ-138-REQ-141; D-72, D-74).

- **Grants (REQ-138):** `safety_staff` holds one row per staff account: role `moderator` or `lead`, the lanes they
  may claim (a subset of L, S0, S1, S2, S3), and scope `platform`. `campus` and `tribe` scopes are representable in
  `SCOPES` but refused until campuses exist (Tribe 23). Grants change only through `ops safety staff`, which audits
  every accepted call with IDs only. `live_grant` is read on every staff request, so a revocation applies to the next
  request.
- **Claims (REQ-140):** claim next takes the open case with the highest severity among the claimant's lanes
  (S0, then L, S1, S2, S3), then the earliest `due_at`, in one `find_one_and_update` whose filter only matches a case
  with no live claim. The case carries `claim: {by, fence, until}`. `claim_seq` is the fence, incremented on every
  claim, so a case has at most one live claim. A claim lasts 15 minutes. Renew and release are compare-and-sets on
  `claim.by` and `claim.fence`. An expired claim needs no write: the next claim filter treats it as free.
- **Case read (REQ-141):** only the live claimant of an open case gets it. Anyone else gets the same canonical 404 as an unknown
  route. It returns severity, categories with counts, due times, state, `rev`, the reporters' notes (category, note,
  received time) and the subject's fields shared beyond Owner (`profile.store.staff_view`, decided by
  `policy.staff_visible`). The avatar comes with a T16 read grant bound to the staff account. It never returns a
  reporter's account ID, handle or email, or an Owner-only field. Every read writes one IDs-only row in
  `safety_access` (staff, case, time).
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from pymongo import ReturnDocument

from modules.identity.accounts import ulid

from . import policy
from .cases import CASES
from .store import REPORTS

STAFF, ACCESS = "safety_staff", "safety_access"
ROLES = ("moderator", "lead")
SCOPES = ("platform", "campus", "tribe")  # representable; only `platform` is granted in this phase
CLAIM_TTL = timedelta(minutes=15)


class Refused(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def clock() -> datetime:
    return datetime.now(timezone.utc)


def db():
    from modules.identity.routes import db as identity_db  # noqa: PLC0415 - the one app database
    return identity_db()


def _lanes(lanes) -> list[str]:
    if not isinstance(lanes, (list, tuple)) or not lanes:
        raise Refused("lanes_required")
    out = sorted(set(lanes), key=policy.SEVERITY_ORDER.index) if set(lanes) <= set(policy.QUEUES) else None
    if out is None:
        raise Refused("lanes_unknown")
    return out


async def grant(d, account_id: str, role: str, lanes, scope: str = "platform") -> dict:
    if role not in ROLES:
        raise Refused("role_unknown")
    if scope not in SCOPES:
        raise Refused("scope_unknown")
    if scope != "platform":
        raise Refused("scope_unavailable")  # campus and Tribe scopes wait for campuses (Tribe 23)
    from modules.identity.public import erased, method_count_for  # noqa: PLC0415 - identity owns accounts
    if not await method_count_for(d, account_id):
        raise Refused("account_unknown")
    if await erased(d, [account_id]):
        raise Refused("account_unavailable")
    doc = {"role": role, "lanes": _lanes(lanes), "scope": scope, "granted_at": clock()}
    await d[STAFF].update_one({"_id": account_id}, {"$set": doc, "$inc": {"rev": 1}}, upsert=True)
    return {"account_id": account_id, **doc}


async def revoke(d, account_id: str) -> bool:
    return (await d[STAFF].delete_one({"_id": account_id})).deleted_count == 1


async def release_all(d, account_id: str) -> list[str]:
    """T19 P3a-R3: after a revoke, every claim this account holds goes back to its queue at once. One compare-and-set
    per case on `claim.by` and `claim.fence`, so a claim won by someone else in between is never touched. Expired
    claims are cleared too (they are free already; clearing them keeps `claim.by` honest). Returns the case IDs."""
    out = []
    async for c in d[CASES].find({"claim.by": account_id}, {"claim.fence": 1}):
        r = await d[CASES].update_one({"_id": c["_id"], "claim.by": account_id, "claim.fence": c["claim"]["fence"]},
                                      {"$set": {"claim": None}})
        if r.modified_count:
            out.append(c["_id"])
    return sorted(out)


async def list_staff(d) -> list[dict]:
    return [{"account_id": s["_id"], "role": s["role"], "lanes": s["lanes"], "scope": s["scope"]}
            async for s in d[STAFF].find({}).sort("_id", 1)]


async def live_grant(d, account_id: str | None) -> dict | None:
    """Read on every staff request (REQ-138): no cache, so a revocation applies to the next request."""
    if not account_id:
        return None
    g = await d[STAFF].find_one({"_id": account_id})
    return g if g and g.get("scope") == "platform" and g.get("role") in ROLES else None


def _claim_view(c: dict) -> dict:
    return {"case_id": c["_id"], "severity": c["severity"], "due_at": c["due_at"], "rev": c["rev"],
            "claim": {"fence": c["claim"]["fence"], "until": c["claim"]["until"]}}


async def claim_next(d, staff: dict) -> dict | None:
    """REQ-140: the most severe lane first, then the earliest due. None when the claimant's lanes are empty."""
    now = clock()
    for sev in [s for s in policy.SEVERITY_ORDER if s in staff["lanes"]]:
        c = await d[CASES].find_one_and_update(
            {"open": True, "severity": sev, "$or": [{"claim": None}, {"claim.until": {"$lte": now}}]},
            [{"$set": {"claim_seq": {"$add": [{"$ifNull": ["$claim_seq", 0]}, 1]}}},
             {"$set": {"claim": {"by": staff["_id"], "fence": "$claim_seq", "until": now + CLAIM_TTL, "at": now}}}],
            sort=[("due_at", 1)], projection={"links": 0, "reporters": 0}, return_document=ReturnDocument.AFTER)
        if c:
            return _claim_view(c)
    return None


def _mine(staff_id: str, now: datetime) -> dict:
    return {"claim.by": staff_id, "claim.until": {"$gt": now}}


async def renew(d, staff_id: str, case_id: str) -> dict | None:
    now = clock()
    c = await d[CASES].find_one_and_update({"_id": case_id, "open": True, **_mine(staff_id, now)},
                                           {"$set": {"claim.until": now + CLAIM_TTL}},
                                           projection={"links": 0, "reporters": 0}, return_document=ReturnDocument.AFTER)
    return _claim_view(c) if c else None


async def release(d, staff_id: str, case_id: str) -> bool:
    now = clock()
    r = await d[CASES].update_one({"_id": case_id, **_mine(staff_id, now)}, {"$set": {"claim": None}})
    return r.modified_count == 1


async def claims_subject(staff_id: str, subject: str) -> bool:
    """For the staff-bound avatar read grant: a live grant and a live claim on an open case about `subject`."""
    d = db()
    if await live_grant(d, staff_id) is None:
        return False
    return await d[CASES].find_one({"subject": subject, "open": True, **_mine(staff_id, clock())}, {"_id": 1}) is not None


async def read_case(d, staff_id: str, case_id: str, role: str = "moderator") -> dict | None:
    """REQ-141 for the live claimant only; None (the canonical 404) for anyone else."""
    from modules.platform_storage import reads, uploads  # noqa: PLC0415
    from modules.profile import store as profiles  # noqa: PLC0415
    now = clock()
    c = await d[CASES].find_one({"_id": case_id, "open": True, **_mine(staff_id, now)}, {"reporters": 0})
    if c is None:
        return None
    cats: dict[str, int] = {}
    notes, dues = [], []
    async for r in d[REPORTS].find({"case_id": case_id}, {"category": 1, "note": 1, "received_at": 1}).sort("_id", 1):
        cats[r["category"]] = cats.get(r["category"], 0) + 1
        rec = r["received_at"] if r["received_at"].tzinfo else r["received_at"].replace(tzinfo=timezone.utc)
        dues.append({"category": r["category"], "received_at": rec, "due_at": rec + policy.TABLE[r["category"]][1]})
        if r.get("note"):
            notes.append({"category": r["category"], "note": r["note"], "received_at": rec})
    fields = await profiles.staff_view(profiles.db(), c["subject"])
    profile_rev = ((await profiles.get(profiles.db(), c["subject"])) or {}).get("profile_rev", 0)  # P3a-R2 (D-79)
    avatar = fields.get("avatar")
    if avatar:
        try:
            g = await reads.issue(uploads.db(), staff_id, avatar["asset_id"])
            fields["avatar"] = {"asset_id": avatar["asset_id"], "read_grant": g["read_grant"],
                                "expires_at": g["expires_at"]}
        except uploads.Problem:
            fields.pop("avatar")  # not readable now (revoked, held or restricted): show nothing, never an error
    await d[ACCESS].insert_one({"_id": "acc_" + ulid(int(now.timestamp() * 1000)), "staff": staff_id,
                                "case_id": case_id, "at": now})
    return {"case_id": c["_id"], "state": c.get("state", "open"), "severity": c["severity"], "due_at": c["due_at"],
            "rev": c["rev"], "report_count": c["report_count"], "categories": cats, "dues": dues, "notes": notes,
            "first_received_at": c.get("first_received_at"), "policy": c.get("policy"),
            "claim": {"fence": c["claim"]["fence"], "until": c["claim"]["until"]},
            "subject": {"fields": fields, "profile_rev": profile_rev}, "vocab": policy.staff_vocab(role)}
