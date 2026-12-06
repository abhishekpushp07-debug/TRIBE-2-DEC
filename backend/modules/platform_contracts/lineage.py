"""Producer/reader lineage and the direct-access gate (Tribe 15 P4, CS-220; REQ-46, REQ-47).

Everything here is generated from code: the P1 registry, the adapters, and a static AST scan of collection access
in each module under backend/modules (tests excluded). Nothing reads data values.
"""
from __future__ import annotations

import ast
import json
from functools import lru_cache
from pathlib import Path

MODULES = Path(__file__).resolve().parents[1]
ALLOWLIST = MODULES.parents[1] / "docs" / "contracts" / "direct_access_allowlist.json"

DB_NAMES = {"d", "db", "sdb", "flags_db", "sync_db"}
READ = {"find", "find_one", "count_documents", "estimated_document_count", "aggregate", "distinct", "watch",
        "list_indexes", "index_information"}
WRITE = {"insert_one", "insert_many", "update_one", "update_many", "replace_one", "delete_one", "delete_many",
         "find_one_and_update", "find_one_and_replace", "find_one_and_delete", "bulk_write", "create_index",
         "create_indexes", "drop_index", "drop", "rename"}
SHARED = {"platform_schema"}  # the schema ledger is shared platform infrastructure, read by every module's migrations


def _files(module: str):
    for p in sorted((MODULES / module).rglob("*.py")):
        if "tests" not in p.relative_to(MODULES).parts:
            yield p


def _str_value(v):
    if isinstance(v, ast.Constant) and isinstance(v.value, str):
        return v.value
    if isinstance(v, (ast.Tuple, ast.List)) and v.elts and all(
            isinstance(e, ast.Constant) and isinstance(e.value, str) for e in v.elts):
        return tuple(e.value for e in v.elts)
    return None


def _file_consts(p: Path) -> dict[str, object]:
    out: dict[str, object] = {}
    for n in ast.parse(p.read_text()).body:
        if not (isinstance(n, ast.Assign) and len(n.targets) == 1):
            continue
        t, v = n.targets[0], n.value
        if isinstance(t, ast.Name) and _str_value(v) is not None:
            out[t.id] = _str_value(v)
        elif isinstance(t, ast.Tuple) and isinstance(v, ast.Tuple) and len(t.elts) == len(v.elts):  # A, B = "x", "y"
            for a, b in zip(t.elts, v.elts):
                if isinstance(a, ast.Name) and isinstance(_str_value(b), str):
                    out[a.id] = _str_value(b)
    return out


def _constants(p: Path) -> dict[str, object]:
    """String constants visible in a file: its own, plus names imported (anywhere in it) from files under modules/."""
    out = {}
    for n in ast.walk(ast.parse(p.read_text())):
        if not isinstance(n, ast.ImportFrom):
            continue
        if n.level:  # from .restrictions import X
            base = p.parent
            for _ in range(n.level - 1):
                base = base.parent
            src = base / ((n.module or "").replace(".", "/") + ".py")
        elif (n.module or "").startswith("modules."):
            src = MODULES.parent / (n.module.replace(".", "/") + ".py")
        else:
            continue
        if src.exists():
            cs = _file_consts(src)
            out.update({a.asname or a.name: cs[a.name] for a in n.names if a.name in cs})
    out.update(_file_consts(p))
    return out


def module_names() -> list[str]:
    return sorted(p.name for p in MODULES.iterdir() if p.is_dir() and (p / "__init__.py").exists())


def _db_expr(n) -> bool:
    if isinstance(n, ast.Name):
        return n.id in DB_NAMES
    if isinstance(n, ast.Attribute) and n.attr in DB_NAMES:  # proj.d[...]
        return True
    if isinstance(n, ast.Call) and isinstance(n.func, ast.Name):
        return n.func.id in DB_NAMES  # db()
    return False


def _coll_names(node, consts, loops, kw=None) -> list[str]:
    """The collection names a collection expression can denote: d.x, d["x"], d[CONST], d[loop_var over CONST]."""
    if isinstance(node, ast.Attribute) and _db_expr(node.value) and not node.attr.startswith("_"):
        return [node.attr]
    if isinstance(node, ast.Subscript) and _db_expr(node.value):
        s = node.slice
        if isinstance(s, ast.Constant) and isinstance(s.value, str):
            return [s.value]
        if isinstance(s, ast.Name):
            v = consts.get(s.id, loops.get(s.id))
            if isinstance(v, str):
                return [v]
            if isinstance(v, tuple):
                return list(v)
        if isinstance(s, ast.Attribute) and kw:  # d[rep.source]: every source="..." given in this file
            return sorted(kw.get(s.attr, ()))
    return []


