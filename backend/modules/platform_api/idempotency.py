"""CS-157 · idempotent mutation protocol (Tribe 11, REQ-1-5).

A state-changing request may carry `Idempotency-Key` (16-64 of `[A-Za-z0-9_-]`). On a route an owning module opted in
with `register`, the first request claims `(scope, route, key)` in `api_idempotency` (kept 24 h by a TTL index) and its
final status, kept headers and body are stored; the same key and fingerprint again replays them with
`Idempotent-Replayed: true` and runs nothing. A different fingerprint is `409 idempotency_conflict`; a claim still in
flight is `409 idempotency_in_progress` with `Retry-After`. No header, or a route not opted in: exactly as before (REQ-5).

- **Scope:** the actor's account, or for an anonymous route `sha256(route + subject)` (email, ticket, refresh token);
  a scope function returning None (signed out, bad CSRF, no subject) leaves the request to the route.
- **Final:** any status below 500. A 5xx or a crash deletes the claim, so the retry runs.
- **At rest:** stored responses can hold tickets and tokens, so they are AES-GCM encrypted with a key derived from
  `IDENTITY_TOKEN_PEPPER`, bound to the record id. A claim older than `LEASE` is abandoned (crash) and may be taken over.
- **Self-revoking calls (T11-R2):** a route may give an `alias` (digest of the presented credential). The claim then
  stores a pointer `(alias, route, key) -> claim`, so a retry whose credential the first try revoked replays its
  receipt (same fingerprint only) instead of 401. The pointer only finds a receipt: it never authorizes anything.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from pymongo.errors import DuplicateKeyError
from starlette.datastructures import Headers
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

COLLECTION = "api_idempotency"
HEADER = "idempotency-key"
KEY_RE = re.compile(r"[A-Za-z0-9_-]{16,64}")
TTL = timedelta(hours=24)
LEASE = timedelta(seconds=60)
RETRY_AFTER = "1"
PROBLEM = "application/problem+json"
KEPT = ("cache-control", "content-type", "retry-after", "set-cookie")
MUTATING = frozenset({"POST", "PUT", "PATCH", "DELETE"})

ScopeFn = Callable[[Request, Any], Awaitable[str | None]]


@dataclass(frozen=True)
class Route:
    route_id: str
    method: str
    pattern: re.Pattern
    scope: ScopeFn
    db: Callable[[], Any]
    alias: Callable[[Request], str | None] | None = None
    gate: Callable[[Request], Any] | None = None


_ROUTES: list[Route] = []


def register(route_id: str, method: str, path: str, scope: ScopeFn, db: Callable[[], Any],
             alias: Callable[[Request], str | None] | None = None, gate: Callable[[Request], Any] | None = None) -> None:
    """`alias`: a digest of the presented credential. T11-R2: a call that revokes that credential (sign-out, ending
    the current device) can still find its own receipt with it. It only ever finds a receipt; it authorizes nothing.
    `gate` (T19 P3a-2): an async check run before any key handling. When it says no, the request goes straight to
    the app untouched, so a route that must look unknown (REQ-139) can't be revealed by a key-format 400."""
    pattern = re.compile("^" + re.sub(r"\\\{[^}]+\\\}", "[^/]+", re.escape(path)) + "$")
    _ROUTES.append(Route(route_id, method.upper(), pattern, scope, db, alias, gate))


def subject(route_id: str, value: str | None) -> str | None:
    """The anonymous scope: never the subject itself, only its hash with the route."""
    return None if not value else "anon:" + hashlib.sha256(f"{route_id}\x1f{value}".encode()).hexdigest()


async def ensure_indexes(d) -> None:
    await d[COLLECTION].create_index("expires_at", expireAfterSeconds=0)


def problem(status: int, code: str, title: str, headers: dict | None = None) -> JSONResponse:
    return JSONResponse({"type": "about:blank", "title": title, "status": status, "code": code}, status_code=status,
                        media_type=PROBLEM, headers={"Cache-Control": "no-store", **(headers or {})})


def _aead() -> AESGCM:
    return AESGCM(hmac.new(os.environ["IDENTITY_TOKEN_PEPPER"].encode(), b"api_idempotency.v1", hashlib.sha256).digest())


def _seal(rid: str, status: int, headers: list, body: bytes) -> bytes:
    plain = json.dumps({"s": status, "h": headers, "b": base64.b64encode(body).decode()}).encode()
    nonce = secrets.token_bytes(12)
    return nonce + _aead().encrypt(nonce, plain, rid.encode())


def _open(rid: str, sealed: bytes) -> Response:
    p = json.loads(_aead().decrypt(sealed[:12], sealed[12:], rid.encode()))
    body = base64.b64decode(p["b"])
    r = Response(body, status_code=p["s"])
    r.raw_headers = [(k.encode("latin-1"), v.encode("latin-1")) for k, v in p["h"]] + [
        (b"content-length", str(len(body)).encode()), (b"idempotent-replayed", b"true")]
    return r


