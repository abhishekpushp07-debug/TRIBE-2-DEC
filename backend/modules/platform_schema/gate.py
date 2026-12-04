"""The flag gate (Tribe 10 P1, REQ-6, REQ-16).

A feature whose registry entry names `requires_migrations` can be turned ON in an environment only when each of those
migrations is `completed` in that environment's ledger. Turning a flag off, emergency-off and emergency-clear are
never blocked. Every write path that can turn a flag on goes through `platform_flags.cli.set_rule`.
"""
from __future__ import annotations

from modules.platform_flags.registry import BY_KEY

from .ledger import COLL


def unmet(db, key: str) -> list[str]:
    """IDs this key requires that are not completed in `db` (a synchronous pymongo database)."""
    need = BY_KEY[key].requires_migrations if key in BY_KEY else ()
    if not need:
        return []
    done = {r["_id"] for r in db[COLL].find({"_id": {"$in": list(need)}, "state": "completed"}, {"_id": 1})}
    return [m for m in need if m not in done]