def _scan_file(p: Path) -> tuple[set, set]:
    consts = _constants(p)
    tree = ast.parse(p.read_text())
    loops = {}  # for src in SOURCES: d[src]
    for n in ast.walk(tree):
        if isinstance(n, (ast.For, ast.AsyncFor, ast.comprehension)) and isinstance(n.target, ast.Name) \
                and isinstance(n.iter, ast.Name) and isinstance(consts.get(n.iter.id), tuple):
            loops[n.target.id] = consts[n.iter.id]
    kw: dict[str, set] = {}
    for n in ast.walk(tree):
        if isinstance(n, ast.keyword) and n.arg and isinstance(n.value, ast.Constant) and isinstance(n.value.value, str):
            kw.setdefault(n.arg, set()).add(n.value.value)
    fields = {c.name: [f.target.id for f in c.body if isinstance(f, ast.AnnAssign) and isinstance(f.target, ast.Name)]
              for c in ast.walk(tree) if isinstance(c, ast.ClassDef)}
    for n in ast.walk(tree):  # Report("name", "events_dlq", ...): positional dataclass fields
        if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and fields.get(n.func.id):
            for name, a in zip(fields[n.func.id], n.args):
                v = a.value if isinstance(a, ast.Constant) else consts.get(a.id) if isinstance(a, ast.Name) else None
                if isinstance(v, str):
                    kw.setdefault(name, set()).add(v)
    reads, writes = set(), set()
    for n in ast.walk(tree):
        if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute):
            names = _coll_names(n.func.value, consts, loops, kw)
            if names:
                (reads if n.func.attr in READ else writes if n.func.attr in WRITE else set()).update(names)
    return reads, writes


@lru_cache(maxsize=1)
def _scan_cached() -> str:
    out = {}
    for m in module_names():
        r, w, files = set(), set(), {}
        for p in _files(m):
            a, b = _scan_file(p)
            r |= a
            w |= b
            for c in a | b:
                files.setdefault(c, []).append(str(p.relative_to(MODULES / m)))
        out[m] = {"reads": sorted(r), "writes": sorted(w), "files": files}
    return json.dumps(out)


def scan(fresh: bool = False) -> dict[str, dict[str, list[str]]]:
    if fresh:
        _scan_cached.cache_clear()
    return json.loads(_scan_cached())


def owners(s: dict | None = None) -> dict[str, str]:
    """A collection's owner is the module whose name prefix it carries, else the only module that writes it."""
    s = s or scan()
    prefixes = {m: m.removeprefix("platform_") + "_" for m in s}
    out = {}
    for c in sorted({c for a in s.values() for c in a["reads"] + a["writes"]}):
        if c in SHARED:
            continue
        by_prefix = [m for m, pre in prefixes.items() if c.startswith(pre)]
        writers = [m for m, a in s.items() if c in a["writes"]]
        if by_prefix:
            out[c] = by_prefix[0]
        elif len(writers) == 1:
            out[c] = writers[0]
        elif writers:
            out[c] = sorted(writers)[0]
    return out


def allowlist(path: Path | None = None) -> dict[str, dict]:
    """access -> {"reason", "files"}; an entry covers only the files it names."""
    doc = json.loads((path or ALLOWLIST).read_text())
    return {e["access"]: {"reason": e.get("reason", ""), "files": e.get("files", [])} for e in doc["entries"]}


def direct_access(s: dict | None = None, allowed: dict | None = None) -> list[dict]:
    """REQ-47: one finding per module touching another module's private collection, unless allowlisted with a reason."""
    s = s or scan()
    own = owners(s)
    allowed = allowlist() if allowed is None else allowed
    out = []
    for m, a in s.items():
        for c in sorted(set(a["reads"]) | set(a["writes"])):
            if c in own and own[c] != m:
                key = f"{m}->{c}"
                e = allowed.get(key) or {}
                extra = sorted(set(a["files"][c]) - set(e.get("files", []))) if e.get("reason", "").strip() \
                    else a["files"][c]
                if extra:
                    out.append({"code": f"direct_access:{key}", "module": m, "collection": c, "owner": own[c],
                                "files": extra})
    return out


