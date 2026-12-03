"""Integration routes, all under /api/v1/integrations and hidden from the schema. Each route is declared in
backend/tests/harness/added_routes.py."""
from __future__ import annotations

from urllib.parse import urlsplit

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from modules.platform_flags.guard import require_flag
from modules.platform_release.observe import CanaryRoute

from . import credentials, state, webhooks
from .registry import BY_KEY, PROVIDERS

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


def safe_destination(raw: str) -> str | None:
    """Only a plain https URL with a host and no user info is ever handed to the app."""
    try:
        u = urlsplit((raw or "").strip())
    except ValueError:
        return None
    if u.scheme != "https" or not u.hostname or u.username or u.password:
        return None
    return u.geturl()


link_router = APIRouter(route_class=CanaryRoute)


@link_router.get("/aitools-link", include_in_schema=False, dependencies=[Depends(require_flag("aitools.link"))])
async def aitools_link():
    """The AItools destination from the provider registry (D-18). Behind `aitools.link`, which is off by default. The
    app opens it in the system browser and adds nothing: no account, token or file."""
    url = safe_destination(BY_KEY["aitools.link"].settings.get("destination_url", ""))
    return JSONResponse({"url": url}, headers={"Cache-Control": "no-store"})


router.include_router(link_router)
