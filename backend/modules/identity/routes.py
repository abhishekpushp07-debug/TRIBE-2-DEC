"""Identity routes: product API, in the OpenAPI schema, measured (CanaryRoute) and guarded by `identity.*` flags."""
from __future__ import annotations

import asyncio
import hmac
import os
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field

from modules.platform_api import budgets, builds, fence, idempotency
from modules.platform_api.client_ip import client_ip as shared_client_ip
from modules.platform_api.cursor import invalid_cursor as codec_invalid
from modules.platform_flags import store as flag_store
from modules.platform_flags.evaluate import evaluate
from modules.platform_flags.guard import PROBLEM, FlagOff, context, flag_gate, problem_404, require_flag

from . import accounts, devices, email_otp, google, sessions
from .accounts import InvalidEmail, db_name, ensure_indexes, mask_email
from .actor import ACCESS_COOKIE, REFRESH_COOKIE, Actor, IdentityRoute, origin_ok, problem, require_actor

_client: AsyncIOMotorClient | None = None


def db():
    global _client
    if _client is None:
        _client = AsyncIOMotorClient(os.environ["MONGO_URL"], serverSelectionTimeoutMS=2000, tz_aware=True)
    return _client[db_name()]


async def _startup() -> None:
    try:
        await ensure_indexes(db())
        await sessions.ensure_indexes(db())
        await idempotency.ensure_indexes(db())
    except Exception:  # noqa: BLE001 - never crash startup; routes fail closed instead
        pass


router = APIRouter(prefix="/api/v1/auth", route_class=IdentityRoute, on_startup=[_startup], tags=["auth"])
_email_on, _google_on = require_flag("identity.email_otp"), require_flag("identity.google")


@flag_gate  # checked before the body is read (T8-C3x)
async def any_sign_in_on(request: Request) -> None:
    """Session routes serve both sign-in methods: they are on while either method is on."""
    try:
        await _email_on(request)
    except FlagOff:
        await _google_on(request)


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
    return JSONResponse({"type": "about:blank", "title": e.message, "status": e.status, "retry_after": e.retry_after,
                         "reason": e.reason},
                        status_code=e.status, media_type=PROBLEM, headers=h)


def client_ip(request: Request) -> str:
    """Tribe 11 REQ-16: the right-most trusted hop, shared with platform_probe (was the first, spoofable entry)."""
    return shared_client_ip(request)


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


class SessionIn(BaseModel):
    ticket: str = Field(min_length=20, max_length=128)
    age_confirmed: bool | None = None
    device: str = Field(default="unknown", max_length=16)


class RefreshIn(BaseModel):
    refresh_token: str | None = Field(default=None, max_length=128)


class AccountOut(BaseModel):
    id: str
    email_masked: str
    age_state: str


class SessionOut(BaseModel):
    access_token: str | None = None
    refresh_token: str | None = None
    csrf_token: str | None = None
    expires_in: int
    session_id: str
    account: AccountOut
    created: bool = False


class MeOut(BaseModel):
    account: AccountOut
    session_id: str
    csrf_token: str | None = None


def web(request: Request) -> bool:
    return request.headers.get("x-tribe-transport", "").lower() == "cookie"


def account_out(acc) -> dict:
    return {"id": acc.id, "email_masked": mask_email(acc.email or ""), "age_state": acc.age_state}


def issued_response(request: Request, i: sessions.Issued) -> JSONResponse:
    """Native: tokens in the body for secure storage. Web: HTTP-only cookies, plus the session's CSRF token."""
    body = {"expires_in": int(sessions.ACCESS_TTL.total_seconds()), "session_id": i.session_id,
            "account": account_out(i.account), "created": i.created}
    if not web(request):
        r = JSONResponse({**body, "access_token": i.access_token, "refresh_token": i.refresh_token},
                         headers={"Cache-Control": "no-store"})
        return r
    r = JSONResponse({**body, "csrf_token": sessions.csrf_for(i.session_id)}, headers={"Cache-Control": "no-store"})
    r.set_cookie(ACCESS_COOKIE, i.access_token, max_age=int(sessions.ACCESS_TTL.total_seconds()), path="/api",
                 secure=True, httponly=True, samesite="lax")
    r.set_cookie(REFRESH_COOKIE, i.refresh_token, max_age=int(sessions.REFRESH_IDLE.total_seconds()),
                 path="/api/v1/auth", secure=True, httponly=True, samesite="lax")
    return r


