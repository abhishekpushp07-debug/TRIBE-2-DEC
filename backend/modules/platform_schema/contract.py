"""The contraction gate (Tribe 10 P5, CS-156, REQ-21, REQ-22; D-39 §4).

A `contract` migration removes fields. It runs only through `contract()` (the `contract` command), never through
`run` or the startup runner. It is refused, and kept `blocked` with each missing proof named, unless all three hold:
1. **Zero usage:**
   - a static scan finds 0 references to the field in code;
   - the MongoDB profiler counts 0 reads or writes that name the field over the observation window;
   - `CONSUMERS` lists no consumer of it.
2. **Archive:** the migration declares a retention. The values are copied to `schema_archive` first, with that
   retention written on every record, and only then removed with a field-level `$unset`.
3. **Approval:** `docs/approvals/<migration id>.md` exists, names the migration, and is committed.

Once contracted, nothing reopens the data: the record is `completed`, `run` and `resume` never claim it, and a
release rollback runs old code that never re-creates a removed field. `restore()` is its own approved operation,
with its own approval file `docs/approvals/<migration id>.restore.md`.
"""
from __future__ import annotations

import asyncio
import json
import re
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path

from . import ledger
from .spec import Migration

REPO = Path(__file__).resolve().parents[3]
CODE_ROOTS = (REPO / "backend" / "modules", REPO / "backend" / "server.py")
ARCHIVE = "schema_archive"
# "<collection>.<field>": the consumers that still read it. A field with a listed consumer can't be contracted.
CONSUMERS: dict[str, tuple[str, ...]] = {}


def static_refs(field: str, roots=CODE_ROOTS, skip: tuple[str, ...] = ()) -> list[str]:
    """Code that names the field, as `path:line`. Tests, this platform's own files and `skip` are not consumers."""
    pat = re.compile(rf"\b{re.escape(field)}\b")
    hits = []
    for root in roots:
        root = Path(root)
        for p in ([root] if root.is_file() else sorted(root.rglob("*.py"))):
            rel = p.as_posix()
            if "/tests/" in rel or "/platform_schema/" in rel or any(s in rel for s in skip):
                continue
            hits += [f"{rel}:{i}" for i, line in enumerate(p.read_text().splitlines(), 1) if pat.search(line)]
    return hits


async def runtime_usage(d, collection: str, fields: tuple[str, ...], window_s: float) -> dict:
    """Profile every operation on the collection for `window_s` and count those that name a field."""
    prev = await d.command({"profile": -1})
    since = datetime.now(timezone.utc)
    await d.command({"profile": 2, "filter": {"ns": f"{d.name}.{collection}"}})
    try:
        await asyncio.sleep(window_s)
    finally:
        await d.command({"profile": prev["was"], "slowms": prev.get("slowms", 100), "filter": prev.get("filter", "unset")})
    seen, hits = 0, 0
    async for op in d["system.profile"].find({"ns": f"{d.name}.{collection}", "ts": {"$gte": since}}):
        seen += 1
        text = json.dumps(op.get("command", {}), default=str)
        hits += any(re.search(rf'"{re.escape(f)}(\.|")', text) for f in fields)
    return {"window_s": window_s, "operations_seen": seen, "reads_or_writes_naming_field": hits}


def approval(mid: str, suffix: str = "", root: Path = REPO) -> dict:
    p = root / "docs" / "approvals" / f"{mid}{suffix}.md"
    if not p.exists():
        return {"ok": False, "why": f"no approval record at docs/approvals/{p.name}"}
    if mid not in p.read_text():
        return {"ok": False, "why": f"docs/approvals/{p.name} does not name {mid}"}
    rel = p.relative_to(root).as_posix()
    tracked = subprocess.run(["git", "-C", str(root), "ls-files", "--error-unmatch", rel], capture_output=True).returncode == 0
    clean = subprocess.run(["git", "-C", str(root), "diff", "--quiet", "HEAD", "--", rel], capture_output=True).returncode == 0
    if not (tracked and clean):
        return {"ok": False, "why": f"docs/approvals/{p.name} is not committed"}
    return {"ok": True, "file": rel}


