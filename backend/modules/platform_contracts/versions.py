"""Contract version deprecation, adoption and retirement (Tribe 15 P6, CS-222; REQ-52..REQ-55).

- **Deprecate** (`ops contract deprecate --type T --version V [--window-days N]`): records a compatibility window of
  at least 14 days in `contracts_versions` (`<type>@v<V>`, state `deprecated`). The adapter stays; every action is
  audited on the document; `@` is refused.
- **Adoption** (`note`, `note_sync`; `ops contract adoption --type T`): for each actor (`consumer:<name>`,
  `replay:<run>`, `job:<name>`, `export:<report>`) the last time it used each (type, version). A process writes at
  most once per actor, version and minute: the minute is checked in memory first, so the hot path costs a dict
  lookup; the write itself is a `$max` upsert, so racing processes never move it back.
- **Retire** (`ops contract retire --type T --version V`): refused before the window ends; refused, naming every
  user, if any actor used the version since it was deprecated, or if an open outbox row or a pending owner event of
  that version still waits (Q-7). When it retires, an existing adapter path is kept (`mode: adapter`); without one,
  old events are held as `schema_refused` with the diagnosis `retired:<type>:v<V>` (`mode: held`), never dropped.
- **CI** (`gate.findings`): a version removed from the registry's `old_versions` needs an entry in the reviewed
  `docs/contracts/retirements.json` (copied from `ops contract retire`'s output); otherwise
  `removed_without_retirement`.
"""
from __future__ import annotations

import contextvars
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

VERSIONS, ADOPTION = "contracts_versions", "contracts_adoption"
MIN_WINDOW_DAYS = DEFAULT_WINDOW_DAYS = 14
RETIREMENTS = Path(__file__).resolve().parents[3] / "docs" / "contracts" / "retirements.json"
ACTOR = contextvars.ContextVar("contracts_actor", default=None)  # set by replay apply and scheduled jobs
_seen: dict[tuple, int] = {}  # (db, actor, type, version) -> the minute last written by this process


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def _key(type_: str, version: int) -> str:
    return f"{type_}@v{version}"


