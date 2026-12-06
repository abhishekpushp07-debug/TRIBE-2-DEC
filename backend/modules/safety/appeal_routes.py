"""Notices and appeals routes, for members (Tribe 20 P2a2-1, CS-137; REQ-166-REQ-169, REQ-173): `appeals.py`.

- `GET /api/v1/safety/notices/mine`: my notices, newest first, with a T11 cursor.
- `POST /api/v1/safety/appeals` `{decision_id, statement}` with a T11 Idempotency-Key (required, else 428): 201
  with the new appeal's status, 200 with the existing one, `409 appeal_window_closed`, 422 for the statement, and
  the canonical 404 (the same bytes as an unknown route) for anyone but the subject.
- **Budget:** the `safety` class (the prefix is registered by the staff routes). Never flag-guarded: a member can
  always see and appeal a decision about them.
"""
from __future__ import annotations

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from modules import trust  # T21 P1 (CS-139): the one capability check
from modules.identity.actor import Actor, IdentityRoute, require_actor
from modules.identity.routes import NO_STORE, _actor_scope, db
from modules.platform_api import cursor as codec
from modules.platform_api import idempotency
from modules.platform_flags.guard import problem_404

from . import appeals

router = APIRouter(prefix="/api/v1/safety", route_class=IdentityRoute, tags=["safety"])
ROUTE, PAGE_MAX = "safety.notices.mine", 50


class AppealIn(BaseModel):
    decision_id: str = Field(min_length=1, max_length=64)
    statement: str = Field(default="", max_length=4000)  # 1,000 after NFC and trim; checked in appeals.statement


class AppealStatus(BaseModel):
    appeal_id: str
    status: str  # submitted | in_review | upheld | reversed
    submitted_at: datetime
    in_review_at: datetime | None
    decided_at: datetime | None


class RestrictionView(BaseModel):  # T21 P1 (REQ-193)
    capabilities: list[str]
    until: datetime
    state: str  # active | ended | lifted
    lifted_at: datetime | None = None


class Notice(BaseModel):
    decision_id: str
    action: str  # remove_avatar | clear_fields | hide_profile
    reason_code: str
    decided_at: datetime
    appeal_window_ends_at: datetime
    appeal: AppealStatus | None
    restriction: RestrictionView | None = None  # T21 P1 (REQ-193): only for restrict_account; additive


class Notices(BaseModel):
    notices: list[Notice]
    next_cursor: str | None


def _problem(status: int, code: str) -> JSONResponse:
    return JSONResponse({"type": "about:blank", "title": code, "status": status, "code": code}, status_code=status,
                        headers=NO_STORE, media_type="application/problem+json")


@router.get("/notices/mine", response_model=Notices)
async def notices_mine(actor: Annotated[Actor, Depends(require_actor)], cursor: str | None = None,
                       limit: Annotated[int, Query(ge=1, le=PAGE_MAX)] = 20):
    try:
        after = codec.open_cursor(cursor, ROUTE, actor.account_id, {}) if cursor else None
    except codec.InvalidCursor:
        return codec.invalid_cursor()
    rows = await appeals.notices(db(), actor.account_id, after, limit + 1)
    more = len(rows) > limit
    rows = rows[:limit]
    nxt = codec.seal(ROUTE, actor.account_id, {}, [rows[-1]["decided_at"].isoformat(), rows[-1]["decision_id"]]) \
        if more else None
    return JSONResponse(jsonable_encoder({"notices": rows, "next_cursor": nxt}), headers=NO_STORE)


@router.post("/appeals", status_code=201, response_model=AppealStatus)
async def appeal(body: AppealIn, request: Request, actor: Annotated[Actor, Depends(require_actor)]):
    if (_r := await trust.check(actor.account_id, "safety.appeal")) is not None and \
            not await appeals.is_restriction(db(), body.decision_id):  # a restriction itself stays appealable
        return trust.refusal(_r)  # T21 P1 (REQ-191)
    received_at = appeals.clock()  # the server's receipt time decides the window (REQ-168)
    key = request.headers.get("Idempotency-Key")
    if not key:
        return _problem(428, "idempotency_key_required")
    try:
        code, out = await appeals.submit(db(), actor.account_id, body.decision_id, body.statement, key, received_at)
    except appeals.Refused as e:
        return problem_404(request.url.path) if e.status == 404 else _problem(e.status, e.code)
    return JSONResponse(jsonable_encoder(out), status_code=code, headers=NO_STORE)


idempotency.register("safety.appeal", "POST", f"{router.prefix}/appeals", _actor_scope, db)
