"""The object-store seam (Tribe 16 P1). Routes call `current()`, which is the Emergent provider unless a test
installed the fake with `use()`.

- **Emergent** (`docs/storage/emergent-object-storage.md`): async httpx; the session storage key from `/init` is
  minted once per process and kept in memory only. A put is one PUT with a known length (no multipart, P0).
- **Errors:** `Transient` (timeouts, connect errors, 5xx: retried by the caller with a new path) or `Refused`
  (anything else). A 503 may also mean a stale storage key (P0), so the key is minted again before the next try.
- **Fake:** in-memory, with injectable failures and latency, for bulk and load runs (D-56: no bulk real writes).
"""
from __future__ import annotations

import asyncio
import os

import httpx

from . import client as sync_client


class Transient(Exception):
    pass


class Refused(Exception):
    pass


class Emergent:
    name = "emergent"

    def __init__(self) -> None:
        self._key: str | None = None
        self._lock = asyncio.Lock()
        self._http: httpx.AsyncClient | None = None

    def _client(self) -> httpx.AsyncClient:
        if self._http is None:
            self._http = httpx.AsyncClient(timeout=httpx.Timeout(20.0, connect=5.0))
        return self._http

    async def _storage_key(self) -> str:
        async with self._lock:
            if self._key is None:
                try:
                    r = await self._client().post(f"{sync_client.base_url()}/init",
                                                  json={"emergent_key": os.environ["EMERGENT_LLM_KEY"]})
                except httpx.HTTPError as e:
                    raise Transient(type(e).__name__) from None
                if r.status_code != 200:
                    raise (Transient if r.status_code >= 500 else Refused)(f"init {r.status_code}")
                self._key = r.json()["storage_key"]
            return self._key

    async def _call(self, method: str, path: str, **kw) -> httpx.Response:
        again = kw.pop("_again", False)
        key = await self._storage_key()
        try:
            r = await self._client().request(method, f"{sync_client.base_url()}/objects/{path}",
                                             headers={"X-Storage-Key": key, **kw.pop("headers", {})}, **kw)
        except httpx.HTTPError as e:  # ConnectTimeout is expected (P0: about 2% under 8 writers)
            raise Transient(type(e).__name__) from None
        if r.status_code == 503 and not again:
            self._key = None  # P0: a bad or stale storage key answers 503 too: re-mint once before it counts
            return await self._call(method, path, _again=True, **kw)
        if r.status_code >= 500:
            raise Transient(f"{method} {r.status_code}")
        return r

    async def health(self) -> bool:
        """P0: `/init` is the health check (a 503 from objects is not proof of an outage)."""
        self._key = None
        try:
            await self._storage_key()
            return True
        except (Transient, Refused):
            return False

    async def put(self, path: str, data: bytes, content_type: str) -> None:
        r = await self._call("PUT", path, content=data, headers={"Content-Type": content_type})
        if r.status_code != 200:
            raise Refused(f"put {r.status_code}")

    async def get(self, path: str) -> bytes:
        r = await self._call("GET", path)
        if r.status_code != 200:
            raise Refused(f"get {r.status_code}")
        return r.content


class Fake:
    """In-memory store. `fail_next` transient failures are raised first; `latency` seconds per call."""
    name = "fake"

    def __init__(self, fail_next: int = 0, latency: float = 0.0) -> None:
        self.objects: dict[str, tuple[bytes, str]] = {}
        self.puts: list[str] = []
        self.fail_next, self.latency = fail_next, latency
        self.mode: str | None = None  # P5 faults: "error", "timeout" (fails after 0.05 s) or "hang" (20 s)
        self.health_ok, self.calls = True, []  # self.calls: the monotonic time of every put/get

    async def health(self) -> bool:
        return self.health_ok and self.mode is None

    async def _fault(self) -> None:
        import time  # noqa: PLC0415
        self.calls.append(time.monotonic())
        if self.mode == "error":
            raise Transient("503")
        if self.mode == "timeout":
            await asyncio.sleep(0.05)
            raise Transient("ReadTimeout")
        if self.mode == "hang":
            await asyncio.sleep(20)

    async def put(self, path: str, data: bytes, content_type: str) -> None:
        self.puts.append(path)
        await self._fault()
        if self.latency:
            await asyncio.sleep(self.latency)
        if self.fail_next > 0:
            self.fail_next -= 1
            raise Transient("ConnectTimeout")
        self.objects[path] = (bytes(data), content_type)

    async def get(self, path: str) -> bytes:
        await self._fault()
        if self.latency:
            await asyncio.sleep(self.latency)
        if path not in self.objects:
            raise Refused("get 404")
        return self.objects[path][0]


_current: dict = {"p": None}


def current():
    if _current["p"] is None:
        _current["p"] = Emergent()
    return _current["p"]


def use(p) -> None:
    """Tests: install a provider (the fake, or a fresh Emergent bound to the running loop); None resets."""
    _current["p"] = p
