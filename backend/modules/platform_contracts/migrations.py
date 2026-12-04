"""Tribe 15: the data-contracts module's own collections (schema_v 0).

- `contracts_export_manifests` (P2, REQ-41): one document per operator export. It records the report, the row
  count, the classes, the file's sha256, the operator, the reason, the exclusion counts and the timing. It never
  holds row contents.
"""
from __future__ import annotations

from modules.platform_schema.spec import Index, Migration, upgrade

COLLECTIONS = ("contracts_export_manifests",)
CURRENT = dict.fromkeys(COLLECTIONS, 0)
UPGRADES: dict[str, dict] = {c: {} for c in COLLECTIONS}

MIGRATIONS = (
    # P2: an operator's recent exports of one report (`ops export` prints the manifest; audits list them)
    Migration(id="platform_contracts.0001_index_export_manifests", kind="index",
              collection="contracts_export_manifests",
              description="an operator report's exports, newest first",
              index=Index(keys=(("report", 1), ("finished_at", -1)), options={"name": "report_finished"}),
              probe={"filter": {"report": "dlq_summary"}, "sort": {"finished_at": -1}, "limit": 20,
                     "projection": {"_id": 1, "sha256": 1}}),
)


def read(collection: str, doc: dict | None) -> dict | None:
    return upgrade(doc, UPGRADES[collection], CURRENT[collection])
