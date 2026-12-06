"""Profile routes (Tribe 17 P1, CS-019): `/api/v1/profile/*`, in the OpenAPI schema, behind `profile.cards` (on in
preview, off in production), signed-in only, Tribe 11 idempotency and Tribe 12 problems.

- `GET /api/v1/profile/me`: the owner's own profile, every field with its value and audience, plus `profile_rev`.
- `PATCH /api/v1/profile/me`: `{expected_rev, fields: {name: {value?, audience?, public_assent?}}}`. A stale
  `expected_rev` is 409 `profile_conflict` (REQ-87).
"""
from __future__ import annotations

from typing import Literal

from datetime import datetime

from fastapi import APIRouter, Depends, Header, Query, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

from modules import trust  # T21 P1 (CS-139): the one capability check
from modules.identity.actor import Actor, IdentityRoute, require_actor
from modules.platform_api import budgets, idempotency
from modules.platform_api.problems import problem
from modules.platform_flags.guard import problem_404, require_flag

from . import avatar, store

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
    value: str | dict[str, str] | None  # P3: the avatar is {asset_id}
    audience: str


class ProfileOut(BaseModel):
    handle: str | None
    public_eligible: bool = False  # P2: the app shows Public as unavailable, with a reason, while this is false
    profile_rev: int
    policy_epoch: int
    fields: dict[str, FieldOut]


def _problem(e: store.Problem):
    return problem(e.status, e.code, e.title, **e.extra)


@router.get("/me", response_model=ProfileOut, dependencies=[Depends(_on)])
async def me(actor: Actor = Depends(require_actor)):
    await store.ensure_handle(store.db(), actor.account_id)
    return await _out(actor.account_id, store.view(await store.get(store.db(), actor.account_id)))


async def _out(account_id: str, view: dict) -> ProfileOut:
    from modules.policy import providers  # noqa: PLC0415
    return ProfileOut(**view, public_eligible=(await providers.owner_facts(account_id)).public_eligible)


class MutedMark(BaseModel):
    until: datetime | None  # null: until removed


class CardOut(BaseModel):
    handle: str
    fields: dict[str, str | dict[str, str] | None]
    muted: MutedMark | None = None  # T18 P2 (REQ-109): only on the muting viewer's own card answer


class PreviewOut(BaseModel):
    model_config = {"populate_by_name": True}
    as_: str = Field(alias="as")
    fields: dict[str, str | dict[str, str] | None]


@router.get("/me/preview", response_model=PreviewOut, response_model_by_alias=True, dependencies=[Depends(_on)])
async def my_preview(as_: Literal["guest", "campus"] = Query(alias="as"), actor: Actor = Depends(require_actor)):
    """REQ-94: your own card as a synthetic guest or same-campus member sees it (decided here, never in the app)."""
    return JSONResponse(await store.preview(store.db(), actor.account_id, as_), headers={"Cache-Control": "no-store"})


class AvatarIn(BaseModel):
    upload_id: str = Field(min_length=1, max_length=40)
    profile_rev: int = Field(ge=0, le=2**53)


@router.post("/me/avatar", response_model=ProfileOut, dependencies=[Depends(_on)])
async def set_avatar(body: AvatarIn, actor: Actor = Depends(require_actor)):
    """P3 (REQ-96): sanitise an uploaded original (T16 purpose `avatar`) into the served variant and swap it in."""
    e = await trust.entitlement(actor.account_id, "profile.avatar.publish", None, body.profile_rev)  # T21 P2
    if not e["allow"]:
        return trust.publication_refusal(e)
    try:
        return await _out(actor.account_id, await avatar.set_avatar(actor.account_id, body.upload_id, body.profile_rev))
    except store.Problem as e:
        return _problem(e)


