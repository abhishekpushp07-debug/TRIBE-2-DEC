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
from pydantic import BaseModel, Field

from modules.identity.actor import Actor, IdentityRoute, require_actor
from modules.platform_api import budgets, idempotency
from modules.platform_api.problems import problem
from modules.platform_flags.guard import require_flag

from . import uploads
from .purposes import MAX_BYTES

assert MAX_BYTES <= budgets.CLASSES["upload"].body, "a purpose cap must fit the upload body budget"

router = APIRouter(prefix="/api/v1/storage", route_class=IdentityRoute, tags=["storage"])
_on = require_flag("platform.storage_uploads")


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


def _problem(e: uploads.Problem):
    r = problem(e.status, e.code, e.title)
    if e.retry_after:
        r.headers["Retry-After"] = str(e.retry_after)
    return r


@router.post("/uploads", status_code=201, response_model=Reserved, dependencies=[Depends(_on)])
async def reserve(body: ReserveIn, actor: Actor = Depends(require_actor)):
    try:
        out = await uploads.reserve(uploads.db(), actor.account_id, body.purpose, body.content_type, body.size)
    except uploads.Problem as e:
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


async def _actor_scope(request: Request, _body) -> str | None:
    from modules.identity.actor import actor_context  # noqa: PLC0415
    a = await actor_context(request)
    return f"acct:{a.account_id}" if a.authenticated else None


# Tribe 11: idempotent by actor; Tribe 11 CS-159 + T16 REQ-68: reserve is `protected`, the body route is `upload`
idempotency.register("storage.uploads.reserve", "POST", router.prefix + "/uploads", _actor_scope, uploads.db)
idempotency.register("storage.uploads.send", "PUT", router.prefix + "/uploads/{upload_id}", _actor_scope, uploads.db)
budgets.register(router.prefix + "/uploads", "protected", exact=True)
budgets.register(router.prefix + "/uploads", "upload")
