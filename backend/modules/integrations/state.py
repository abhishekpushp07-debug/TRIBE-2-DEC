"""Shared integration state: the database, and whether a provider may be used right now.

A provider is usable when its kill-switch flag is on for the server's own context and it is not degraded (P3). The
server context is the deployment environment, no campus, and the minimum app version: requests from providers carry
no Tribe client version. Any error means not usable.
"""
from __future__ import annotations

import os
from datetime import datetime, timezone

from motor.motor_asyncio import AsyncIOMotorClient

from modules.platform_flags import store
from modules.platform_flags.evaluate import Context, evaluate
from modules.platform_flags.guard import FlagOff, environment
from modules.platform_flags.registry import MIN_APP_VERSION

from .registry import BY_KEY

_client: AsyncIOMotorClient | None = None
DEGRADED: dict[str, str] = {}  # provider key -> reason (never a credential value); filled at startup (P3)


def db_name() -> str:
    return os.environ.get("INTEGRATIONS_DB_NAME") or os.environ["DB_NAME"]


def db():
    global _client
    if _client is None:
        _client = AsyncIOMotorClient(os.environ["MONGO_URL"], serverSelectionTimeoutMS=2000, tz_aware=True)
    return _client[db_name()]


def reset() -> None:
    global _client
    _client = None


def server_context() -> Context:
    return Context(environment=environment(), campus=None, app_version=MIN_APP_VERSION, account=None)


async def usable(key: str) -> bool:
    p = BY_KEY.get(key)
    if p is None or p.status == "blocked" or key in DEGRADED:
        return False
    try:
        return evaluate(p.kill_switch, server_context(), await store.snapshot(), datetime.now(timezone.utc))
    except Exception:  # noqa: BLE001 - unknown means off
        return False


async def status(key: str) -> str:
    p = BY_KEY[key]
    if p.status == "blocked":
        return f"blocked: {p.status_note}"
    if key in DEGRADED:
        return "degraded"
    return "enabled" if await usable(key) else "disabled"


def require_provider(key: str):
    """Route dependency: 404 (via FlagRoute) unless the provider is usable. It is named like require_flag, so
    Tribe 6's CanaryRoute measures it under the provider's kill-switch key."""
    async def dependency() -> None:
        if not await usable(key):
            raise FlagOff(key)

    dependency.__name__ = f"require_flag[{BY_KEY[key].kill_switch}]"
    return dependency
