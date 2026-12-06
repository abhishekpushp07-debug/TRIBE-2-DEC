"""P4 storage probes against Emergent Object Storage (the platform's required upload store).

Facts from the integration playbook (reported): the service authenticates with EMERGENT_LLM_KEY -> /init ->
X-Storage-Key; there are no presigned URLs and no delete API. Live probes here never write: without a key
nothing can be written, and a write could never be deleted (REQ-3), so only refusals are exercised.
URLs and keys are never recorded.
"""
from __future__ import annotations

import os
from pathlib import Path

import httpx
from dotenv import dotenv_values

from .common import BLOCKED, OBSERVED, STORAGE_PREFIX, capability, run_suffix

BACKEND = Path(__file__).resolve().parents[2]
KEY_NAME = "EMERGENT_LLM_KEY"
PROXY_NAME = "INTEGRATION_PROXY_URL"
PROXY_FALLBACK = ("backend-proxied reads only: the API checks the actor and a DB file record (is_deleted) on every "
                  "read and streams bytes; short-lived app-issued grant tokens instead of presigned URLs "
                  "(decision 0006)")


def storage_url() -> str | None:
    """Storage base from the platform-injected proxy name; no hardcoded fallback (config fails fast)."""
    base = (os.environ.get(PROXY_NAME) or "").strip()
    return base.rstrip("/") + "/objstore/api/v1/storage" if base else None


async def run_storage_probe(ctx) -> str:
    env_file = dotenv_values(BACKEND / ".env")
    key_present = bool(env_file.get(KEY_NAME) or os.environ.get(KEY_NAME))
    tigris = {k: ("set" if env_file.get(k) else "empty") for k in env_file if k.startswith("TIGRIS_")}
    path = f"{STORAGE_PREFIX}{run_suffix(ctx.run_id)}/never-written.txt"
    url = storage_url()
    if url is None:
        init = anon = bogus = f"not probed ({PROXY_NAME} missing)"
    else:
        async with httpx.AsyncClient(timeout=15) as c:
            try:
                init = (await c.post(url + "/init", json={})).status_code
                anon = (await c.get(f"{url}/objects/{path}")).status_code
                bogus = (await c.get(f"{url}/objects/{path}",
                                     headers={"X-Storage-Key": "tribe-probe-not-a-key"})).status_code
            except httpx.HTTPError as e:
                init = anon = bogus = f"unreachable ({type(e).__name__})"
    missing = [n for n, ok in ((KEY_NAME, key_present), (PROXY_NAME, url is not None)) if not ok]
    facts = {"key_present": key_present, "missing_names": missing,
             "proxy_url_set": bool(os.environ.get(PROXY_NAME)), "init_without_key": init,
             "anonymous_read": anon, "bogus_key_read": bogus, "objects_written": 0, "tigris_config": tigris}
    ctx.extra["storage_probe"] = facts
    # Denied = no bytes served (any non-2xx). Exact codes are recorded; the playbook documents 404 for an
    # unknown storage key, so anything else is noted as a deviation.
    denied = all(isinstance(x, int) and not 200 <= x < 300 for x in (anon, bogus))
    facts["bogus_key_matches_playbook"] = bogus == 404
    capability(ctx, "U-07", "anonymous read denied (Emergent Object Storage)", OBSERVED if denied else BLOCKED,
               f"no storage key -> HTTP {anon}; unknown storage key -> HTTP {bogus}; unauthenticated init -> HTTP {init}",
               fallback="" if denied else PROXY_FALLBACK, facts=facts)
    capability(ctx, "U-07", "private write (Emergent Object Storage)", BLOCKED,
               f"{KEY_NAME} is absent from backend/.env and from the backend process environment" if not key_present
               else "key present, but a write could not be deleted (no delete API), so it is not exercised",
               fallback=f"owner approves adding {KEY_NAME} to backend config in a storage pocket (Tribe 16); "
                        "then re-run this probe with one 1-byte object (decision 0006)")
    capability(ctx, "U-07", "time-limited read grants (presigned URLs)", BLOCKED,
               "reported by the integration playbook: no presigned URLs; all access goes through the backend",
               fallback=PROXY_FALLBACK)
    capability(ctx, "U-07", "read denied after delete; time to denial", BLOCKED,
               "reported by the integration playbook: no delete API (soft-delete in the database only)",
               fallback="soft-delete flag checked by the proxy on every read: denial at the next request (0 s); "
                        "bytes are retained, so retention and erasure need a provider deletion path (decision 0006)")
    capability(ctx, "U-07", "TIGRIS_* client in server.py", OBSERVED,
               f"unused baseline config: {tigris}; no route uses the client; left untouched")
    assert denied, f"anonymous storage reads were not denied ({anon}, {bogus})"
    return f"anonymous read {anon}, bogus key {bogus}; write/grants/delete Blocked ({KEY_NAME} missing); 0 objects written"
