"""Canary measurement (Tribe 6 P4, REQ-12). Routes built with CanaryRoute and guarded by `require_flag(key)` are
measured per cohort, but only while a canary is open for that key:
- status;
- latency;
- denial violations (a 2xx served outside the cohort).

Measurements are buffered in the process and flushed to `release_observations` every FLUSH_S seconds. Nothing is
written while no canary is open.
"""
from __future__ import annotations

import asyncio
import logging
import os
import socket
import time
from datetime import datetime, timezone

from fastapi import HTTPException, Request

from modules.platform_flags import store
from modules.platform_flags.guard import FlagRoute, context

log = logging.getLogger("platform_release.observe")
OPEN_TTL, FAULT_TTL, FLUSH_S, MAX_LAT = 2.0, 1.0, 2.0, 500
INSTANCE = f"{socket.gethostname()}:{os.getpid()}"
_open: dict = {"at": -1e9, "list": []}
_faults: dict = {"at": -1e9, "map": {}}
_buf: dict[tuple[str, str], dict] = {}


def reset() -> None:
    _open.update(at=-1e9, list=[])
    _faults.update(at=-1e9, map={})
    _buf.clear()


async def open_canaries() -> list[dict]:
    now = time.monotonic()
    if now - _open["at"] >= OPEN_TTL:
        try:
            _open["list"] = [c async for c in store.db().release_canaries.find({"state": "open"},
                                                                               {"key": 1, "cohort": 1})]
        except Exception:  # noqa: BLE001 - measuring must never break serving
            _open["list"] = []
        _open["at"] = now
    return _open["list"]


async def fault(key: str) -> str | None:
    """Synthetic fault for the canary test route only (REQ-13)."""
    now = time.monotonic()
    if now - _faults["at"] >= FAULT_TTL:
        try:
            _faults["map"] = {f["_id"]: f.get("mode") async for f in store.db().release_faults.find({"active": True})}
        except Exception:  # noqa: BLE001
            _faults["map"] = {}
        _faults["at"] = now
    return _faults["map"].get(key)


def in_cohort(cohort: dict, ctx) -> bool:
    value = {"campus": ctx.campus, "app_version": ctx.app_version, "account": ctx.account}.get(cohort.get("type"))
    return value is not None and value in cohort.get("values", ())


def record(canary_id: str, cohort: str, status: int, ms: float) -> None:
    b = _buf.setdefault((canary_id, cohort), {"n": 0, "n5xx": 0, "violations": 0, "lat_ms": []})
    b["n"] += 1
    b["n5xx"] += status >= 500
    b["violations"] += cohort == "control" and 200 <= status < 300
    if len(b["lat_ms"]) < MAX_LAT:
        b["lat_ms"].append(round(ms, 2))


async def flush_once(d=None) -> int:
    if not _buf:
        return 0
    items, now = list(_buf.items()), datetime.now(timezone.utc)
    _buf.clear()
    docs = [{"canary_id": cid, "cohort": cohort, "instance": INSTANCE, "at": now, **b} for (cid, cohort), b in items]
    await (d if d is not None else store.db()).release_observations.insert_many(docs)
    return len(docs)


async def flusher() -> None:
    while True:
        await asyncio.sleep(FLUSH_S)
        try:
            await flush_once()
        except Exception as e:  # noqa: BLE001
            log.warning("observation flush failed: %s", type(e).__name__)


def _flag_key(route) -> str | None:
    def walk(dep):
        for d in dep.dependencies:
            name = getattr(d.call, "__name__", "")
            if name.startswith("require_flag["):
                return name[len("require_flag["):-1]
            found = walk(d)
            if found:
                return found
        return None
    return walk(route.dependant)


def measured_keys(app) -> set[str]:
    """Flag keys that have at least one CanaryRoute-measured route mounted in `app`."""
    return {k for r in app.routes if isinstance(r, CanaryRoute) and (k := _flag_key(r))}


class CanaryRoute(FlagRoute):
    def get_route_handler(self):
        handler, key = super().get_route_handler(), _flag_key(self)

        async def route(request: Request):
            t0, status = time.perf_counter(), 500
            try:
                resp = await handler(request)
                status = resp.status_code
                return resp
            except HTTPException as e:
                status = e.status_code
                raise
            finally:
                if key:
                    ms = (time.perf_counter() - t0) * 1000
                    ctx = context(request)
                    for c in await open_canaries():
                        if c.get("key") == key:
                            record(c["_id"], "canary" if in_cohort(c.get("cohort", {}), ctx) else "control", status, ms)

        return route