def session_refused(e: sessions.Refused, request: Request) -> JSONResponse:
    r = problem(e.status, e.message, **e.extra)
    if e.status == 401 and web(request):
        clear_cookies(r)
    return r


def clear_cookies(r: JSONResponse) -> None:
    r.delete_cookie(ACCESS_COOKIE, path="/api", secure=True, httponly=True, samesite="lax")
    r.delete_cookie(REFRESH_COOKIE, path="/api/v1/auth", secure=True, httponly=True, samesite="lax")


@router.post("/session", response_model=SessionOut, summary="Exchange a sign-in ticket for a session",
             dependencies=[Depends(any_sign_in_on)])
async def start_session(body: SessionIn, request: Request):
    try:
        return issued_response(request, await sessions.start_session(db(), body.ticket, body.age_confirmed, body.device))
    except sessions.Refused as e:
        return session_refused(e, request)


@router.post("/refresh", response_model=SessionOut, summary="Rotate the refresh token",
             dependencies=[Depends(any_sign_in_on)])
async def refresh(request: Request, body: RefreshIn | None = None):
    token = body.refresh_token if body else None
    if web(request) and token is None:
        # T9-P0 (REQ-1/2): a reloaded page has lost its in-memory CSRF token, so the cookie refresh is guarded by a
        # required, allowlisted Origin plus the custom transport header (cross-origin => CORS preflight). A CSRF token
        # that is sent must still match. The response carries a fresh CSRF token.
        if not request.headers.get("origin") or not origin_ok(request):
            return problem(403, "This request couldn't be confirmed. Reload and try again.")
        token = request.cookies.get(REFRESH_COOKIE)
        sent = request.headers.get("x-csrf-token")
        sid = await sessions.session_of_refresh(db(), token or "") if sent is not None else None
        if sid and not hmac.compare_digest(sent, sessions.csrf_for(sid)):
            return problem(403, "This request couldn't be confirmed. Reload and try again.")
    try:
        return issued_response(request, await sessions.refresh(db(), token or ""))
    except sessions.Refused as e:
        return session_refused(e, request)


@router.get("/me", response_model=MeOut, summary="The signed-in account (masked)", dependencies=[Depends(any_sign_in_on)])
async def me(actor: Actor = Depends(require_actor)):
    acc = await db().identity_accounts.find_one({"_id": actor.account_id})
    from .accounts import Account
    out = {"account": account_out(Account.from_mongo(acc)), "session_id": actor.session_id}
    if actor.via == "cookie":
        out["csrf_token"] = sessions.csrf_for(actor.session_id)
    return JSONResponse(out, headers={"Cache-Control": "no-store"})


@router.post("/signout", summary="Sign out this device", dependencies=[Depends(any_sign_in_on)])
async def signout(request: Request, actor: Actor = Depends(require_actor)):
    """REQ-19: revoke this session and bump the policy epoch; its requests fail at once, its sockets close <= 1 s."""
    await sessions.revoke_family(db(), actor.session_id, "sign_out")
    r = JSONResponse({"status": "signed_out"}, headers={"Cache-Control": "no-store"})
    if actor.via == "cookie":
        clear_cookies(r)
    return r


# ---------------------------------------------------------------- Devices (Tribe 9 P1, CS-004, REQ-3..REQ-12)
_devices_on = require_flag("identity.devices")
NO_STORE = {"Cache-Control": "no-store"}


class DeviceOut(BaseModel):
    id: str
    label: str | None
    device: str
    created: str
    last_active: str
    current: bool


class DevicesOut(BaseModel):
    devices: list[DeviceOut]
    next_cursor: str | None


