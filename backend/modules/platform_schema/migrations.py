"""Baseline records for the template's `status_checks` indexes, created at app start by `server.ensure_indexes`
(Tribe 10, REQ-7). `server.py` is not a module, so the schema platform holds them. Adopted only, never rebuilt.
"""
from __future__ import annotations

from .spec import Index, Migration, upgrade

CURRENT = {"status_checks": 0}


def read(collection: str, doc: dict | None) -> dict | None:
    return upgrade(doc, {}, CURRENT[collection])


MIGRATIONS = (
    Migration(id="platform_schema.0001_baseline_status_checks_id", kind="index", collection="status_checks",
              baseline=True, description="adopt the app-start unique index status_checks.id",
              index=Index(keys=(("id", 1),), options={"unique": True})),
    Migration(id="platform_schema.0002_baseline_status_checks_timestamp", kind="index", collection="status_checks",
              baseline=True, description="adopt the app-start index status_checks.timestamp (descending)",
              index=Index(keys=(("timestamp", -1),))),
)
