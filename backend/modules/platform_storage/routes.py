"""Storage routes (Tribe 16 P1, CS-175): `/api/v1/storage/*`, in the OpenAPI schema, behind `platform.storage_uploads`
(on in preview, off in production), signed-in only, Tribe 11 idempotency and Tribe 12 problems.

- `POST /api/v1/storage/uploads` reserves an upload: `{purpose, content_type, size}` -> 201 with the upload id and
  its single-use grant (REQ-65). A `protected` route.
- `PUT /api/v1/storage/uploads/{upload_id}` sends the bytes with `X-Upload-Grant` (REQ-66/67). The `upload`
  budget class (REQ-68): its own body budget and its own small pool (`platform_api.budgets`).
"""
from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, Header, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field

from modules import trust  # T21 P1 (CS-139): the one capability check
from modules.identity.actor import Actor, IdentityRoute, require_actor
from modules.platform_api import budgets, idempotency
from modules.platform_api.problems import problem
from modules.platform_flags.guard import problem_404, require_flag

from . import breaker, reads, uploads
from .purposes import EXTENSIONS, MAX_BYTES

assert MAX_BYTES <= budgets.CLASSES["upload"].body, "a purpose cap must fit the upload body budget"

router = APIRouter(prefix="/api/v1/storage", route_class=IdentityRoute, tags=["storage"])
_on = require_flag("platform.storage_uploads")
_reads_on = require_flag("platform.storage_reads")  # T16 P2


class ReserveIn(BaseModel):
    purpose: str = Field(min_length=1, max_length=32)
    content_type: str = Field(min_length=1, max_length=100)
    size: int = Field(gt=0, le=2**31)


class Reserved(BaseModel):
    upload_id: str
    upload_grant: str
    expires_at: datetime
    size: int
    content_type: str


class Uploaded(BaseModel):
    upload_id: str
    status: str
    rev: int
    size: int
    sha256: str


def _problem(e: uploads.Problem, request: Request | None = None):
    if e.status == 404 and request is not None:  # P2: the canonical 404, the same as an unknown route
        return problem_404(request.url.path)
    r = problem(e.status, e.code, e.title)
    if e.retry_after:
        r.headers["Retry-After"] = str(e.retry_after)
    return r


@router.post("/uploads", status_code=201, response_model=Reserved, dependencies=[Depends(_on)])
async def reserve(body: ReserveIn, actor: Actor = Depends(require_actor)):
    if body.purpose == "avatar" and (_r := await trust.refuse_if_restricted(actor.account_id, "profile.avatar")):
        return _r  # T21 P1 (REQ-191): a photo upload is the avatar write path
    try:
        out = await uploads.reserve(uploads.db(), actor.account_id, body.purpose, body.content_type, body.size)
    except uploads.Problem as e:
        if e.code in ("purpose_unknown", "type_not_allowed", "too_large"):
            await trust.signal("upload_rejected", actor.account_id)  # T21 P1 (REQ-192): IDs only
        return _problem(e)
    return Reserved(**out)


_BODY = {"required": True, "content": {t: {"schema": {"type": "string", "format": "binary"}}
                                       for t in ("image/jpeg", "image/png", "image/webp")}}


@router.put("/uploads/{upload_id}", response_model=Uploaded, dependencies=[Depends(_on)],
            openapi_extra={"requestBody": _BODY})
async def send(upload_id: str, request: Request, actor: Actor = Depends(require_actor),
               x_upload_grant: str = Header(min_length=1, max_length=128)):
    try:
        out = await uploads.upload(uploads.db(), actor.account_id, upload_id, x_upload_grant,
                                   request.headers.get("content-type"), request.stream())
    except uploads.Problem as e:
        return _problem(e)
    return Uploaded(**out)


class ReadGrant(BaseModel):
    read_grant: str
    expires_at: datetime
    max_uses: int
    content_type: str
    size: int


class Revoked(BaseModel):
    asset_id: str
    status: str


@router.post("/assets/{asset_id}/read-grant", status_code=201, response_model=ReadGrant,
             dependencies=[Depends(_reads_on)])
async def read_grant(asset_id: str, request: Request, actor: Actor = Depends(require_actor)):
    """REQ-70: a 60 s read grant for a ready asset the caller may see; anything else is the canonical 404."""
    try:
        return ReadGrant(**await reads.issue(uploads.db(), actor.account_id, asset_id))
    except uploads.Problem as e:
        return _problem(e, request)


@router.post("/assets/{asset_id}/revoke", response_model=Revoked, dependencies=[Depends(_reads_on)])
async def revoke(asset_id: str, request: Request, actor: Actor = Depends(require_actor)):
    """REQ-72: the owner revokes the asset: new grants are denied, outstanding ones refused at their next use."""
    if not await reads.revoke(uploads.db(), asset_id, "owner", actor.account_id):
        return problem_404(request.url.path)
    return Revoked(asset_id=asset_id, status="revoked")


@router.get("/media/{asset_id}", response_class=Response, dependencies=[Depends(_reads_on)],
            responses={200: {"description": "The decrypted bytes (private, no-store, nosniff)",
                             "content": {t: {"schema": {"type": "string", "format": "binary"}} for t in EXTENSIONS}}})
async def media(asset_id: str, request: Request, actor: Actor = Depends(require_actor),
                x_read_grant: str | None = Header(default=None, max_length=128)):
    """REQ-71: the grant goes in `X-Read-Grant`, never in the path (access logs record paths). A wrong, missing,
    expired, used-up or revoked grant is the canonical 404."""
    try:
        body, headers = await reads.read(uploads.db(), actor.account_id, asset_id, x_read_grant or "")
    except uploads.Problem as e:
        return _problem(e, request)
    return Response(body, headers=headers, media_type=headers["Content-Type"])


async def _actor_scope(request: Request, _body) -> str | None:
    from modules.identity.actor import actor_context  # noqa: PLC0415
    a = await actor_context(request)
    return f"acct:{a.account_id}" if a.authenticated else None


# Tribe 11: idempotent by actor; Tribe 11 CS-159 + T16 REQ-68: reserve is `protected`, the body route is `upload`
idempotency.register("storage.uploads.reserve", "POST", router.prefix + "/uploads", _actor_scope, uploads.db)
idempotency.register("storage.uploads.send", "PUT", router.prefix + "/uploads/{upload_id}", _actor_scope, uploads.db)
budgets.register(router.prefix + "/uploads", "protected", exact=True)
budgets.register(router.prefix + "/uploads", "upload")
# T16 P2: grants and revoke are `protected`; media reads have their own `media` pool
idempotency.register("storage.assets.read_grant", "POST", router.prefix + "/assets/{asset_id}/read-grant", _actor_scope,
                     uploads.db)
idempotency.register("storage.assets.revoke", "POST", router.prefix + "/assets/{asset_id}/revoke", _actor_scope,
                     uploads.db)
budgets.register(router.prefix + "/assets", "protected")
budgets.register(router.prefix + "/media", "media")
budgets.register_gate(router.prefix + "/", breaker.gate)  # T16 P5: fail fast while the breaker is open
