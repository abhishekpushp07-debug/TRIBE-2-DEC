"""CS-159 · route classes and budgets (Tribe 11, REQ-12-15).

Each `/api` request gets a class from the patterns owning modules `register`; anything unregistered is `public`.

- **Classes:** `priority` (sign-in, session, refresh, sign-out), `protected` (authenticated reads and writes),
  `public`. Each has a body limit (413), a deadline (504) and a concurrency cap.
- **Shedding (REQ-13, Q-5):** a class at its cap sheds at once with `503` + `Retry-After`. There is a counter and no
  queue. Each class has its own pool, so `priority` keeps its reserved capacity whatever `protected` does.
- **Rate (REQ-14/15):** a signed-in request is budgeted by actor: the hash of its bearer or access cookie, never the
  token. Over budget gives `429` + `Retry-After`. Per-IP buckets (trusted client IP) are only a high ceiling, so 300
  actors behind one campus NAT are each served within their own budget.
- **Slow bodies (T11-R2):** the body is read before a slot is taken, within `BODY_DEADLINE`, else `408`.
- **Upload bodies (T16 P1, REQ-68):** the `upload` class takes its own slot first, then reads the body within
  `UPLOAD_BODY_DEADLINE`; at its cap it sheds with `503` at once.
- **Shape:** every answer here is the canonical problem.

Caps and buckets are per process, and bucket memory is bounded (least recently used dropped).
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import math
import re
import time
from collections import OrderedDict
from dataclasses import dataclass

from starlette.datastructures import Headers

from . import builds, fence
from .client_ip import from_headers

PROBLEM = b"application/problem+json"
ACCESS_COOKIE = "tribe_at"


@dataclass
class Budget:
    body: int          # bytes
    deadline: float    # seconds
    cap: int           # concurrent requests in this process
    actor_rate: float  # tokens per second per actor
    actor_burst: int
    ip_rate: float     # the high per-IP ceiling
    ip_burst: int


CLASSES: dict[str, Budget] = {
    "priority": Budget(16 * 1024, 10.0, 64, 1.0, 30, 100.0, 6000),
    "protected": Budget(64 * 1024, 10.0, 64, 20.0, 300, 200.0, 12000),
    "public": Budget(64 * 1024, 30.0, 128, 20.0, 300, 200.0, 12000),
    # T16 P1 (REQ-68): upload bodies. 5 MiB (the largest purpose cap); the body has UPLOAD_BODY_DEADLINE, sized for
    # 5 MiB on a slow mobile link (about 50 KB/s), and the rest of the class deadline covers encrypt + put retries.
    # Its own small pool, taken before the body is read (SLOT_FIRST), so slow uploads are bounded and never hold a
    # `priority` or `protected` slot.
    "upload": Budget(5 * 1024 * 1024, 200.0, 8, 0.5, 20, 20.0, 600),
    # T19 P1 (REQ-127, D-72): safety reports. Its own small pool, so a report flood never takes a `priority` or
    # `protected` slot (Q-10). The 20/hour and 60/day report limits are the safety module's own (REQ-124).
    "safety": Budget(16 * 1024, 10.0, 16, 5.0, 60, 20.0, 600),
    # T16 P2 (REQ-71): media reads. No body; its own pool, so a media surge sheds here and never takes the
    # `priority` (sign-in) or `protected` (text) slots.
    "media": Budget(16 * 1024, 30.0, 16, 10.0, 120, 100.0, 6000),
}
SLOT_FIRST = frozenset({"upload"})
UPLOAD_BODY_DEADLINE = 120.0
_PATTERNS: list[tuple[re.Pattern, str]] = []
_IN_FLIGHT = {k: 0 for k in CLASSES}
_BUCKETS: OrderedDict[str, tuple[float, float]] = OrderedDict()
MAX_BUCKETS = 50_000


def register(path_prefix: str, cls: str, exact: bool = False) -> None:
    assert cls in CLASSES, cls
    _PATTERNS.append((re.compile("^" + re.escape(path_prefix) + ("$" if exact else r"(/|$)")), cls))


_GATES: list[tuple[str, object]] = []


def register_gate(path_prefix: str, fn) -> None:
    """T16 P5 (REQ-78): `fn(method, path) -> (status, code, title, retry_after) | None`, sync and in-memory, checked
    before any pool slot is taken (the storage circuit breaker fails fast here)."""
    _GATES.append((path_prefix, fn))


def classify(path: str) -> str:
    return next((cls for p, cls in _PATTERNS if p.match(path)), "public")


def reset() -> None:
    """Tests: forget buckets and in-flight counts."""
    _BUCKETS.clear()
    for k in _IN_FLIGHT:
        _IN_FLIGHT[k] = 0


def _take(key: str, rate: float, burst: int, now: float) -> float:
    """Token bucket. 0 if allowed, else seconds until a token is back."""
    tokens, at = _BUCKETS.pop(key, (float(burst), now))
    tokens = min(float(burst), tokens + (now - at) * rate)
    if tokens >= 1:
        _BUCKETS[key] = (tokens - 1, now)
        wait = 0.0
    else:
        _BUCKETS[key] = (tokens, now)
        wait = (1 - tokens) / rate
    while len(_BUCKETS) > MAX_BUCKETS:
        _BUCKETS.popitem(last=False)
    return wait


def _actor(headers: Headers) -> str | None:
    auth = headers.get("authorization", "")
    token = auth[7:].strip() if auth[:7].lower() == "bearer " else None
    if not token:
        for part in headers.get("cookie", "").split(";"):
            name, _, value = part.strip().partition("=")
            if name == ACCESS_COOKIE and value:
                token = value
    return hashlib.sha256(token.encode()).hexdigest()[:32] if token else None


def _problem(status: int, code: str, title: str, retry_after: float | None = None):
    body = json.dumps({"type": "about:blank", "title": title, "status": status, "code": code}).encode()
    headers = [(b"content-type", PROBLEM), (b"cache-control", b"no-store"), (b"content-length", str(len(body)).encode())]
    if retry_after is not None:
        headers.append((b"retry-after", str(max(1, math.ceil(retry_after))).encode()))

    async def app(scope, receive, send):
        await send({"type": "http.response.start", "status": status, "headers": headers})
        await send({"type": "http.response.body", "body": body})
    return app


BUSY = "We're busy right now. Try again in a moment."
BODY_DEADLINE = 5.0  # seconds to receive a body (T11-R2); the handler gets what is left of the class deadline


def _with_headers(send, extra: list[tuple[bytes, bytes]]):
    async def wrapped(m):
        if m["type"] == "http.response.start":
            m = {**m, "headers": [*m.get("headers", []), *extra]}
        await send(m)
    return wrapped


class BudgetMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        path = scope.get("path", "")
        if scope["type"] != "http" or not (path == "/api" or path.startswith("/api/")) or scope["method"] == "OPTIONS":
            return await self.app(scope, receive, send)
        headers = Headers(scope=scope)
        pol = builds.policy(scope, headers)  # Tribe 12 CS-160: 426 for a blocked build's writes, headers if deprecated
        if pol and pol[0] == "refuse":
            return await pol[1](scope, receive, send)
        if pol:
            send = _with_headers(send, pol[1])
        cls = classify(path)
        b = CLASSES[cls]
        now = time.monotonic()
        actor = _actor(headers)
        ip = from_headers(headers.get("x-forwarded-for"), scope["client"][0] if scope.get("client") else None)
        fenced = await fence.check(scope, headers, lambda k, r, n: _take(k, r, n, time.monotonic()), actor or ip)
        if fenced is not None:  # Tribe 12 CS-162: a fenced route, unless an emergency caller within its own quota
            return await fenced(scope, receive, send)
        wait = _take(f"ip:{cls}:{ip}", b.ip_rate, b.ip_burst, now)
        if not wait and actor:
            wait = _take(f"actor:{cls}:{actor}", b.actor_rate, b.actor_burst, now)
        if wait:
            return await _problem(429, "rate_limited", "Too many requests. Try again in a moment.", wait)(
                scope, receive, send)
        length = headers.get("content-length")
        if length is not None and length.isdigit() and int(length) > b.body:
            return await _problem(413, "body_too_large", "This request is too large.")(scope, receive, send)
        for prefix, gate in _GATES:
            if path.startswith(prefix) and (shut := gate(scope["method"], path)):
                return await _problem(*shut)(scope, receive, send)
        if cls in SLOT_FIRST:  # T16 P1 (REQ-68): its own pool bounds how many bodies are in flight at all
            if _IN_FLIGHT[cls] >= b.cap:
                return await _problem(503, "overloaded", BUSY, 1)(scope, receive, send)
            _IN_FLIGHT[cls] += 1
            try:
                return await self._admit(scope, receive, send, cls, b, UPLOAD_BODY_DEADLINE, holding=True)
            finally:
                _IN_FLIGHT[cls] -= 1
        return await self._admit(scope, receive, send, cls, b, BODY_DEADLINE, holding=False)

    async def _admit(self, scope, receive, send, cls: str, b: Budget, body_deadline: float, holding: bool):
        began = time.monotonic()
        try:  # T11-R2: the body is read under its own deadline and before a slot is taken, so a slow body holds none
            chunks = await asyncio.wait_for(self._body(scope, receive), min(body_deadline, b.deadline))
        except _TooLarge:
            return await _problem(413, "body_too_large", "This request is too large.")(scope, receive, send)
        except asyncio.TimeoutError:
            return await _problem(408, "request_timeout", "This request took too long to arrive. Try again.")(
                scope, receive, send)
        if chunks is None:  # the client went away
            return
        if holding:
            return await self._run(scope, receive, send, chunks, max(0.1, b.deadline - (time.monotonic() - began)))
        if _IN_FLIGHT[cls] >= b.cap:
            return await _problem(503, "overloaded", BUSY, 1)(scope, receive, send)
        _IN_FLIGHT[cls] += 1
        try:
            await self._run(scope, receive, send, chunks, max(0.1, b.deadline - (time.monotonic() - began)))
        finally:
            _IN_FLIGHT[cls] -= 1

    @staticmethod
    async def _body(scope, receive) -> list[bytes] | None:
        b = CLASSES[classify(scope["path"])]
        chunks, size, more = [], 0, scope["method"] not in ("GET", "HEAD")
        while more:  # up to the limit: no handler ever sees an oversized body
            m = await receive()
            if m["type"] == "http.disconnect":
                return None
            chunks.append(m.get("body", b""))
            size += len(chunks[-1])
            if size > b.body:
                raise _TooLarge
            more = m.get("more_body", False)
        return chunks

    async def _run(self, scope, receive, send, chunks: list[bytes], deadline: float):
        replayed = not chunks

        async def replay():
            nonlocal replayed
            if replayed:
                return await receive()
            replayed = True
            return {"type": "http.request", "body": b"".join(chunks), "more_body": False}

        started = False

        async def tracking_send(m):
            nonlocal started
            started = started or m["type"] == "http.response.start"
            await send(m)

        try:
            await asyncio.wait_for(self.app(scope, replay, tracking_send), deadline)
        except asyncio.TimeoutError:
            if not started:
                await _problem(504, "deadline_exceeded", "This took too long. Try again in a moment.")(
                    scope, receive, send)


class _TooLarge(Exception):
    pass