async def contract(d, m: Migration, window_s: float = 30.0, roots=CODE_ROOTS, approvals_root: Path = REPO) -> dict:
    attempt = await ledger.claim(d, m.id, ("planned", "blocked"))
    if attempt is None:  # completed (never reopened), or running
        return {"id": m.id, "state": (await ledger.get(d, m.id) or {}).get("state"), "refused": "not claimable"}
    refs = {f: static_refs(f, roots) for f in m.removes}
    consumers = {f: list(CONSUMERS.get(f"{m.collection}.{f}", ())) for f in m.removes}
    usage = await runtime_usage(d, m.collection, m.removes, window_s)
    appr = approval(m.id, root=approvals_root)
    from .registry import current_version  # T10-R1: no document may still be below the collection's target
    target = current_version(m.collection)
    below = await d[m.collection].count_documents(
        {"$or": [{"schema_v": {"$exists": False}}, {"schema_v": {"$lt": target}}]}) if target else 0
    missing = []
    if below:
        missing.append(f"zero usage: {below} documents below schema_v {target}")
    if any(refs.values()):
        missing.append(f"zero usage: code still references it ({sum(map(len, refs.values()))} places)")
    if usage["reads_or_writes_naming_field"]:
        missing.append(f"zero usage: {usage['reads_or_writes_naming_field']} runtime reads or writes in the window")
    if any(consumers.values()):
        missing.append(f"zero usage: listed consumers {consumers}")
    if not m.retention_days:
        missing.append("archive: no archive retention declared")
    if not appr["ok"]:
        missing.append(f"approval: {appr['why']}")
    proofs = {"below_target": {"schema_v": target, "documents": below}, "static_refs": refs, "runtime": usage, "consumers": consumers, "retention_days": m.retention_days,
              "approval": appr}
    if missing:
        await ledger.finish(d, m.id, attempt, "blocked", missing=missing, proofs=proofs)
        return {"id": m.id, "state": "blocked", "missing": missing}
    now = datetime.now(timezone.utc)
    keep_until = now + timedelta(days=m.retention_days)
    has = {"$or": [{f: {"$exists": True}} for f in m.removes]}
    archived = 0
    async for doc in d[m.collection].find(has, {f: 1 for f in m.removes}):
        r = await d[ARCHIVE].update_one({"_id": f"{m.id}:{doc['_id']}"}, {"$setOnInsert": {
            "migration": m.id, "collection": m.collection, "doc_id": doc["_id"],
            "values": {f: doc[f] for f in m.removes if f in doc}, "archived_at": now, "retain_until": keep_until,
            "retention": f"{m.retention_days} days; restoring is its own approved operation"}}, upsert=True)
        archived += 1 if r.upserted_id is not None else 0
    in_archive = await d[ARCHIVE].count_documents({"migration": m.id})
    if in_archive < await d[m.collection].count_documents(has):  # never remove what isn't archived
        await ledger.finish(d, m.id, attempt, "blocked", missing=["archive: copy incomplete"], proofs=proofs)
        return {"id": m.id, "state": "blocked", "missing": ["archive: copy incomplete"]}
    removed = (await d[m.collection].update_many(has, {"$unset": {f: "" for f in m.removes}})).modified_count
    left = await d[m.collection].count_documents(has)
    state = "completed" if left == 0 else "failed"
    await ledger.finish(d, m.id, attempt, state, proofs=proofs, archived=in_archive, removed=removed, left=left,
                        contracted=True, retain_until=keep_until)
    return {"id": m.id, "state": state, "archived": in_archive, "removed": removed, "left": left}


async def restore(d, m: Migration, approvals_root: Path = REPO) -> dict:
    """REQ-22: putting archived values back is its own operation, with its own committed approval."""
    appr = approval(m.id, ".restore", root=approvals_root)
    if not appr["ok"]:
        return {"id": m.id, "restored": 0, "refused": appr["why"]}
    n = 0
    async for a in d[ARCHIVE].find({"migration": m.id}):
        n += (await d[m.collection].update_one({"_id": a["doc_id"]}, {"$set": a["values"]})).modified_count
    return {"id": m.id, "restored": n, "approval": appr["file"]}
