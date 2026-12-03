"""Probe HTTP routes (all `include_in_schema=False`; decision 0004).

- GET /api/v1/probe/facts: the single public exception to the token gate (owner ruling, REQ-22/23).
  Returns exactly {"db_topology", "transactions"}, Cache-Control: no-store, 10 requests/min per client plus a
  global ceiling (in-process, fail-closed), 404 for every other method. Read-only: it never writes, so the
  transactions answer is derived from topology and version; the P1 probe proves it with a real transaction.
- Every other probe route: 404 unless the request carries a fresh single-use probe token.
"""
from __future__ import annotations

import os
import threading
import time
from collections import deque

from fastapi import APIRouter, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo.errors import OperationFailure

from . import tokens

TOKEN_HEADER = "x-probe-token"
router = APIRouter(prefix="/api/v1/probe", include_in_schema=False)
_client: AsyncIOMotorClient | None = None


def motor() -> AsyncIOMotorClient:
    global _client
    if _client is None:
        _client = AsyncIOMotorClient(os.environ["MONGO_URL"], serverSelectionTimeoutMS=5000)
    return _client


def not_found() -> HTTPException:
    return HTTPException(status_code=404, detail="Not Found")


async def require_token(request: Request) -> str:
    """Return the probe database name for a fresh single-use token; otherwise the plain 404."""
    name = await tokens.consume(motor(), request.headers.get(TOKEN_HEADER))
    if name is None:
        raise not_found()
    return name


async def topology(client) -> str:
    hello = await client.admin.command("hello")
    if hello.get("msg") == "isdbgrid":
        return "sharded"
    return "replica_set" if hello.get("setName") else "standalone"


async def transactions_supported(client, db_name: str) -> bool:
    """Try a real multi-document transaction inside the probe database only."""
    coll = client[db_name]["txn_probe"]
    await coll.insert_one({"_id": "seed"})  # collection must exist before a transaction on older servers
    try:
        async with await client.start_session() as s:
            async with s.start_transaction():
                await coll.insert_one({"_id": "in_txn_a"}, session=s)
                await coll.insert_one({"_id": "in_txn_b"}, session=s)
        return await coll.count_documents({"_id": {"$in": ["in_txn_a", "in_txn_b"]}}) == 2
    except OperationFailure:
        return False


ALL_METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
PER_CLIENT_PER_MIN = 10
GLOBAL_PER_MIN = 60  # bounds the damage if a client rotates spoofable identity headers


class Limiter:
    """Sliding 60 s window per key plus a global window. Any error counts as 'limited' (fail-closed)."""

    def __init__(self, per_key: int = PER_CLIENT_PER_MIN, total: int = GLOBAL_PER_MIN, window_s: float = 60.0):
        self.per_key, self.total, self.window = per_key, total, window_s
        self.hits: dict[str, deque] = {}
        self.all: deque = deque()
        self.lock = threading.Lock()

    def allow(self, key: str) -> bool:
        try:
            now = time.monotonic()
            with self.lock:
                for q in (self.all, self.hits.setdefault(key, deque())):
                    while q and now - q[0] >= self.window:
                        q.popleft()
                if len(self.all) >= self.total or len(self.hits[key]) >= self.per_key:
                    return False
                self.all.append(now)
                self.hits[key].append(now)
                if len(self.hits) > 10_000:  # bounded memory: forget idle keys
                    self.hits = {k: q for k, q in self.hits.items() if q}
                return True
        except Exception:
            return False


facts_limiter = Limiter()


def client_key(request: Request) -> str:
    """Right-most X-Forwarded-For entry: appended by the nearest proxy, so a client cannot choose it.

    Client-supplied entries are prepended to the left and ignored."""
    hops = [h.strip() for h in request.headers.get("x-forwarded-for", "").split(",") if h.strip()]
    return hops[-1] if hops else (request.client.host if request.client else "unknown")


def derived_transactions(topo: str, version: str) -> bool:
    """MongoDB multi-document transactions: replica sets from 4.0, sharded clusters from 4.2; never standalone."""
    major_minor = tuple(int(x) for x in (version.split(".") + ["0"])[:2])
    return (topo == "replica_set" and major_minor >= (4, 0)) or (topo == "sharded" and major_minor >= (4, 2))


@router.api_route("/facts", methods=ALL_METHODS)
async def facts(request: Request) -> JSONResponse:
    if request.method != "GET" or not facts_limiter.allow(client_key(request)):
        raise not_found()
    client = motor()
    topo = await topology(client)
    version = (await client.server_info())["version"]
    return JSONResponse({"db_topology": topo, "transactions": derived_transactions(topo, version)},
                        headers={"Cache-Control": "no-store"})


@router.api_route("/ping", methods=ALL_METHODS)
async def ping(request: Request) -> dict:
    """Token-gated no-op used to prove the gate (JRN-12)."""
    if request.method != "GET":
        raise not_found()
    await require_token(request)
    return {"ok": True}


@router.websocket("/ws")
async def ws(websocket: WebSocket) -> None:
    """Token-gated echo: 'ping:<n>' -> 'pong:<n>'. Records accept and disconnect in the probe database."""
    db_name = await tokens.consume(motor(), websocket.headers.get(TOKEN_HEADER))
    if db_name is None:
        await websocket.close(code=1008)  # refused before accept: the handshake fails, nothing is recorded
        return
    events = motor()[db_name]["ws_events"]
    await websocket.accept()
    await events.insert_one({"event": "accepted", "at": now_utc()})
    try:
        while True:
            msg = await websocket.receive_text()
            await websocket.send_text("pong:" + msg.removeprefix("ping:")[:32])
    except WebSocketDisconnect as e:
        await events.insert_one({"event": "disconnect_noticed", "code": e.code, "at": now_utc()})


def now_utc():
    from datetime import datetime, timezone  # noqa: PLC0415

    return datetime.now(timezone.utc)
