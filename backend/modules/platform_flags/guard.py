"""The route guard (REQ-9): `Depends(require_flag(key))` on a route of a router built with FlagRoute. When the flag
is off for the request's context, or cannot be evaluated, the request ends in the dependency with 404 in the
RFC 9457 problem shape; the handler never runs, so no feature data is read or written.
"""
from __future__ import annotations

from datetime import UTC, datetime

from fastapi import Request
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute

from . import store
from .evaluate import Context, evaluate, normalise_campus
from .registry import BY_KEY, RegistryError

PROBLEM = "application/problem+json"


from modules.platform_config.environment import environment as _shared_environment


class FlagOff(Exception):
    pass


def environment() -> str:
    """The one shared reading (Tribe 12 R2): `platform_config.environment`."""
    return _shared_environment()


def context(request: Request) -> Context:
    return Context(environment=environment(), campus=normalise_campus(request.headers.get("x-tribe-campus")),
                   app_version=request.headers.get("x-tribe-app-version"), account=None)


def problem_404(path: str) -> JSONResponse:
    return JSONResponse({"type": "about:blank", "title": "Not Found", "status": 404, "instance": path},
                        status_code=404, media_type=PROBLEM, headers={"Cache-Control": "no-store"})


def require_flag(key: str):
    feature = BY_KEY.get(key)
    if feature is not None and feature.risk == "safety":
        raise RegistryError(f"{key} is safety class: safety and reporting routes are never flag-guarded (AR DR SF40)")

    async def dependency(request: Request) -> None:
        try:
            on = evaluate(key, context(request), await store.snapshot(), datetime.now(UTC))
        except Exception:  # noqa: BLE001 - unavailable flags mean off
            on = False
        if not on:
            raise FlagOff(key)

    dependency.__name__ = f"require_flag[{key}]"
    return flag_gate(dependency)


def flag_gate(dependency):
    """Mark `async def dependency(request)` that raises FlagOff when its feature is off. FlagRoute runs a route's
    gates before the body is read, so a flag-off route never answers 422 or 400 for a body (T8-C3x, REQ-37)."""
    dependency.flag_gate = True
    return dependency


class FlagRoute(APIRoute):
    """Turns FlagOff into the problem response; routers that use require_flag must use this route class."""

    def get_route_handler(self):
        handler = super().get_route_handler()
        # FastAPI reads and parses the body before it runs dependencies; on routes with a body, check the gates first.
        gates = [d.call for d in self.dependant.dependencies if getattr(d.call, "flag_gate", False)] \
            if self.body_field is not None else []

        async def route(request: Request):
            try:
                for gate in gates:
                    await gate(request)
                return await handler(request)
            except FlagOff:
                return problem_404(request.url.path)

        return route
