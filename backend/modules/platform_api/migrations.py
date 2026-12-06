"""Baseline record for the `api_idempotency` TTL index, created at app start by the identity router's startup
(Tribe 11, CS-157 REQ-1). Adopted only, never rebuilt (Tribe 10, REQ-7)."""
from __future__ import annotations

from modules.platform_schema.spec import Index, Migration, upgrade

CURRENT = {"api_idempotency": 0}


def read(collection: str, doc: dict | None) -> dict | None:
    return upgrade(doc, {}, CURRENT[collection])


MIGRATIONS = (
    Migration(id="platform_api.0001_baseline_idempotency_ttl", kind="index", collection="api_idempotency",
              baseline=True, description="adopt the app-start TTL index api_idempotency.expires_at (24 h records)",
              index=Index(keys=(("expires_at", 1),), options={"expireAfterSeconds": 0})),
)
