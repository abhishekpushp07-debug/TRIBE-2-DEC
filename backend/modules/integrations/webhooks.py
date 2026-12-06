"""Verified webhooks (Tribe 7 P2, CS-230, REQ-4..REQ-6).

POST /api/v1/integrations/webhooks/{provider} checks, in this order, and changes nothing until every check passes:
0. The provider is known, accepts webhooks and is usable (kill switch on, not degraded). Otherwise 404.
1. Signature: `x-tribe-signature: v1=<hex HMAC-SHA256(secret, "<timestamp>." + body)>`. Otherwise 401.
2. Freshness: `x-tribe-timestamp` (Unix seconds) within ±300 s. Otherwise 401.
3. Event: `{event_id, record_id, state, seq}`. Otherwise 400.
4. Apply: one single-document atomic write (the Tribe 3 pattern). The record's state moves only to a higher `seq`
   and only for an event ID it has not seen. The internal event `<provider>.state_changed` is pushed to the record's
   embedded outbox (`pending_events`) in the same write. A duplicate or older event changes nothing (200 "ignored").
"""
from __future__ import annotations

import hashlib
import hmac
import json
import time
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ValidationError
from pymongo.errors import DuplicateKeyError

from modules.platform_flags.guard import PROBLEM, problem_404
from modules.platform_release.observe import CanaryRoute

from . import credentials, state
from .registry import PROVIDERS

FRESH_S = 300
router = APIRouter(prefix="/webhooks", route_class=CanaryRoute)


class Event(BaseModel):
    event_id: str = Field(min_length=1, max_length=128)
    record_id: str = Field(min_length=1, max_length=128)
    state: str = Field(min_length=1, max_length=64)
    seq: int = Field(ge=0)


def problem(status: int, title: str) -> JSONResponse:
    return JSONResponse({"type": "about:blank", "title": title, "status": status}, status_code=status,
                        media_type=PROBLEM, headers={"Cache-Control": "no-store"})


def sign(secret: bytes, ts: int | str, body: bytes) -> str:
    return "v1=" + hmac.new(secret, f"{ts}.".encode() + body, hashlib.sha256).hexdigest()


async def apply(d, provider: str, ev: Event) -> str:
    now = datetime.now(timezone.utc)
    try:
        await d.integ_records.update_one(
            {"_id": f"{provider}:{ev.record_id}", "seq": {"$lt": ev.seq}, "seen": {"$ne": ev.event_id}},
            {"$set": {"provider": provider, "record_id": ev.record_id, "state": ev.state, "seq": ev.seq, "updated_at": now},
             "$push": {"seen": {"$each": [ev.event_id], "$slice": -500},
                       "pending_events": {"event_id": ev.event_id, "type": f"{provider}.state_changed", "seq": ev.seq,
                                          "state": ev.state, "at": now}}},
            upsert=True)
    except DuplicateKeyError:
        return "ignored"  # the record exists and this event is a duplicate or not newer
    return "applied"


def _handler(provider: str):
    async def receive(request: Request):
        body = await request.body()
        ts, sig = request.headers.get("x-tribe-timestamp", ""), request.headers.get("x-tribe-signature", "")
        secrets = credentials.accepted_secrets(provider, datetime.now(timezone.utc))
        if not ts.isdigit() or not any(hmac.compare_digest(sign(s, ts, body), sig) for s in secrets):
            return problem(401, "Unauthorized")
        if abs(time.time() - int(ts)) > FRESH_S:
            return problem(401, "Unauthorized")
        try:
            ev = Event.model_validate(json.loads(body))
        except (ValueError, ValidationError):
            return problem(400, "Bad Request")
        result = await apply(state.db(), provider, ev)
        return JSONResponse({"result": result}, headers={"Cache-Control": "no-store"})

    receive.__name__ = f"webhook_{provider.replace('.', '_')}"
    return receive


for _p in PROVIDERS:
    if _p.webhook:
        router.add_api_route(f"/{_p.key}", _handler(_p.key), methods=["POST"], include_in_schema=False,
                             dependencies=[Depends(state.require_provider(_p.key))])


@router.api_route("/{provider}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"], include_in_schema=False)
async def unknown_provider(provider: str, request: Request):
    return problem_404(request.url.path)  # the one canonical 404 (T8-C2, D-33)
