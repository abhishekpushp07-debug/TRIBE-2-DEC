"""Tribe 15: the data-contracts module's own collections (schema_v 0).

- `contracts_export_manifests` (P2, REQ-41): one document per operator export. It records the report, the row
  count, the classes, the file's sha256, the operator, the reason, the exclusion counts and the timing. It never
  holds row contents.
- `contracts_adoption` (P6, REQ-53): one document per actor and (type, version) with its first and last use.
- `contracts_versions` (P6, REQ-52): one document per deprecated or retired (type, version); keyed by `_id` only.
"""
from __future__ import annotations

from modules.platform_schema.spec import Index, Migration, upgrade

COLLECTIONS = ("contracts_export_manifests", "contracts_adoption")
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
    # P6 (REQ-53/54): who used a (type, version) since a date; `ops contract retire` and `adoption` read it
    Migration(id="platform_contracts.0002_index_adoption", kind="index", collection="contracts_adoption",
              description="the adoption report: users of a contract version, by last use",
              index=Index(keys=(("type", 1), ("version", 1), ("last_used_at", -1)), options={"name": "type_version_last"}),
              probe={"filter": {"type": "identity.account_locked", "version": 0}, "sort": {"last_used_at": -1},
                     "limit": 20, "projection": {"_id": 1, "actor": 1}}),
)


def read(collection: str, doc: dict | None) -> dict | None:
    return upgrade(doc, UPGRADES[collection], CURRENT[collection])
