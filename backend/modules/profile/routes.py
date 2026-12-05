"""Profile routes (Tribe 17 P1, CS-019): `/api/v1/profile/*`, in the OpenAPI schema, behind `profile.cards` (on in
preview, off in production), signed-in only, Tribe 11 idempotency and Tribe 12 problems.

- `GET /api/v1/profile/me`: the owner's own profile, every field with its value and audience, plus `profile_rev`.
- `PATCH /api/v1/profile/me`: `{expected_rev, fields: {name: {value?, audience?, public_assent?}}}`. A stale
  `expected_rev` is 409 `profile_conflict` (REQ-87).
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field

from modules.identity.actor import Actor, IdentityRoute, require_actor
from modules.platform_api import budgets, idempotency
from modules.platform_api.problems import problem
from modules.platform_flags.guard import require_flag

from . import store

router = APIRouter(prefix="/api/v1/profile", route_class=IdentityRoute, tags=["profile"])
_on = require_flag("profile.cards")


class FieldChange(BaseModel):
    value: str | None = Field(default=None, max_length=400)
    audience: str | None = Field(default=None, min_length=1, max_length=32)
    public_assent: bool = False


class PatchIn(BaseModel):
    expected_rev: int = Field(ge=0, le=2**53)
    fields: dict[str, FieldChange] = Field(min_length=1, max_length=8)


class FieldOut(BaseModel):
    value: str | None
    audience: str


class ProfileOut(BaseModel):
    profile_rev: int
    policy_epoch: int
    fields: dict[str, FieldOut]


def _problem(e: store.Problem):
    return problem(e.status, e.code, e.title, **e.extra)


@router.get("/me", response_model=ProfileOut, dependencies=[Depends(_on)])
async def me(actor: Actor = Depends(require_actor)):
    return ProfileOut(**store.view(await store.get(store.db(), actor.account_id)))


@router.patch("/me", response_model=ProfileOut, dependencies=[Depends(_on)])
async def edit(body: PatchIn, actor: Actor = Depends(require_actor)):
    changes = {name: ch.model_dump(include=ch.model_fields_set | {"public_assent"}) for name, ch in body.fields.items()}
    try:
        return ProfileOut(**await store.patch(store.db(), actor.account_id, body.expected_rev, changes))
    except store.Problem as e:
        return _problem(e)


async def _actor_scope(request: Request, _body) -> str | None:
    from modules.identity.actor import actor_context  # noqa: PLC0415
    a = await actor_context(request)
    return f"acct:{a.account_id}" if a.authenticated else None


idempotency.register("profile.me.patch", "PATCH", router.prefix + "/me", _actor_scope, store.db)
budgets.register(router.prefix, "protected")