def _minute(t: datetime) -> int:
    return int(t.timestamp() // 60)


def _doc(actor: str, type_: str, version: int, now: datetime):
    kind = actor.split(":", 1)[0]
    return ({"_id": f"{actor}|{type_}|v{version}"},
            {"$max": {"last_used_at": now}, "$setOnInsert": {"actor": actor, "kind": kind, "type": type_,
                                                             "version": version, "first_used_at": now}})


def _due(dbname: str, actor: str, type_: str, version: int, now: datetime) -> bool:
    k, m = (dbname, actor, type_, version), _minute(now)
    if _seen.get(k) == m:
        return False
    _seen[k] = m
    return True


async def note(d, actor: str, type_: str | None, version: int | None) -> None:
    """Record a use (async). `ACTOR` (a replay run, a job) takes precedence over the caller's own name."""
    if not isinstance(type_, str) or not isinstance(version, int):
        return
    actor, now = ACTOR.get() or actor, _now()
    if _due(d.name, actor, type_, version, now):
        await d[ADOPTION].update_one(*_doc(actor, type_, version, now), upsert=True)


def note_sync(db, actor: str, type_: str | None, version: int | None) -> None:
    if not isinstance(type_, str) or not isinstance(version, int):
        return
    actor, now = ACTOR.get() or actor, _now()
    if _due(db.name, actor, type_, version, now):
        db[ADOPTION].update_one(*_doc(actor, type_, version, now), upsert=True)


def _check(operator: str, reason: str) -> None:
    from modules.platform_events.restrictions import check_operator  # noqa: PLC0415
    check_operator(operator, reason)


def _known(type_: str, version: int) -> None:
    from .registry import REGISTRY  # noqa: PLC0415
    c = REGISTRY.get(type_)
    if c is None or (version != c.version and version not in c.old_versions):
        raise SystemExit("refused: unknown type or version")
    if version == c.version:
        raise SystemExit("refused: the current version cannot be deprecated; ship a newer version first")


def _audit(action: str, operator: str, reason: str, now: datetime, **extra) -> dict:
    return {"$push": {"audit": {"$each": [{"action": action, "by": operator, "reason": reason, "at": now, **extra}],
                                "$slice": -50}}}


def deprecate(db, type_: str, version: int, operator: str, reason: str, window_days: int = DEFAULT_WINDOW_DAYS,
              now: datetime | None = None) -> dict:
    _check(operator, reason)
    _known(type_, version)
    if window_days < MIN_WINDOW_DAYS:
        raise SystemExit(f"refused: --window-days must be at least {MIN_WINDOW_DAYS}")
    now = now or _now()
    cur = db[VERSIONS].find_one({"_id": _key(type_, version)})
    if cur and cur["state"] == "retired":
        raise SystemExit("refused: already retired")
    ends = now + timedelta(days=window_days)
    if cur and cur["state"] == "deprecated":  # a window is only ever extended, never shortened
        ends = max(_utc(cur["window_ends"]), ends)
    from .adapters import ADAPTERS  # noqa: PLC0415
    upd = {"$set": {"type": type_, "version": version, "state": "deprecated", "window_days": window_days,
                    "window_ends": ends, "adapter_kept": (type_, version) in ADAPTERS},
           "$setOnInsert": {"deprecated_at": now}, **_audit("deprecate", operator, reason, now, window_days=window_days)}
    db[VERSIONS].update_one({"_id": _key(type_, version)}, upd, upsert=True)
    return _public(db[VERSIONS].find_one({"_id": _key(type_, version)}))


def _public(doc: dict | None) -> dict | None:
    if doc is None:
        return None
    return {k: doc[k] for k in ("_id", "type", "version", "state", "deprecated_at", "window_days", "window_ends",
                                "adapter_kept", "retired_at", "mode", "retirement_id") if k in doc}


def adoption(db, type_: str) -> dict:
    rows = sorted(({k: r[k] for k in ("actor", "kind", "version", "first_used_at", "last_used_at")}
                   for r in db[ADOPTION].find({"type": type_})), key=lambda r: (r["version"], r["actor"]))
    return {"type": type_, "versions": [_public(v) for v in db[VERSIONS].find({"type": type_}).sort("version", 1)],
            "adoption": rows}


def users(db, type_: str, version: int, since: datetime) -> list[str]:
    """Who still uses (type, version) since `since`: actors from the adoption report, plus open outbox rows and
    pending owner events of that version (work that some consumer will still run)."""
    from modules.platform_events.relay import waiting_for_version  # noqa: PLC0415 - platform_events owns these
    out = sorted(r["actor"] for r in db[ADOPTION].find({"type": type_, "version": version,
                                                        "last_used_at": {"$gte": since}}, {"actor": 1}))
    return out + waiting_for_version(db, type_, version)


def retire(db, type_: str, version: int, operator: str, reason: str, now: datetime | None = None) -> dict:
    _check(operator, reason)
    now = now or _now()
    cur = db[VERSIONS].find_one({"_id": _key(type_, version)})
    if cur is None or cur["state"] != "deprecated":
        return {"refused": "not_deprecated" if cur is None else cur["state"]}
    if now < _utc(cur["window_ends"]):
        db[VERSIONS].update_one({"_id": cur["_id"]}, _audit("retire_refused", operator, reason, now,
                                                            why="window_open"))
        return {"refused": "window_open", "window_ends": cur["window_ends"]}
    who = users(db, type_, version, _utc(cur["deprecated_at"]))
    if who:  # REQ-54: name every user
        db[VERSIONS].update_one({"_id": cur["_id"]}, _audit("retire_refused", operator, reason, now, why="in_use",
                                                            users=who))
        return {"refused": "in_use", "users": who}
    from .adapters import ADAPTERS  # noqa: PLC0415
    mode = "adapter" if (type_, version) in ADAPTERS else "held"
    rid = f"ret_{type_}_v{version}_{now.strftime('%Y%m%dT%H%M%SZ')}"
    done = db[VERSIONS].find_one_and_update(  # compare-and-set: only a still-deprecated version is retired, once
        {"_id": cur["_id"], "state": "deprecated"},
        {"$set": {"state": "retired", "retired_at": now, "mode": mode, "retirement_id": rid},
         **_audit("retire", operator, reason, now, mode=mode)})
    if done is None:
        return {"refused": "changed_meanwhile"}
    return {"retired": _public(db[VERSIONS].find_one({"_id": cur["_id"]})),
            "retirements_json_entry": {"type": type_, "version": version, "retirement_id": rid,
                                       "retired_at": now.isoformat()}}


def retired_held(type_: str, version: int) -> bool:
    """True when (type, version) was retired with mode `held` (no adapter): its events are held with
    `retired:<type>:v<V>`. Reads the reviewed file (no database on the hot path)."""
    return any(e["type"] == type_ and e["version"] == version and e.get("mode") == "held"
               for e in recorded_retirements())


def recorded_retirements(path: Path | None = None) -> list[dict]:
    p = path or RETIREMENTS
    return json.loads(p.read_text())["entries"] if p.exists() else []
