"""Safety report routes (Tribe 19 P1, CS-133; REQ-119-REQ-127): `/api/v1/reports`.

- `POST /api/v1/reports` returns 201 with a neutral receipt `{receipt_id, received_at}`. It takes a T11
  Idempotency-Key, and a replay returns the sealed first answer.
- `GET /api/v1/reports/mine` lists my reports, newest first, with a T11 cursor: state and dates only, never a
  note, a subject or an outcome.
- **Budget:** the `safety` class (its own pool, REQ-127).
- **Flag:** `safety.reporting` is safety class and stays always on. Reporting routes are never flag-guarded
  (`require_flag` refuses a safety-class key, AR DR SF40).
"""
from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from modules import trust  # T21 P1 (CS-139): the one capability check
from modules.identity import public as identity_public
from modules.identity.actor import Actor, IdentityRoute, require_actor
from modules.identity.routes import NO_STORE, _actor_scope, db
from modules.platform_api import budgets, idempotency
from modules.platform_api import cursor as codec
from modules.platform_api.problems import problem
from modules.profile import store as profiles

from . import policy, store

router = APIRouter(prefix="/api/v1/reports", route_class=IdentityRoute, tags=["safety"])
ROUTE, PAGE_MAX = "safety.reports.mine", 50
NOBODY = "acc_nobody"  # stands in for an unknown handle, so every path does the same lookups (Q-2)


class ReportIn(BaseModel):
    kind: str = Field(min_length=1, max_length=20)
    handle: str = Field(min_length=1, max_length=40)
    category: str = Field(min_length=1, max_length=40)
    note: str | None = Field(default=None, max_length=2000)  # 500 after NFC and trim; checked in the store


class Receipt(BaseModel):
    receipt_id: str
    status: str  # received (JRN-93); a repeat returns the open report's own status
    received_at: datetime


class MyReport(BaseModel):
    receipt_id: str
    kind: str
    category: str
    state: str  # received | in_review | reviewed
    received_at: datetime
    reviewed_at: datetime | None


class MyReports(BaseModel):
    reports: list[MyReport]
    next_cursor: str | None


async def _subject(reporter: str, handle: str) -> tuple[str | None, str, bool]:
    """(account, subject key, resolved). The same two lookups for every target (REQ-120). REQ-155 (D-73): every live
    account resolves, whether closing, hidden by audience or blocked either way; only an unknown handle or an erased
    account (its handle retired, or the register has it) stays unresolved."""
    acc = await profiles.account_for_handle(profiles.db(), handle)
    who = acc or NOBODY
    erased = bool(await identity_public.erased(db(), [who]))
    resolved = bool(acc) and not erased
    return acc, (acc if resolved else store.opaque(handle)), resolved


def _refused(e: store.Refused) -> JSONResponse:
    r = problem(e.status, e.code)
    if e.retry_after is not None:
        r.headers["Retry-After"] = str(e.retry_after)
    return r


@router.post("", status_code=201, response_model=Receipt)
async def report(body: ReportIn, actor: Actor = Depends(require_actor)):
    try:
        store.check(body.kind, body.category)
        note = store.clean_note(body.note)
        acc, subject, resolved = await _subject(actor.account_id, body.handle)
        if acc is not None and not store.can_report(actor.account_id, acc):
            raise store.Refused(422, "report_self")
        r = await store.submit(db(), actor.account_id, subject, resolved, body.kind, body.category, note)
    except store.Refused as e:
        if e.code == "report_limit":
            await trust.signal("report_limit", actor.account_id)  # T21 P1 (REQ-192); reporting is never restricted
        return _refused(e)
    return JSONResponse({"receipt_id": r["receipt_id"], "status": r["status"], "received_at": r["received_at"].isoformat()},
                        status_code=201, headers=NO_STORE)


@router.get("/mine", response_model=MyReports)
async def mine(cursor: str | None = None, limit: int = Query(20, ge=1, le=PAGE_MAX),
               actor: Actor = Depends(require_actor)):
    try:
        after = codec.open_cursor(cursor, ROUTE, actor.account_id, {})[0] if cursor else None
    except codec.InvalidCursor:
        return codec.invalid_cursor()
    rows = await store.mine(db(), actor.account_id, after, limit + 1)
    more = len(rows) > limit
    rows = rows[:limit]
    nxt = codec.seal(ROUTE, actor.account_id, {}, [rows[-1]["_id"]]) if more else None
    return JSONResponse({"reports": [{"receipt_id": r["_id"], "kind": r["kind"], "category": r["category"],
                                      "state": r["state"], "received_at": store._utc(r["received_at"]).isoformat(),
                                      "reviewed_at": r["reviewed_at"].isoformat() if r.get("reviewed_at") else None}
                                     for r in rows], "next_cursor": nxt}, headers=NO_STORE)


assert set(policy.SELECTABLE) <= set(policy.TABLE)
idempotency.register("safety.report", "POST", router.prefix, _actor_scope, db)
budgets.register(router.prefix, "safety")
