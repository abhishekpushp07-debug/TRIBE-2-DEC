"""GET /api/v1/release (product API, in the schema; REQ-7). It returns only the short commit, the manifest ID, the
build time and (REQ-28) a digest of the full route table: no paths, hosts or environment values. The hidden canary test route (P4) is guarded by
`platform.flag_probe` and measured per cohort. A synthetic fault set by the canary tool makes it answer 500. The
router's startup handler starts the in-process canary check job and the observation flusher (D-26).
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from modules.platform_flags.guard import PROBLEM, require_flag

from . import info, observe
from .canary import start_jobs

router = APIRouter(prefix="/api/v1/release", on_startup=[start_jobs])
test_router = APIRouter(prefix="/test", route_class=observe.CanaryRoute)
CANARY_TEST_KEY = "platform.flag_probe"


class ReleaseInfo(BaseModel):
    commit: str  # short (7) commit, or "unknown"
    manifest_id: str | None
    build_time: str  # UTC, ISO 8601
    routes_digest: str  # "sha256:<hex>" over every served METHOD PATH, hidden routes included (REQ-28)


@router.get("", response_model=ReleaseInfo, summary="What this backend is serving")
async def get_release(request: Request):
    app = request.app
    digest = getattr(app.state, "tribe_routes_digest", None)
    if digest is None:  # the table is fixed once the app serves; compute it once
        digest = app.state.tribe_routes_digest = info.route_digest(app)
    return JSONResponse({**info.serving(), "routes_digest": digest}, headers={"Cache-Control": "no-store"})


@test_router.get("/canary", include_in_schema=False, dependencies=[Depends(require_flag(CANARY_TEST_KEY))])
async def canary_probe():
    if await observe.fault(CANARY_TEST_KEY) == "5xx":
        return JSONResponse({"type": "about:blank", "title": "Synthetic fault", "status": 500}, status_code=500,
                            media_type=PROBLEM, headers={"Cache-Control": "no-store"})
    return JSONResponse({"ok": True, "feature": CANARY_TEST_KEY}, headers={"Cache-Control": "no-store"})


router.include_router(test_router)

try:  # pocket seam for the P5 rollback rehearsal: the dummy pocket exists only between its commit and its revert
    from .dummy_pocket import router as _dummy_router
except ImportError:
    _dummy_router = None
if _dummy_router is not None:
    router.include_router(_dummy_router)