def fingerprint(method: str, route_id: str, path: str, body: bytes) -> str:
    try:
        canon = json.dumps(json.loads(body), sort_keys=True, separators=(",", ":")).encode() if body else b""
    except ValueError:
        canon = body
    return hashlib.sha256(b"\x1f".join([method.encode(), route_id.encode(), path.encode(), canon])).hexdigest()


def _match(method: str, path: str) -> Route | None:
    return next((r for r in _ROUTES if r.method == method and r.pattern.match(path)), None)


class IdempotencyMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] not in MUTATING:
            return await self.app(scope, receive, send)
        key = Headers(scope=scope).get(HEADER)
        route = _match(scope["method"], scope["path"]) if key is not None else None
        if route is None or (route.gate is not None and not await route.gate(Request(scope))):
            return await self.app(scope, receive, send)
        if not KEY_RE.fullmatch(key):
            return await problem(400, "invalid_idempotency_key",
                                 "Idempotency-Key must be 16-64 letters, digits, - or _.")(scope, receive, send)
        chunks, more = [], True
        while more:
            m = await receive()
            if m["type"] == "http.disconnect":
                return
            chunks.append(m.get("body", b""))
            more = m.get("more_body", False)
        body, sent_body = b"".join(chunks), False

        async def replay_receive():
            nonlocal sent_body
            if sent_body:
                return await receive()
            sent_body = True
            return {"type": "http.request", "body": body, "more_body": False}

        try:
            parsed = json.loads(body) if body else None
        except ValueError:
            parsed = None
        req = Request(scope, receive=replay_receive)
        who = await route.scope(req, parsed)
        alias = route.alias(req) if route.alias else None
        sent_body = False
        fp = fingerprint(scope["method"], route.route_id, scope["path"], body)
        col = route.db()[COLLECTION]
        aid = hashlib.sha256(f"alias\x1f{alias}\x1f{route.route_id}\x1f{key}".encode()).hexdigest() if alias else None
        if who is None:  # T11-R2: the credential may have revoked itself on the first try: its own receipt only
            found = await self._by_alias(col, aid, fp) if aid else None
            return await (found or self.app)(scope, replay_receive if found is None else receive, send)
        rid = hashlib.sha256(f"{who}\x1f{route.route_id}\x1f{key}".encode()).hexdigest()
        early = await self._claim(col, rid, route.route_id, fp)
        if early is not None:
            return await early(scope, receive, send)
        if aid:  # before the handler runs, so a retry that no longer resolves still finds this claim
            now = datetime.now(UTC)
            await col.update_one({"_id": aid}, {"$setOnInsert": {"kind": "alias", "ptr": rid, "claimed_at": now,
                                                                 "expires_at": now + TTL}}, upsert=True)

        status, kept, out = 500, [], []

        async def capture(m):
            nonlocal status, kept
            if m["type"] == "http.response.start":
                status = m["status"]
                kept = [[k.decode("latin-1"), v.decode("latin-1")] for k, v in m.get("headers", [])
                        if k.decode("latin-1").lower() in KEPT]
            elif m["type"] == "http.response.body":
                out.append(m.get("body", b""))
            await send(m)

        try:
            await self.app(scope, replay_receive, capture)
        except BaseException:
            await col.delete_one({"_id": rid, "state": "in_progress"})
            raise
        if status >= 500:
            await col.delete_one({"_id": rid, "state": "in_progress"})
        else:
            await col.update_one({"_id": rid}, {"$set": {"state": "done", "status": status,
                                                         "payload": _seal(rid, status, kept, b"".join(out))}})

    @staticmethod
    async def _by_alias(col, aid: str, fp: str) -> Response | None:
        """The stored answer (or in progress) for this credential + route + key + fingerprint; else None: as before."""
        ptr = await col.find_one({"_id": aid, "kind": "alias"})
        prior = await col.find_one({"_id": ptr["ptr"]}) if ptr else None
        if prior is None or prior.get("fp") != fp:
            return None
        if prior["state"] == "done":
            return _open(prior["_id"], prior["payload"])
        return problem(409, "idempotency_in_progress", "This request is still being processed.",
                       {"Retry-After": RETRY_AFTER})

    @staticmethod
    async def _claim(col, rid: str, route_id: str, fp: str) -> Response | None:
        """None: this request owns the claim and runs. Otherwise the answer to send instead."""
        now = datetime.now(UTC)
        try:
            await col.insert_one({"_id": rid, "route": route_id, "fp": fp, "state": "in_progress",
                                  "claimed_at": now, "expires_at": now + TTL})
            return None
        except DuplicateKeyError:
            prior = await col.find_one({"_id": rid})
        if prior is None:
            return problem(409, "idempotency_in_progress", "This request is still being processed.",
                           {"Retry-After": RETRY_AFTER})
        if prior["fp"] != fp:
            return problem(409, "idempotency_conflict", "This Idempotency-Key was already used for a different request.")
        if prior["state"] == "done":
            return _open(rid, prior["payload"])
        took = await col.update_one({"_id": rid, "state": "in_progress", "claimed_at": {"$lt": now - LEASE}},
                                    {"$set": {"claimed_at": now}})
        if took.modified_count == 1:
            return None
        return problem(409, "idempotency_in_progress", "This request is still being processed.",
                       {"Retry-After": RETRY_AFTER})