class LabelIn(BaseModel):
    label: str


@router.get("/devices", response_model=DevicesOut, summary="My signed-in devices (bands only)",
            dependencies=[Depends(_devices_on)])
async def list_devices(request: Request, cursor: str | None = None, limit: int = devices.PAGE_MAX,
                       actor: Actor = Depends(require_actor)):
    try:
        out = await devices.list_devices(db(), actor.account_id, actor.session_id, cursor, limit)
    except devices.BadCursor:  # T11 REQ-8: the shared 400 invalid_cursor (Tribe 9 answered 422)
        return codec_invalid()
    return JSONResponse(out, headers=NO_STORE)


@router.patch("/devices/{session_id}", response_model=DeviceOut, summary="Rename one of my devices",
              dependencies=[Depends(_devices_on)])
async def rename_device(session_id: str, body: LabelIn, request: Request, actor: Actor = Depends(require_actor)):
    label = devices.normalise_label(body.label)
    if label is None:  # REQ-7: refused, the old label stays
        return problem(422, "Use 1 to 40 characters for the name.", code="validation_failed",  # T12 REQ-9
                       errors=[{"field": "label", "reason": "Use 1 to 40 characters"}])
    if not await devices.rename(db(), actor.account_id, session_id, label):
        return problem_404(request.url.path)  # REQ-11: not mine or unknown, the same canonical 404
    s = await db().identity_sessions.find_one({"_id": session_id}, devices._FIELDS)
    return JSONResponse(devices.entry(s, actor.session_id, datetime.now(timezone.utc)), headers=NO_STORE)


@router.delete("/devices/{session_id}", summary="End one of my devices", dependencies=[Depends(_devices_on)])
async def end_device(session_id: str, request: Request, actor: Actor = Depends(require_actor)):
    if not await devices.end(db(), actor.account_id, session_id):
        return problem_404(request.url.path)
    return JSONResponse({"status": "ended"}, headers=NO_STORE)


@router.post("/devices/signout-others", summary="Sign out all my other devices", dependencies=[Depends(_devices_on)])
async def end_other_devices(actor: Actor = Depends(require_actor)):
    return JSONResponse({"status": "ended", "ended": await devices.end_others(db(), actor.account_id, actor.session_id)},
                        headers=NO_STORE)


# ---------------------------------------------------------------- Sign-in methods (Tribe 9 P3, CS-005, REQ-19..REQ-24)
_backup_on = require_flag("identity.backup_email")


class MethodOut(BaseModel):
    id: str
    provider: str
    display: str
    removable: bool


class MethodsOut(BaseModel):
    methods: list[MethodOut]
    can_add_email: bool


def method_refused(e: accounts.MethodRefused) -> JSONResponse:
    return problem(409, e.message)


@router.get("/methods", response_model=MethodsOut, summary="My sign-in methods (masked)", dependencies=[Depends(_backup_on)])
async def list_methods(actor: Actor = Depends(require_actor)):
    return JSONResponse(await accounts.list_methods(db(), actor.account_id), headers=NO_STORE)


@router.post("/methods/email/request", response_model=Sent, summary="Send a code to add a backup email",
             dependencies=[Depends(_backup_on)])
async def backup_request(body: EmailIn, request: Request, actor: Actor = Depends(require_actor)):
    """REQ-19: the code is scoped to "add to this account" and bound to this session; Tribe 8 limits apply."""
    try:
        await accounts.check_room(db(), actor.account_id)  # the cap is about my own account: safe to say now
        return JSONResponse(await email_otp.request_code(db(), body.email, client_ip(request), "add:" + actor.session_id),
                            headers=NO_STORE)
    except accounts.MethodRefused as e:
        return method_refused(e)
    except InvalidEmail:
        return refused(email_otp.Refused(400, "Enter a valid email address."))
    except email_otp.Refused as e:
        return refused(e)


@router.post("/methods/email/verify", response_model=MethodsOut, summary="Confirm the code and add the backup email",
             dependencies=[Depends(_backup_on)])
