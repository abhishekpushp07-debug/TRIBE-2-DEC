"""Block routes (Tribe 18 P1, CS-022; REQ-101..105): `/api/v1/blocks`, behind `relationships.blocks` (on in preview,
off in production), signed-in only, Tribe 11 idempotency and signed cursors, Tribe 12 problems, the protected budget.

- `POST /api/v1/blocks {handle}`: block a member by card handle. Idempotent: blocking again changes nothing.
- `DELETE /api/v1/blocks/{handle}`: unblock. Only the member who blocked can; for anyone else (and for an unknown
  handle, or no block) it is the canonical 404, so the other side can't learn that a block exists.
- `GET /api/v1/blocks`: the handles I blocked, never who blocked me.
"""
from __future__ import annotations

from datetime import datetime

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

router = APIRouter(prefix="/api/v1/blocks", route_class=IdentityRoute, tags=["relationships"])
_on = require_flag("relationships.blocks")
ROUTE, PAGE_MAX = "relationships.blocks.list", 50


class BlockIn(BaseModel):
    handle: str = Field(min_length=1, max_length=40)


class BlockOut(BaseModel):
    handle: str
    blocked: bool


class BlockedItem(BaseModel):
    handle: str
    blocked_at: datetime


class BlockedList(BaseModel):
    blocks: list[BlockedItem]
    next_cursor: str | None


async def _changed(a: str, b: str) -> None:
    pd = profiles.db()
    for acc in (a, b):
        await profiles.bump_policy_epoch(pd, acc)


@router.post("", response_model=BlockOut, dependencies=[Depends(_on)])
async def block(body: BlockIn, request: Request, actor: Actor = Depends(require_actor)):
    if (_r := await trust.refuse_if_restricted(actor.account_id, "relationships.block_mute")) is not None:  # T21 P1 (REQ-191)
        return _r
    other = await profiles.account_for_handle(profiles.db(), body.handle)
    if other is None or await providers.closing(other):  # T18 P3a: a closing account is unavailable
        return problem_404(request.url.path)
    if other == actor.account_id:
        return problem(422, "block_self", "You can't block yourself.")
    if await store.block(store.db(), actor.account_id, other):
        await _changed(actor.account_id, other)
        await trust.signal("blocks_received", other)  # T21 P1 (REQ-192): many blocks received in a day
    return BlockOut(handle=body.handle, blocked=True)


@router.delete("/{handle}", response_model=BlockOut, dependencies=[Depends(_on)])
async def unblock(handle: str, request: Request, actor: Actor = Depends(require_actor)):
    if (_r := await trust.refuse_if_restricted(actor.account_id, "relationships.block_mute")) is not None:  # T21 P1 (REQ-191)
        return _r
    other = await profiles.account_for_handle(profiles.db(), handle)
    if other is None or not await store.unblock(store.db(), actor.account_id, other):
        return problem_404(request.url.path)
    await _changed(actor.account_id, other)
    return BlockOut(handle=handle, blocked=False)


@router.get("", response_model=BlockedList, dependencies=[Depends(_on)])
async def blocked_list(cursor: str | None = Query(default=None, max_length=codec.MAX_LEN),
                       limit: int = Query(default=20, ge=1, le=PAGE_MAX), actor: Actor = Depends(require_actor)):
    try:
        after = codec.open_cursor(cursor, ROUTE, actor.account_id, {})[0] if cursor else None
    except codec.InvalidCursor:
        return codec.invalid_cursor()
    rows = await store.mine(store.db(), actor.account_id, after, limit + 1)
    page = rows[:limit]
    names = await profiles.handles_for(profiles.db(), [r["other"] for r in page])
    nxt = codec.seal(ROUTE, actor.account_id, {}, [page[-1]["id"]]) if len(rows) > limit else None
    return BlockedList(blocks=[BlockedItem(handle=names[r["other"]], blocked_at=r["at"]) for r in page
                               if r["other"] in names], next_cursor=nxt)


async def _actor_scope(request: Request, _body) -> str | None:
    from modules.identity.actor import actor_context  # noqa: PLC0415
    a = await actor_context(request)
    return f"acct:{a.account_id}" if a.authenticated else None


idempotency.register("relationships.block", "POST", router.prefix, _actor_scope, store.db)
idempotency.register("relationships.unblock", "DELETE", router.prefix + "/{handle}", _actor_scope, store.db)
budgets.register(router.prefix, "protected")
