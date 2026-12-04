"""Migration registry: discovery and the expand-only check (Tribe 10 P1, REQ-2, REQ-4, REQ-5).

Only the owning module declares its migrations, in `modules/<module>/migrations.py` (REQ-2). Each one is checked
before anything runs:
- the ID is `<module>.<NNNN>_<slug>`, the prefix is the declaring module, and numbers rise in declaration order;
- a collection belongs to exactly one module;
- an `expand` only adds fields: a remove, a rename or a type change is refused with its reason (REQ-4);
- the target `schema_v` never exceeds what the module's read adapter can read (REQ-3);
- the migrations file contains no whole-document replacement (REQ-5).
"""
from __future__ import annotations

import importlib
from pathlib import Path

from .spec import ID, KINDS, TYPES, Migration
from .static import scan

MODULES = Path(__file__).resolve().parents[1]


class SchemaRegistryError(RuntimeError):
    pass


def check(module: str, migrations: tuple[Migration, ...], fields: dict, current: dict, source: str = "") -> None:
    known = {c: dict(f) for c, f in fields.items()}
    last = 0
    for m in migrations:
        g = ID.match(m.id)
        if not g:
            raise SchemaRegistryError(f"{m.id!r}: the ID must be <module>.<NNNN>_<slug>")
        if g[1] != module:
            raise SchemaRegistryError(f"{m.id}: only module {g[1]!r} may declare it, not {module!r}")
        if int(g[2]) <= last:
            raise SchemaRegistryError(f"{m.id}: numbers must rise in declaration order")
        last = int(g[2])
        if m.kind not in KINDS:
            raise SchemaRegistryError(f"{m.id}: unknown kind {m.kind!r}")
        if m.collection not in current:
            raise SchemaRegistryError(f"{m.id}: {m.collection} has no read adapter in {module}")
        if not (0 <= m.v_from <= m.v_to <= current[m.collection]):
            raise SchemaRegistryError(f"{m.id}: schema_v {m.v_from}->{m.v_to} is beyond the read adapter "
                                      f"(current {current[m.collection]})")
        if (m.kind == "index") != (m.index is not None) or (m.baseline and m.kind != "index"):
            raise SchemaRegistryError(f"{m.id}: an index migration, and only one, names its index")
        if m.kind == "index" and not m.baseline and not (m.probe and m.index.options.get("name")):
            raise SchemaRegistryError(f"{m.id}: an index build names its index and the query it serves (probe)")
        if (m.kind == "backfill") != bool(m.compute) or (m.kind == "backfill" and not (m.v_from < m.v_to and m.window > 0)):
            raise SchemaRegistryError(f"{m.id}: a backfill, and only a backfill, computes stages from v_from to a higher v_to")
        if m.kind == "contract" and not m.removes:
            raise SchemaRegistryError(f"{m.id}: a contract names the fields it removes")
        if m.kind == "expand":
            if m.removes:
                raise SchemaRegistryError(f"{m.id}: an expand may only add fields; it removes {list(m.removes)}")
            if m.renames:
                raise SchemaRegistryError(f"{m.id}: an expand may only add fields; it renames {[list(r) for r in m.renames]}")
            if m.retypes:
                raise SchemaRegistryError(f"{m.id}: an expand may only add fields; it changes the type of "
                                          f"{[f.name for f in m.retypes]}")
            col = known.setdefault(m.collection, {})
            for f in m.adds:
                if f.type not in TYPES:
                    raise SchemaRegistryError(f"{m.id}: {f.name} has unknown type {f.type!r}")
                if col.get(f.name, f.type) != f.type:
                    raise SchemaRegistryError(f"{m.id}: an expand may only add fields; it changes the type of "
                                              f"{f.name} from {col[f.name]} to {f.type}")
                col[f.name] = f.type
    hits = scan(source) if source else []
    if hits:
        raise SchemaRegistryError(f"{module}/migrations.py: whole-document replacement at lines {[h[0] for h in hits]}")


def discover(root: Path = MODULES) -> tuple[Migration, ...]:
    """Every module's migrations, checked, in module then declaration order."""
    out: list[Migration] = []
    owner_of: dict[str, str] = {}
    for path in sorted(root.glob("*/migrations.py")):
        module = path.parent.name
        mod = importlib.import_module(f"modules.{module}.migrations")
        migs = tuple(mod.MIGRATIONS)
        check(module, migs, getattr(mod, "FIELDS", {}), dict(mod.CURRENT), path.read_text())
        for m in migs:
            if owner_of.setdefault(m.collection, module) != module:
                raise SchemaRegistryError(f"{m.id}: {m.collection} is owned by {owner_of[m.collection]}")
        out.extend(migs)
    return tuple(out)


def current_version(collection: str) -> int:
    """The schema_v the owning module's read adapter produces; 0 for a collection no module declares."""
    for path in sorted(MODULES.glob("*/migrations.py")):
        mod = importlib.import_module(f"modules.{path.parent.name}.migrations")
        if collection in mod.CURRENT:
            return mod.CURRENT[collection]
    return 0


def adapter(collection: str):
    """The owning module's read adapter for `collection` (REQ-3)."""
    for path in sorted(MODULES.glob("*/migrations.py")):
        mod = importlib.import_module(f"modules.{path.parent.name}.migrations")
        if collection in mod.CURRENT:
            return lambda doc: mod.read(collection, doc)
    raise KeyError(collection)
