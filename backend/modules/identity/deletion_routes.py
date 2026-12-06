"""Account deletion routes (Tribe 18 P3a, CS-024; REQ-111/112): `/api/v1/account/deletion`, behind
`identity.erasure` (on in preview, off in production), signed-in only, Tribe 11 idempotency, Tribe 12 problems.

- `POST /api/v1/account/deletion/code`: sends a purpose-bound code to the main email. Scope `erasure:<account>`: it
  lives apart from the sign-in code (and can never be spent by sign-in), with the same caps (5 per email, per IP).
- `POST /api/v1/account/deletion {code?}`: the proof is that code, or a sign-in less than 10 minutes old on this
  session. It starts the 14-day grace period, ends every other session and keeps this one.
- `GET /api/v1/account/deletion`: status (`none`, `pending` with `effective_at`, or `cancelled`). A sign-in during
  grace shows it and never cancels it.
- `DELETE /api/v1/account/deletion?rev=`: cancel during grace (compare-and-set). It restores visibility.
"""
from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from modules.platform_api import budgets, idempotency
from modules.platform_flags.guard import require_flag

from . import deletion, email_otp
from modules.platform_api.problems import problem

from .actor import Actor, IdentityRoute, require_actor
from .routes import NO_STORE, _actor_scope, client_ip, db, refused

router = APIRouter(prefix="/api/v1/account/deletion", route_class=IdentityRoute, tags=["identity"])
_on = require_flag("identity.erasure")
deletion.install(db)


class DeletionIn(BaseModel):
    code: str | None = Field(default=None, min_length=6, max_length=6)


class DeletionOut(BaseModel):
    state: str  # none | pending | cancelled
    effective_at: datetime | None = None
    requested_at: datetime | None = None
    rev: int


class CodeSent(BaseModel):
    status: str
    expires_in: int


def _out(s: dict, status: int = 200) -> JSONResponse:
    return JSONResponse(DeletionOut(**s).model_dump(mode="json"), status_code=status, headers=NO_STORE)


async def _main_email(account_id: str) -> str | None:
    acc = await db().identity_accounts.find_one({"_id": account_id}, {"email": 1, "primary_identity": 1})
    if not acc:
        return None
    if acc.get("email"):
        return acc["email"]
    ident = await db().identity_identities.find_one({"_id": acc.get("primary_identity")}, {"email": 1})
    return (ident or {}).get("email")


@router.post("/code", response_model=CodeSent, dependencies=[Depends(_on)])
async def send_code(request: Request, actor: Actor = Depends(require_actor)):
    email = await _main_email(actor.account_id)
    if email is None:
        return problem(422, "erasure_no_email", "This account has no email to send a code to.")
    try:
        return JSONResponse(await email_otp.request_code(db(), email, client_ip(request), "erasure:" + actor.account_id),
                            headers=NO_STORE)
    except email_otp.Refused as e:
        return refused(e)


@router.post("", response_model=DeletionOut, dependencies=[Depends(_on)])
async def request_deletion(body: DeletionIn, actor: Actor = Depends(require_actor)):
    if body.code is not None:
        email = await _main_email(actor.account_id)
        try:
            await email_otp.spend_code(db(), email or "", body.code, "erasure:" + actor.account_id)
        except email_otp.Refused as e:
            return refused(e)
    elif not await deletion.fresh_session(db(), actor.session_id):
        return problem(403, "erasure_proof_required",
                       "Confirm with the code we email you, or sign in again, to delete your account.")
    s, _started = await deletion.request(db(), actor.account_id, actor.session_id)
    return _out(s)


@router.get("", response_model=DeletionOut, dependencies=[Depends(_on)])
async def deletion_status(actor: Actor = Depends(require_actor)):
    return _out(await deletion.status(db(), actor.account_id))


@router.delete("", response_model=DeletionOut, dependencies=[Depends(_on)])
async def cancel_deletion(rev: int = Query(ge=1), actor: Actor = Depends(require_actor)):
    s = await deletion.cancel(db(), actor.account_id, rev)
    if s is None:
        cur = await deletion.status(db(), actor.account_id)
        r = problem(409, "deletion_conflict", "This deletion changed or isn't pending. Reload and try again.")
        import json  # noqa: PLC0415
        body = json.loads(r.body) | {"state": cur["state"], "rev": cur["rev"]}
        return JSONResponse(body, status_code=409, media_type=r.media_type, headers=NO_STORE)
    return _out(s)


for _rid, _m, _p in (("identity.deletion_code", "POST", "/code"), ("identity.deletion_request", "POST", ""),
                     ("identity.deletion_cancel", "DELETE", "")):
    idempotency.register(_rid, _m, router.prefix + _p, _actor_scope, db)
budgets.register(router.prefix, "protected")
