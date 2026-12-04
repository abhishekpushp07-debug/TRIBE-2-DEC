"""CS-159 (REQ-16) · the one trusted client-IP function.

The platform's ingress appends the address it saw as the right-most `X-Forwarded-For` entry. Entries to its left
are client-supplied and ignored. With `TRUSTED_PROXIES` proxies in front, the client is the N-th hop from the right.
No header (in-process tests, direct calls): the socket peer.
"""
from __future__ import annotations

TRUSTED_PROXIES = 1


def from_headers(xff: str | None, peer: str | None) -> str:
    hops = [h.strip() for h in (xff or "").split(",") if h.strip()]
    return hops[-TRUSTED_PROXIES] if len(hops) >= TRUSTED_PROXIES else (peer or "unknown")


def client_ip(request) -> str:
    """For a Starlette `Request` (or `WebSocket`)."""
    return from_headers(request.headers.get("x-forwarded-for"), request.client.host if request.client else None)
