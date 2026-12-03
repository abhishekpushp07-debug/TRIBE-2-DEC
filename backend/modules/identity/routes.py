"""Identity routes: product API, in the OpenAPI schema, measured (CanaryRoute) and guarded by `identity.*` flags."""
from __future__ import annotations

import os

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field

from modules.platform_flags.guard import PROBLEM, require_flag
from modules.platform_release.observe import CanaryRoute

from . import email_otp, google
from .accounts import InvalidEmail, db_name, ensure_indexes

_client: AsyncIOMotorClient | None = None


def db():
    global _client
    if _client is None:
        _client = AsyncIOMotorClient(os.environ["MONGO_URL"], serverSelectionTimeoutMS=2000, tz_aware=True)
    return _client[db_name()]


async def _startup() -> None:
    try:
        await ensure_indexes(db())
    except Exception:  # noqa: BLE001 - never crash startup; routes fail closed instead
        pass


router = APIRouter(prefix="/api/v1/auth", route_class=CanaryRoute, on_startup=[_startup], tags=["auth"])


class EmailIn(BaseModel):
    email: str = Field(max_length=254)


class VerifyIn(EmailIn):
    code: str = Field(min_length=6, max_length=6)


class Sent(BaseModel):
    status: str
    expires_in: int


class Verified(BaseModel):
    status: str
    ticket: str
    needs_age_confirmation: bool


def refused(e: email_otp.Refused) -> JSONResponse:
    h = {"Cache-Control": "no-store"} | ({"Retry-After": str(e.retry_after)} if e.retry_after else {})
    return JSONResponse({"type": "about:blank", "title": e.message, "status": e.status, "retry_after": e.retry_after},
                        status_code=e.status, media_type=PROBLEM, headers=h)


def client_ip(request: Request) -> str:
    return (request.headers.get("x-forwarded-for", "").split(",")[0].strip() or
            (request.client.host if request.client else "unknown"))


@router.post("/email/request", response_model=Sent, summary="Send a sign-in code",
             dependencies=[Depends(require_flag("identity.email_otp"))])
async def email_request(body: EmailIn, request: Request):
    try:
        return JSONResponse(await email_otp.request_code(db(), body.email, client_ip(request)),
                            headers={"Cache-Control": "no-store"})
    except InvalidEmail:
        return refused(email_otp.Refused(400, "Enter a valid email address."))
    except email_otp.Refused as e:
        return refused(e)


@router.post("/email/verify", response_model=Verified, summary="Check a sign-in code",
             dependencies=[Depends(require_flag("identity.email_otp"))])
async def email_verify(body: VerifyIn):
    try:
        return JSONResponse(await email_otp.verify_code(db(), body.email, body.code), headers={"Cache-Control": "no-store"})
    except InvalidEmail:
        return refused(email_otp.Refused(400, "Enter a valid email address."))
    except email_otp.Refused as e:
        return refused(e)


class GoogleIn(BaseModel):
    session_id: str = Field(min_length=1, max_length=512)


@router.post("/google/exchange", response_model=Verified, summary="Finish Google sign-in (server-side exchange)",
             dependencies=[Depends(require_flag("identity.google"))])
async def google_exchange(body: GoogleIn):
    try:
        return JSONResponse(await google.exchange(db(), body.session_id), headers={"Cache-Control": "no-store"})
    except google.NotFinished:
        return refused(email_otp.Refused(400, google.NOT_FINISHED))
