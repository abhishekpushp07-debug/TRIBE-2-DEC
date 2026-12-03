"""GET /api/v1/flags (product API, in the schema) and the guarded test routes that prove REQ-9/REQ-14 (hidden)."""
from __future__ import annotations

import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from . import signing, store
from .evaluate import Context, evaluate_all
from .guard import FlagRoute, context, require_flag
from .registry import REGISTRY_DIGEST, REGISTRY_VERSION

router = APIRouter(prefix="/api/v1/flags", route_class=FlagRoute)


class SignedFlags(BaseModel):
    signed: bool
    alg: str | None
    kid: str | None
    payload: str  # the exact signed bytes: JSON with registry_version, digest, issued_at, context, flags
    signature: str | None


def _payload(ctx: Context, flags: dict[str, bool], now: datetime) -> str:
    body = {"registry_version": REGISTRY_VERSION, "registry_digest": REGISTRY_DIGEST,
            "issued_at": now.isoformat().replace("+00:00", "Z"),
            "context": {"environment": ctx.environment, "campus": ctx.campus, "app_version": ctx.app_version},
            "flags": flags}
    return json.dumps(body, sort_keys=True, separators=(",", ":"))


@router.get("", response_model=SignedFlags, summary="Feature flags for this request's context, signed")
async def get_flags(request: Request):
    ctx, now = context(request), datetime.now(timezone.utc)
    try:
        snap = await store.snapshot()
    except Exception:  # noqa: BLE001 - never sign a guess: clients keep their last verified copy or defaults
        return JSONResponse({"type": "about:blank", "title": "Flags unavailable", "status": 503}, status_code=503,
                            media_type="application/problem+json", headers={"Cache-Control": "no-store"})
    flags = evaluate_all(ctx, snap, now)
    return JSONResponse(signing.sign(_payload(ctx, flags, now)), headers={"Cache-Control": "no-store"})


@router.get("/test/guarded", include_in_schema=False, dependencies=[Depends(require_flag("platform.flag_probe"))])
async def guarded_read():
    return {"ok": True, "feature": "platform.flag_probe"}


@router.post("/test/guarded", include_in_schema=False, dependencies=[Depends(require_flag("platform.flag_probe"))])
async def guarded_write():
    await store.db().flags_probe_writes.insert_one({"at": datetime.now(timezone.utc)})
    return {"ok": True, "wrote": 1}


@router.get("/test/child", include_in_schema=False, dependencies=[Depends(require_flag("platform.flag_probe_child"))])
async def guarded_child():
    return {"ok": True, "feature": "platform.flag_probe_child"}


@router.get("/test/safety", include_in_schema=False)  # never flag-guarded (Tribe 6 REQ-1): no store read at all
async def safety_route():
    return {"ok": True, "feature": "safety.reporting"}
