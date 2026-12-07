# Dependency approval: aiohttp (Python, shim only)

| Field | Value |
|---|---|
| Version | `3.14.5` (installed in `/root/.venv`) |
| Licence | Apache-2.0 AND MIT |
| Used by | `apps/shim/server.py` (copied to `backend/server.py`): the proxy hop to NestJS. P002 V measured the shim's local p95 at 154 ms with FastAPI + httpx and about 50 ms with plain ASGI + aiohttp at 50 concurrent. |
| Pinning | Not pinned directly: `backend/requirements.txt` is a frozen legacy file (only `server.py` may change). It arrives transitively through the legacy-pinned `emergentintegrations==0.2.2` (and `litellm`), measured with `pip show aiohttp`. |
| Exit path | `httpx==0.28.1` is pinned in the legacy requirements; the FastAPI + httpx version of the shim is in this phase's history (slower, same behaviour). The shim retires when the legacy backend program does. |
| Approved | P002, mobile_dev under E3 delegation, 2026-12-07 |
