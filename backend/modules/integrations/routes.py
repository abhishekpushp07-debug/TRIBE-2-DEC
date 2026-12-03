"""Integration routes, all under /api/v1/integrations and hidden from the schema. Each route is declared in
backend/tests/harness/added_routes.py."""
from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from . import credentials, state, webhooks
from .registry import PROVIDERS

router = APIRouter(prefix="/api/v1/integrations", on_startup=[credentials.startup_check])
router.include_router(webhooks.router)


@router.get("/status", include_in_schema=False)
async def provider_status():
    """Provider key -> enabled | disabled | degraded | blocked: <why>. No credentials, hosts or values."""
    return JSONResponse({p.key: await state.status(p.key) for p in PROVIDERS}, headers={"Cache-Control": "no-store"})


@router.get("/refs/{provider}/{ref_id}", include_in_schema=False)
async def reference(provider: str, ref_id: str):
    """How an existing reference to a provider record reads. While the provider is disabled it is a neutral
    "unavailable" (REQ-11), never an error and never the provider's data."""
    if provider not in {p.key for p in PROVIDERS}:
        return JSONResponse({"status": "unavailable"}, headers={"Cache-Control": "no-store"})
    if not await state.usable(provider):
        return JSONResponse({"status": "unavailable"}, headers={"Cache-Control": "no-store"})
    rec = await state.db().integ_records.find_one({"_id": f"{provider}:{ref_id}"}, {"state": 1, "_id": 0})
    body = {"status": "available", "state": rec["state"]} if rec else {"status": "unavailable"}
    return JSONResponse(body, headers={"Cache-Control": "no-store"})
