"""Mute routes (Tribe 18 P2, CS-023; REQ-107..109): `/api/v1/mutes`, behind `relationships.mutes` (on in preview, off
in production), signed-in only, Tribe 11 idempotency and signed cursors, Tribe 12 problems, the protected budget.

- Viewer-only: the target is never notified, its policy epoch is not bumped, and no event is emitted (no event
  type is registered with a viewer-only scope, so per D-64's brief none is emitted at all). Nothing changes for the
  target; only the viewer's own card answer carries `muted: {until}`.
- `POST /api/v1/mutes {handle, duration, scope}`: duration 8h, 7d, 30d or until_removed (stored as an absolute
  `until`, or null). Re-muting replaces the old mute. Scope `topic` is representable and refused with 422.
- `DELETE /api/v1/mutes/{handle}`: unmute; no active mute (or unknown handle) is the canonical 404.
- `GET /api/v1/mutes`: my active mutes, with the time left; expiry is evaluated at read time.
"""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field

from modules import trust  # T21 P1 (CS-139): the one capability check
from modules.identity.actor import Actor, IdentityRoute, require_actor
from modules.platform_api import budgets, idempotency
from modules.platform_api import cursor as codec
from modules.platform_api.problems import problem
from modules.platform_flags.guard import problem_404, require_flag
from modules.policy import providers
from modules.profile import store as profiles

from . import store
from .routes import _actor_scope

router = APIRouter(prefix="/api/v1/mutes", route_class=IdentityRoute, tags=["relationships"])
_on = require_flag("relationships.mutes")
ROUTE, PAGE_MAX = "relationships.mutes.list", 50


class MuteIn(BaseModel):
    handle: str = Field(min_length=1, max_length=40)
    duration: Literal["8h", "7d", "30d", "until_removed"]
    scope: Literal["person", "topic"] = "person"


class MuteOut(BaseModel):
    handle: str
    muted: bool
    until: datetime | None = None


class MutedItem(BaseModel):
    handle: str
    until: datetime | None
    seconds_left: int | None  # null: until I unmute


class MutedList(BaseModel):
    mutes: list[MutedItem]
    next_cursor: str | None


@router.post("", response_model=MuteOut, dependencies=[Depends(_on)])
async def mute(body: MuteIn, request: Request, actor: Actor = Depends(require_actor)):
    if (_r := await trust.refuse_if_restricted(actor.account_id, "relationships.block_mute")) is not None:  # T21 P1 (REQ-191)
        return _r
    if body.scope != "person":
        return problem(422, "mute_scope_unavailable", "Muting a topic isn't available yet.")
    target = await profiles.account_for_handle(profiles.db(), body.handle)
    if target is None or await providers.closing(target):  # T18 P3a: a closing account is unavailable
        return problem_404(request.url.path)
    if target == actor.account_id:
        return problem(422, "mute_self", "You can't mute yourself.")
    until = await store.mute(store.db(), actor.account_id, target, body.duration)
    return MuteOut(handle=body.handle, muted=True, until=until)


@router.delete("/{handle}", response_model=MuteOut, dependencies=[Depends(_on)])
async def unmute(handle: str, request: Request, actor: Actor = Depends(require_actor)):
    if (_r := await trust.refuse_if_restricted(actor.account_id, "relationships.block_mute")) is not None:  # T21 P1 (REQ-191)
        return _r
    target = await profiles.account_for_handle(profiles.db(), handle)
    if target is None or not await store.unmute(store.db(), actor.account_id, target):
        return problem_404(request.url.path)
    return MuteOut(handle=handle, muted=False)


@router.get("", response_model=MutedList, dependencies=[Depends(_on)])
async def muted_list(cursor: str | None = Query(default=None, max_length=codec.MAX_LEN),
                     limit: int = Query(default=20, ge=1, le=PAGE_MAX), actor: Actor = Depends(require_actor)):
    try:
        after = codec.open_cursor(cursor, ROUTE, actor.account_id, {})[0] if cursor else None
    except codec.InvalidCursor:
        return codec.invalid_cursor()
    rows = await store.my_mutes(store.db(), actor.account_id, after, limit + 1)
    page, now = rows[:limit], store.clock()
    names = await profiles.handles_for(profiles.db(), [r["target"] for r in page])
    nxt = codec.seal(ROUTE, actor.account_id, {}, [page[-1]["_id"]]) if len(rows) > limit else None
    items = []
    for r in page:
        if r["target"] in names:
            until = store._aware(r.get("until"))
            items.append(MutedItem(handle=names[r["target"]], until=until,
                                   seconds_left=None if until is None else max(0, int((until - now).total_seconds()))))
    return MutedList(mutes=items, next_cursor=nxt)


idempotency.register("relationships.mute", "POST", router.prefix, _actor_scope, store.db)
idempotency.register("relationships.unmute", "DELETE", router.prefix + "/{handle}", _actor_scope, store.db)
budgets.register(router.prefix, "protected")
