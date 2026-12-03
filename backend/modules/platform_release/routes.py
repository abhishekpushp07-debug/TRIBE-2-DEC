"""GET /api/v1/release (product API, in the schema; REQ-7). Only the short commit, the manifest ID and the build
time are returned: no paths, hosts or environment values."""
from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from . import info

router = APIRouter(prefix="/api/v1/release")


class ReleaseInfo(BaseModel):
    commit: str  # short (7) commit, or "unknown"
    manifest_id: str | None
    build_time: str  # UTC, ISO 8601


@router.get("", response_model=ReleaseInfo, summary="What this backend is serving")
async def get_release():
    return JSONResponse(info.serving(), headers={"Cache-Control": "no-store"})
