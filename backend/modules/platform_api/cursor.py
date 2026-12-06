"""CS-158 · the one list-cursor codec (Tribe 11, REQ-7-11).

`c1.<payload>.<mac>`: base64url JSON `{"v": 1, "r": route, "f": filter digest, "a": actor digest, "p": position,
"x": expiry}` and an HMAC-SHA256 over the payload, with a key derived from `IDENTITY_TOKEN_PEPPER`. Clients treat it as
opaque. `open_cursor` refuses (`InvalidCursor` -> `400 invalid_cursor`) anything malformed, re-signed, expired (15 min),
or minted for another actor, route or filter. The cursor only says *where* a page starts: the route still applies the
actor's own scope to every query (REQ-9), so even a valid cursor cannot widen a page.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time

from starlette.responses import JSONResponse

VERSION, PREFIX, TTL_S, MAX_LEN = 1, "c1.", 15 * 60, 1024


class InvalidCursor(ValueError):
    pass


def _key() -> bytes:
    return hmac.new(os.environ["IDENTITY_TOKEN_PEPPER"].encode(), b"api_cursor.v1", hashlib.sha256).digest()


def _b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).decode().rstrip("=")


def _unb64(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def _digest(value) -> str:
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()[:32]


def seal(route: str, actor: str, filters: dict, position: list, now: float | None = None) -> str:
    body = {"v": VERSION, "r": route, "f": _digest(filters), "a": _digest(["actor", actor]), "p": position,
            "x": int((now or time.time()) + TTL_S)}
    payload = _b64(json.dumps(body, separators=(",", ":")).encode())
    return f"{PREFIX}{payload}.{_b64(hmac.new(_key(), payload.encode(), hashlib.sha256).digest())}"


def open_cursor(token: str, route: str, actor: str, filters: dict, now: float | None = None) -> list:
    try:
        if len(token) > MAX_LEN or not token.startswith(PREFIX):
            raise InvalidCursor("shape")
        payload, mac = token[len(PREFIX):].split(".")
        if _b64(_unb64(payload)) != payload or _b64(_unb64(mac)) != mac:
            raise InvalidCursor("shape")  # one canonical spelling: no two strings name the same cursor
        want = hmac.new(_key(), payload.encode(), hashlib.sha256).digest()
        if not hmac.compare_digest(_unb64(mac), want):
            raise InvalidCursor("signature")
        body = json.loads(_unb64(payload))
        ok = (body["v"] == VERSION and body["r"] == route and body["f"] == _digest(filters)
              and hmac.compare_digest(body["a"], _digest(["actor", actor])) and isinstance(body["p"], list))
        if not ok:
            raise InvalidCursor("binding")
        if (now or time.time()) >= body["x"]:
            raise InvalidCursor("expired")
        return body["p"]
    except InvalidCursor:
        raise
    except Exception as e:  # noqa: BLE001 - any malformed cursor is the same refusal
        raise InvalidCursor("shape") from e


def invalid_cursor() -> JSONResponse:
    return JSONResponse({"type": "about:blank", "title": "That list link is no longer valid. Open the list again.",
                         "status": 400, "code": "invalid_cursor"}, status_code=400,
                        media_type="application/problem+json", headers={"Cache-Control": "no-store"})