@router.delete("/me/avatar", response_model=ProfileOut, dependencies=[Depends(_on)])
async def remove_avatar(profile_rev: int = Query(ge=0, le=2**53), actor: Actor = Depends(require_actor)):
    """P3 (REQ-97): remove the avatar (compare-and-set on `profile_rev`) and revoke its asset."""
    if (_r := await trust.refuse_if_restricted(actor.account_id, "profile.avatar")) is not None:  # T21 P1 (REQ-191)
        return _r
    try:
        return await _out(actor.account_id, await avatar.remove_avatar(actor.account_id, profile_rev))
    except store.Problem as e:
        return _problem(e)


cards = APIRouter(prefix="/api/v1/profiles", route_class=IdentityRoute, tags=["profile"])


@cards.get("/{handle}/card", response_model=CardOut, dependencies=[Depends(_on)],
           responses={304: {"description": "Not modified: the If-None-Match is the current ETag"}})
async def card(handle: str, request: Request, actor: Actor = Depends(require_actor),
               if_none_match: str | None = Header(default=None, max_length=100)):
    """REQ-90/91: only the fields the policy allows now. Every unavailable reason is the one canonical 404.
    Signed-in viewers only: Public is never eligible before Tribe 23, so a guest could see nothing anyway."""
    got = await store.card(store.db(), actor.account_id, handle) if len(handle) <= 40 else None
    if got is None:
        return problem_404(request.url.path)
    body, tag = got
    headers = {"ETag": tag, "Cache-Control": "private, no-cache", "Vary": "Authorization, Cookie"}
    if if_none_match == tag:  # only the current tag; a stale one always gets the fresh card (REQ-88, Q-2)
        return Response(status_code=304, headers=headers)
    return JSONResponse(body, headers=headers)


@router.patch("/me", response_model=ProfileOut, dependencies=[Depends(_on)])
async def edit(body: PatchIn, actor: Actor = Depends(require_actor)):
    asked = {n: ch for n, ch in body.fields.items() if "audience" in ch.model_fields_set and ch.audience}
    if asked:  # T21 P2 (REQ-194): an audience change is a publication: the one entitlement gate decides
        scopes = [(store.OFFERED.get(ch.audience), bool(ch.public_assent)) for ch in asked.values()]
        e = await trust.entitlement(actor.account_id, "profile.audience", [  # an unoffered kind: the store's 422
            trust.Audience(s, assent, store.SELECTABLE) for s, assent in scopes if s is not None], body.expected_rev)
        if not e["allow"] and e["reason"] not in trust.SCOPE_REASONS:  # scope answers stay the store's (unchanged)
            return trust.publication_refusal(e)
    elif (_r := await trust.refuse_if_restricted(actor.account_id, "profile.edit")) is not None:  # T21 P1 (REQ-191)
        return _r  # REQ-195: no audience fields (an old client): each field keeps its own audience, never wider
    changes = {name: ch.model_dump(include=ch.model_fields_set | {"public_assent"}) for name, ch in body.fields.items()}
    try:
        return await _out(actor.account_id, await store.patch(store.db(), actor.account_id, body.expected_rev, changes))
    except store.Problem as e:
        return _problem(e)


async def _actor_scope(request: Request, _body) -> str | None:
    from modules.identity.actor import actor_context  # noqa: PLC0415
    a = await actor_context(request)
    return f"acct:{a.account_id}" if a.authenticated else None


idempotency.register("profile.me.patch", "PATCH", router.prefix + "/me", _actor_scope, store.db)
idempotency.register("profile.me.avatar.set", "POST", router.prefix + "/me/avatar", _actor_scope, store.db)
idempotency.register("profile.me.avatar.remove", "DELETE", router.prefix + "/me/avatar", _actor_scope, store.db)
# P3: the sanitise step decodes and re-encodes up to 5 MB: the T16 upload pool, never the protected one (first match
# wins, so this is registered before the profile prefix); the storage breaker fails it fast while open
from modules.platform_storage import breaker as _breaker  # noqa: E402
budgets.register(router.prefix + "/me/avatar", "upload", exact=True)
budgets.register_gate(router.prefix + "/me/avatar", _breaker.gate)
budgets.register(router.prefix, "protected")
budgets.register(cards.prefix, "protected")  # P2