def stale_allowlist(s: dict | None = None, allowed: dict | None = None) -> list[dict]:
    """An allowlist entry that no longer matches real access is reported, so the list cannot rot."""
    s = s or scan()
    own = owners(s)
    allowed = allowlist() if allowed is None else allowed
    live = {f"{m}->{c}": set(a["files"][c]) for m, a in s.items() for c in a["files"] if own.get(c, m) != m}
    return [{"code": f"allowlist_stale:{k}", "files": sorted(set(e["files"]) - live.get(k, set()))}
            for k, e in sorted(allowed.items()) if k not in live or set(e["files"]) - live[k]]


# ---- REQ-46: ops lineage ------------------------------------------------------------------------------------------

def consumer_modules(s: dict | None = None) -> dict[str, str]:
    """consumer name -> the module whose code declares it (a module-level CONSUMER constant), found by scanning."""
    out = {}
    for m in module_names():
        for p in _files(m):
            v = _file_consts(p).get("CONSUMER")
            if isinstance(v, str):
                out[v] = m
    return out


def release_manifest() -> dict:
    """The current release manifest id: from OPS_RELEASE_URL's /api/v1/release when set, else the local manifest
    (the same source /api/v1/release serves)."""
    import os
    url = os.environ.get("OPS_RELEASE_URL")
    if url:
        import httpx
        try:
            body = httpx.get(url.rstrip("/") + "/api/v1/release", timeout=5).json()
            return {"manifest_id": body.get("manifest_id"), "commit": body.get("commit"), "source": "api"}
        except Exception:  # noqa: BLE001 - fall back to the local manifest, and say so
            pass
    from modules.platform_release import info
    sv = info.serving()
    return {"manifest_id": sv["manifest_id"], "commit": sv["commit"], "source": "local"}


def report(type_: str | None = None, collection: str | None = None) -> dict:
    from . import adapters
    from .registry import REGISTRY
    s = scan()
    own = owners(s)
    cons = consumer_modules(s)
    allowed = allowlist()
    types = {}
    for t, c in sorted(REGISTRY.items()):
        if type_ and t != type_:
            continue
        types[t] = {
            "version": c.version, "producer": c.producer, "data_class": c.data_class,
            "old_versions": list(c.old_versions),
            "adapters": [f"v{x.from_v}->v{x.to_v}" for k, x in sorted(adapters.ADAPTERS.items()) if x.type == t],
            "consumers": {n: {"module": cons.get(n), "accepts": list(v)} for n, v in sorted(c.consumers.items())},
        }
    mods = set(s)
    if type_:
        mods = {c["producer"] for c in types.values()} | {x["module"] for c in types.values()
                                                          for x in c["consumers"].values()}
    colls = {}
    for c in sorted({c for a in s.values() for c in a["reads"] + a["writes"]}):
        if collection and c != collection:
            continue
        readers = sorted(m for m, a in s.items() if c in a["reads"])
        writers = sorted(m for m, a in s.items() if c in a["writes"])
        if type_ and not (set(readers) | set(writers)) & mods:
            continue
        cross = {m: allowed.get(f"{m}->{c}", {}).get("reason") for m in sorted(set(readers) | set(writers))
                 if own.get(c, m) != m}
        colls[c] = {"owner": own.get(c, "shared"), "readers": readers, "writers": writers,
                    **({"cross_module": cross} if cross else {})}
    if collection:
        mods = {m for c in colls.values() for m in c["readers"] + c["writers"]}
        types = {t: c for t, c in types.items()
                 if ({c["producer"]} | {x["module"] for x in c["consumers"].values()}) & mods}
    return {"release": release_manifest(),
            "event_types": types,
            "modules": {m: {"reads": s[m]["reads"], "writes": s[m]["writes"]} for m in sorted(mods) if m in s},
            "collections": colls}


def render(r: dict) -> str:
    rel = r["release"]
    lines = [f"release manifest: {rel['manifest_id']} (commit {rel['commit']}, {rel['source']})"]
    for t, c in r["event_types"].items():
        lines.append(f"event {t} v{c['version']} [{c['data_class']}] producer={c['producer']} "
                     f"adapters={','.join(c['adapters']) or '-'}")
        for n, x in c["consumers"].items():
            lines.append(f"  consumer {n} ({x['module']}) accepts {x['accepts']}")
    for m, a in r["modules"].items():
        lines.append(f"module {m}: reads {', '.join(a['reads']) or '-'}; writes {', '.join(a['writes']) or '-'}")
    for c, x in r["collections"].items():
        lines.append(f"collection {c}: owner {x['owner']}; readers {', '.join(x['readers']) or '-'}; "
                     f"writers {', '.join(x['writers']) or '-'}")
    return "\n".join(lines)