async def backup_verify(body: VerifyIn, actor: Actor = Depends(require_actor)):
    try:
        email = await email_otp.spend_code(db(), body.email, body.code, "add:" + actor.session_id)
        await accounts.add_email(db(), actor.account_id, email)  # REQ-21: "can't be added" only after the code
    except accounts.MethodRefused as e:
        return method_refused(e)
    except InvalidEmail:
        return refused(email_otp.Refused(400, "Enter a valid email address."))
    except email_otp.Refused as e:
        return refused(e)
    return JSONResponse(await accounts.list_methods(db(), actor.account_id), headers=NO_STORE)


@router.delete("/methods/{method_id}", response_model=MethodsOut, summary="Remove a sign-in method",
               dependencies=[Depends(_backup_on)])
async def remove_method(method_id: str, request: Request, actor: Actor = Depends(require_actor)):
    try:
        if not await accounts.remove_method(db(), actor.account_id, method_id):
            return problem_404(request.url.path)
    except accounts.MethodRefused as e:
        return method_refused(e)
    return JSONResponse(await accounts.list_methods(db(), actor.account_id), headers=NO_STORE)


LIVE_POLL_S = 0.5  # how often an open socket re-reads the account's policy epoch (Q-3 plan: 1 s)
CLOSE_SIGNED_OUT = 4401


async def _sign_in_on(ws: WebSocket) -> bool:
    try:
        snap, now = await flag_store.snapshot(), datetime.now(timezone.utc)
        return any(evaluate(k, context(ws), snap, now) for k in ("identity.email_otp", "identity.google"))
    except Exception:  # noqa: BLE001 - unavailable flags mean off
        return False


@router.websocket("/live")
async def live(ws: WebSocket):
    """The signed-in realtime connection (REQ-19/20, CS-003).

    - **Auth, web:** the HTTP-only cookie, from an allowed Origin only.
    - **Auth, native:** the first message, `{"type": "auth", "access_token": "..."}`, within 5 s. Tokens are never
      sent in the URL.
    - **Connect:** authorization is read from the database, never from a cached decision, so a reconnect after
      sign-out is refused (REQ-20).
    - **While open:** the socket re-reads the account's policy epoch every 0.5 s. When the epoch moves it re-checks
      its own session, and closes with 4401 if that session was revoked; other devices stay connected.
    """
    await ws.accept()
    if not await _sign_in_on(ws):
        await ws.close(code=4404)
        return
    d = db()
    token = ws.cookies.get(ACCESS_COOKIE) if origin_ok(ws) else None  # type: ignore[arg-type]
    try:
        if not token:
            msg = await asyncio.wait_for(ws.receive_json(), timeout=5)
            token = msg.get("access_token") if isinstance(msg, dict) and msg.get("type") == "auth" else None
        found = await sessions.authenticate(d, token or "")
        if found is None:
            await ws.close(code=CLOSE_SIGNED_OUT)
            return
        sess, acc = found
        epoch = acc.get("policy_epoch", 0)
        await ws.send_json({"type": "ready", "epoch": epoch})
        while True:
            try:
                await asyncio.wait_for(ws.receive_text(), timeout=LIVE_POLL_S)  # client pings are just ignored
            except asyncio.TimeoutError:
                pass
            now_epoch = ((await d.identity_accounts.find_one({"_id": acc["_id"]}, {"policy_epoch": 1})) or {}).get("policy_epoch")
            if now_epoch != epoch:
                s = await d.identity_sessions.find_one({"_id": sess["_id"]}, {"revoked_at": 1})
                if now_epoch is None or not s or s.get("revoked_at"):
                    await ws.send_json({"type": "signed_out"})
                    await ws.close(code=CLOSE_SIGNED_OUT)
                    return
                epoch = now_epoch
                await ws.send_json({"type": "epoch", "epoch": epoch})
    except WebSocketDisconnect:
        return
    except asyncio.TimeoutError:  # no auth message in time
        await ws.close(code=CLOSE_SIGNED_OUT)
    except Exception:  # noqa: BLE001 - a store failure closes the socket (fail closed)
        await ws.close(code=1011)


