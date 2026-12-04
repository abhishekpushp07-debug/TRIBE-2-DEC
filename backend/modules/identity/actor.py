"""The canonical actor context (Tribe 8 P4, REQ-17, REQ-18). This is the shared contract for every later route.

    from modules.identity.actor import Actor, actor_context, require_actor, IdentityRoute
    router = APIRouter(route_class=IdentityRoute)          # measured (CanaryRoute) + auth problems + flag problems
    @router.post("/x")
    async def x(actor: Actor = Depends(require_actor)): ...  # 401 problem when signed out

- **What an `Actor` holds:** `account_id`, `session_id`, `age_state` and `policy_epoch`. Signed-out callers get
  `ANONYMOUS`, which has `authenticated == False`.
- **Freshness:** every request reads the token, the session and the account. Nothing is cached, so a sign-out
  applies to the very next request (REQ-19/20).
- **Native transport:** `Authorization: Bearer <access token>`.
- **Web transport:** the HTTP-only `tribe_at` cookie.
  - Honoured only when the request's `Origin` is absent or in the canonical allowlist
    (`modules.platform_config.origins`, the same one CORS uses: REQ-29).
  - Every state-changing method must also carry `X-CSRF-Token`, which equals the session-bound token handed out at
    sign-in and by `/auth/me`. A missing or wrong value gets 403.
"""
from __future__ import annotations

import hmac
from dataclasses import dataclass

from fastapi import Request
from fastapi.responses import JSONResponse

from modules.platform_config.origins import is_allowed
from modules.platform_flags.guard import PROBLEM
from modules.platform_release.observe import CanaryRoute
from modules.platform_schema import enums

from . import sessions

ACCESS_COOKIE, REFRESH_COOKIE = "tribe_at", "tribe_rt"
SAFE = frozenset({"GET", "HEAD", "OPTIONS"})


@dataclass(frozen=True)
class Actor:
    account_id: str | None
    session_id: str | None
    age_state: str | None
    policy_epoch: int | None
    via: str = "anonymous"  # anonymous | bearer | cookie

    @property
    def authenticated(self) -> bool:
        return self.account_id is not None


ANONYMOUS = Actor(None, None, None, None)


class AuthRefused(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status, self.message = status, message


def problem(status: int, title: str, **extra) -> JSONResponse:
    return JSONResponse({"type": "about:blank", "title": title, "status": status, **extra}, status_code=status,
                        media_type=PROBLEM, headers={"Cache-Control": "no-store"})


class IdentityRoute(CanaryRoute):
    """The measuring route class, plus AuthRefused -> problem response. Routes using require_actor use this class."""

    def get_route_handler(self):
        handler = super().get_route_handler()

        async def route(request: Request):
            try:
                return await handler(request)
            except AuthRefused as e:
                return problem(e.status, e.message)
        return route


def origin_ok(request: Request) -> bool:
    origin = request.headers.get("origin")
    return origin is None or is_allowed(origin)


def bearer(request: Request) -> str | None:
    h = request.headers.get("authorization", "")
    return h[7:].strip() or None if h[:7].lower() == "bearer " else None


async def resolve(d, request: Request) -> Actor:
    token, via = bearer(request), "bearer"
    if token is None and origin_ok(request):
        token, via = request.cookies.get(ACCESS_COOKIE), "cookie"
    if not token:
        return ANONYMOUS
    found = await sessions.authenticate(d, token)
    if found is None:
        return ANONYMOUS
    sess, acc = found
    if via == "cookie" and request.method not in SAFE:
        sent = request.headers.get("x-csrf-token", "")
        if not hmac.compare_digest(sent, sessions.csrf_for(sess["_id"])):
            raise AuthRefused(403, "This request couldn't be confirmed. Reload and try again.")
    return Actor(acc["_id"], sess["_id"], enums.read("age_state", acc.get("age_state")), acc.get("policy_epoch", 0), via)


async def actor_context(request: Request) -> Actor:
    from .routes import db
    try:
        return await resolve(db(), request)
    except AuthRefused:
        raise
    except Exception:  # noqa: BLE001 - an unavailable store means signed out (fail closed), never an error page
        return ANONYMOUS


async def require_actor(request: Request) -> Actor:
    a = await actor_context(request)
    if not a.authenticated:
        raise AuthRefused(401, sessions.SIGN_IN_AGAIN)
    return a
