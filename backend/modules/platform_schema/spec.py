"""Migration declarations (Tribe 10 P1, CS-151, REQ-1..REQ-4; D-39 §1).

A module declares its migrations in `modules/<module>/migrations.py`:
- `MIGRATIONS`: a tuple of `Migration`, in order, with IDs `<module>.<NNNN>_<slug>`.
- `FIELDS`: the known shape of each owned collection, `{collection: {field: type}}`.
- `CURRENT`: the current `schema_v` of each owned collection. A missing `schema_v` is read as 0.
- `read(collection, doc)`: the one read adapter per owned collection (REQ-3).
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

KINDS = ("expand", "backfill", "index", "contract")
STATES = ("planned", "running", "paused", "completed", "failed", "blocked")
TYPES = ("string", "int", "bool", "date", "object", "array")
ID = re.compile(r"^([a-z][a-z0-9_]*)\.(\d{4})_([a-z][a-z0-9_]*)$")


@dataclass(frozen=True)
class Field:
    name: str
    type: str
    default: Any = None


@dataclass(frozen=True)
class Index:
    keys: tuple[tuple[str, int], ...]
    options: dict = field(default_factory=dict)  # unique, partialFilterExpression, expireAfterSeconds, name


@dataclass(frozen=True)
class Migration:
    id: str
    kind: str
    collection: str
    description: str
    v_from: int = 0
    v_to: int = 0
    adds: tuple[Field, ...] = ()
    # Declared only so the registry can refuse them in an expand (REQ-4); a contract names what it removes.
    removes: tuple[str, ...] = ()
    renames: tuple[tuple[str, str], ...] = ()
    retypes: tuple[Field, ...] = ()
    index: Index | None = None
    # index: an older index this one replaces. It is dropped only after the new build is verified, in the same record.
    replaces: str = ""
    baseline: bool = False  # an index created at app start: adopted into the ledger, never built here (REQ-7)
    # backfill (REQ-8): update-pipeline stages computed from the current document, the window size, and the probe
    # latency budget that pauses the run by itself (REQ-12)
    compute: tuple[dict, ...] = ()
    window: int = 500
    budget_ms: float = 100.0
    # index (REQ-14): the target query whose plan is recorded before and after. "$hot" in the filter is replaced by
    # the value of `hot` that has the most documents (the busiest account), so the plan is measured where it matters.
    probe: dict | None = None
    # contract (REQ-21): how long the archived values are kept (0 = no archive declared, so the contract is refused)
    retention_days: int = 0

    @property
    def owner(self) -> str:
        return self.id.split(".", 1)[0]


def upgrade(doc: dict | None, steps: dict, current: int) -> dict | None:
    """The read-adapter core (REQ-3): lift an older document to the current shape in memory; never writes."""
    if doc is None:
        return None
    out, v = dict(doc), doc.get("schema_v") or 0
    while v < current:
        out = steps[v](out)
        v += 1
    out["schema_v"] = max(v, current)
    return out