# --- Tribe 11 · CS-157 (REQ-1-5): the state-changing identity routes accept an optional Idempotency-Key. The two
# code requests (/email/request, /methods/email/request) are excluded: a resend must send a new code.
async def _actor_scope(request: Request, _body) -> str | None:
    from .actor import resolve
    try:
        a = await resolve(db(), request)
    except Exception:  # noqa: BLE001 - signed out, bad CSRF or no store: the route itself answers
        return None
    return f"acct:{a.account_id}" if a.authenticated else None


def _credential_alias(request: Request) -> str | None:
    """T11-R2: a digest of the presented credential, to find this credential's own receipt after it revoked itself.
    A cookie only counts with its CSRF header, so a forged cross-site request can't reach a cookie receipt."""
    from .actor import bearer, origin_ok
    token = bearer(request)
    if token:
        return "b:" + sessions.tdigest(token)
    cookie = request.cookies.get(ACCESS_COOKIE) if origin_ok(request) else None
    return "c:" + sessions.tdigest(cookie + "\x1f" + request.headers.get("x-csrf-token", "")) if cookie else None


def _anon_scope(route_id: str, pick):
    async def scope(request: Request, body) -> str | None:
        return idempotency.subject(route_id, pick(request, body if isinstance(body, dict) else {}))
    return scope


def _email_subject(_r, b):
    return str(b.get("email") or "").strip().lower() or None


_ANON = {
    "identity.email.verify": ("POST", "/email/verify", _email_subject),
    "identity.google.exchange": ("POST", "/google/exchange", lambda _r, b: b.get("session_id")),
    "identity.session.start": ("POST", "/session", lambda _r, b: b.get("ticket")),
    "identity.session.refresh": ("POST", "/refresh",
                                 lambda r, b: b.get("refresh_token") or r.cookies.get(REFRESH_COOKIE)),
}
_ACTOR = {
    "identity.signout": ("POST", "/signout"),
    "identity.devices.rename": ("PATCH", "/devices/{session_id}"),
    "identity.devices.end": ("DELETE", "/devices/{session_id}"),
    "identity.devices.signout_others": ("POST", "/devices/signout-others"),
    "identity.methods.email.verify": ("POST", "/methods/email/verify"),
    "identity.methods.remove": ("DELETE", "/methods/{method_id}"),
}
for _rid, (_m, _p, _pick) in _ANON.items():
    idempotency.register(_rid, _m, router.prefix + _p, _anon_scope(_rid, _pick), db)
for _rid, (_m, _p) in _ACTOR.items():
    idempotency.register(_rid, _m, router.prefix + _p, _actor_scope, db, alias=_credential_alias)

# --- Tribe 11 · CS-159 (REQ-12): route classes. Anything not listed here is `public`.
for _p in ("/email/request", "/email/verify", "/google/exchange", "/session", "/refresh", "/signout"):
    budgets.register(router.prefix + _p, "priority", exact=True)
for _p in ("/me", "/devices", "/methods"):  # the /live socket is not HTTP: never budgeted here
    budgets.register(router.prefix + _p, "protected")

# --- Tribe 12 · CS-160 (REQ-3): sign-out and account security keep working on a blocked build.
for _m, _p in (("POST", "/signout"), ("DELETE", "/devices/{session_id}"), ("POST", "/devices/signout-others"),
               ("DELETE", "/methods/{method_id}")):
    builds.exempt(_m, router.prefix + _p)

# --- Tribe 12 · CS-162 (REQ-10-12): fence targets, and the account-security actions that pass a fence on their quota.
fence.target("me", router.prefix + "/me", "GET")
fence.target("devices_list", router.prefix + "/devices", "GET")
fence.target("devices", router.prefix + "/devices", prefix=True)
for _m, _p in (("POST", "/signout"), ("DELETE", "/devices/{session_id}"), ("POST", "/devices/signout-others"),
               ("DELETE", "/methods/{method_id}")):
    fence.emergency_route(_m, router.prefix + _p)
