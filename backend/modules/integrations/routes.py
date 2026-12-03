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
