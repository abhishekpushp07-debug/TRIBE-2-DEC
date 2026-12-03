"""The route guard (REQ-9): `Depends(require_flag(key))` on a route of a router built with FlagRoute. When the flag
is off for the request's context, or cannot be evaluated, the request ends in the dependency with 404 in the
RFC 9457 problem shape; the handler never runs, so no feature data is read or written.
"""
from __future__ import annotations

import os
from datetime import datetime, timezone

from fastapi import Request
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute

from . import store
from .evaluate import Context, evaluate, normalise_campus
from .registry import BY_KEY, RegistryError

PROBLEM = "application/problem+json"


class FlagOff(Exception):
    pass


def environment() -> str:
    url = os.environ.get("APP_URL") or ""
    return "preview" if ".preview." in url else ("production" if url else "unknown")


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
            on = evaluate(key, context(request), await store.snapshot(), datetime.now(timezone.utc))
        except Exception:  # noqa: BLE001 - unavailable flags mean off
            on = False
        if not on:
            raise FlagOff(key)

    dependency.__name__ = f"require_flag[{key}]"
    return dependency


class FlagRoute(APIRoute):
    """Turns FlagOff into the problem response; routers that use require_flag must use this route class."""

    def get_route_handler(self):
        handler = super().get_route_handler()

        async def route(request: Request):
            try:
                return await handler(request)
            except FlagOff:
                return problem_404(request.url.path)

        return route
