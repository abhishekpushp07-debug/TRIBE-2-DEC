"""Emergent Object Storage client (Tribe 16 P0, REQ-58): backend only, no route, no product behaviour.

The platform key (`EMERGENT_LLM_KEY`) and the session storage key from `/init` are read from the environment or held
in memory only; neither is ever printed, logged or written (`redact` scrubs both from any text kept as evidence).
Endpoints and status codes follow the integration playbook; `backend/storage_poc.py` proves what is supported.
"""
from __future__ import annotations

import os

import requests

APP_PREFIX = "tribe"  # every path starts with it (one bucket per account)
_state: dict = {"key": None}


def base_url() -> str:
    # `or`, not a default: the platform sets INTEGRATION_PROXY_URL to "" when it has no value
    base = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
    return base.rstrip("/") + "/objstore/api/v1/storage"


def init(force: bool = False, emergent_key: str | None = None) -> str:
    """Mint (once) the session-scoped storage key. `emergent_key` overrides the environment (bad-key proofs)."""
    if _state["key"] and not force and emergent_key is None:
        return _state["key"]
    r = requests.post(f"{base_url()}/init", json={"emergent_key": emergent_key or os.environ["EMERGENT_LLM_KEY"]},
                      timeout=30)
    r.raise_for_status()
    key = r.json()["storage_key"]
    if emergent_key is None:
        _state["key"] = key
    return key


def _check(path: str) -> str:
    if not path.startswith(f"{APP_PREFIX}/") or path.startswith("/") or ".." in path.split("/"):
        raise ValueError("refused: storage paths are relative and start with the app prefix")
    return path


def request(method: str, path: str, *, key: str | None = None, headers: dict | None = None, data=None,
            params: dict | None = None, timeout: float = 120, raw_url: str | None = None) -> requests.Response:
    """One call to `/objects/<path>` (or `raw_url` under the storage API for capability probes). Never raises on a
    status code: the caller reads `status_code`."""
    url = raw_url or f"{base_url()}/objects/{_check(path)}"
    h = {"X-Storage-Key": init() if key is None else key, **(headers or {})}
    return requests.request(method, url, headers=h, data=data, params=params, timeout=timeout)


def put(path: str, data: bytes, content_type: str, **kw) -> requests.Response:
    return request("PUT", path, headers={"Content-Type": content_type, **kw.pop("headers", {})}, data=data, **kw)


def get(path: str, **kw) -> requests.Response:
    return request("GET", path, **kw)


def redact(text: str) -> str:
    """Remove both keys from text that may be kept as evidence."""
    for secret in (os.environ.get("EMERGENT_LLM_KEY"), _state["key"]):
        if secret:
            text = text.replace(secret, "[redacted]")
    return text
