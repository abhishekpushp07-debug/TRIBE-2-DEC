"""Compatibility adapters for out-of-date event versions (Tribe 15 P3, CS-219; REQ-43..REQ-45; Q-5).

**Explicit adapters only.** An older event version reaches the current contract only through adapters registered
here as `(type, from_v -> to_v)`. Each adapter is pure and deterministic: no clock, no randomness, no I/O. They are
tested byte for byte on the fixed fixtures in `backend/tests/fixtures/adapters/`.

**The `v0` shape** is the pre-registry shape of the four `identity.*` events, as a build before T15 P1 would have
written it:

    {"v": 0, "event_id", "type", "entity_id", "seq", "at", "origin"}

- `seq` is the old name of `rev`.
- `origin` is a free-text note ("lock by support", "self-service") that pre-registry builds carried.
- The adapter renames `seq` to `rev`, sets `v` to 1, and **drops `origin`**. Free text is never carried into an
  `ids_only` contract.

**Missing scope or data_class (REQ-44):**
- An adapted event is `restricted`, unless the old event itself declared both `scope` and a `data_class` that is no
  broader than the current contract's.
- No old shape declared them, so every adapted event in practice is `restricted`. The relay records that as the
  outbox row's `data_class`.
- What `restricted` allows is in `docs/events/restricted-policy.md`:
  - a consumer acts on it only if its registered classes include `restricted`;
  - an export never includes it;
  - the T14 restriction watermark still comes first.

**No adapter (REQ-45):** `adapt()` returns a diagnosis code that names the type, the version and the missing adapter
step, for example `no_adapter:identity.account_locked:v3->v4`. An unregistered type is named `unregistered`. The
code never includes a field value.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

from .registry import _BREADTH as BREADTH, REGISTRY


@dataclass(frozen=True)
class Adapter:
    type: str
    from_v: int
    to_v: int
    fn: Callable[[dict], dict]
    sample: Callable[[], dict]  # a canonical old event, for the gate


def _identity_v0_to_v1(ev: dict) -> dict:
    return {"event_id": ev["event_id"], "type": ev["type"], "entity_id": ev["entity_id"], "rev": ev["seq"],
            "at": ev["at"], "v": 1}


def _identity_v0_sample(t: str) -> Callable[[], dict]:
    from datetime import datetime  # noqa: PLC0415

    def sample() -> dict:
        return {"v": 0, "event_id": "evt_01HZZZZZZZZZZZZZZZZZZZZZZZ", "type": t,
                "entity_id": "acc_01HZZZZZZZZZZZZZZZZZZZZZZZ", "seq": 3, "at": datetime(2026, 1, 1),
                "origin": "lock by support"}
    return sample


ADAPTERS: dict[tuple[str, int], Adapter] = {
    (t, 0): Adapter(t, 0, 1, _identity_v0_to_v1, _identity_v0_sample(t))
    for t in REGISTRY if t.startswith("identity.")}


def version_of(ev: dict) -> int:
    v = ev.get("v", 1)  # T14 REQ-18: a missing `v` is version 1
    return v if isinstance(v, int) and not isinstance(v, bool) else -1


def adapt(ev: dict, adapters: dict | None = None, registry: dict | None = None) -> tuple[dict | None, str | None, str | None]:
    """`(event at the current version, data_class, diagnosis)`. A current event comes back as it is, with its
    registered class. An old event comes back adapted and, per REQ-44, `restricted` unless it declared both scope and
    a class no broader than the contract's. With no adapter path, the first two are None and the diagnosis names the
    missing step."""
    ads = ADAPTERS if adapters is None else adapters
    reg = REGISTRY if registry is None else registry
    t = ev.get("type")
    c = reg.get(t) if isinstance(t, str) else None
    v = version_of(ev)
    if c is None:
        return None, None, f"no_adapter:unregistered:v{v}->current"
    if v == c.version:
        return ev, c.data_class, None
    if v < 0 or v > c.version:
        return None, None, f"no_adapter:{t}:v{v}->v{c.version}"
    out = ev
    while version_of(out) < c.version:
        step = ads.get((t, version_of(out)))
        if step is None:
            from .versions import retired_held  # noqa: PLC0415 - T15 P6: a retired version without an adapter
            if retired_held(t, version_of(out)):
                return None, None, f"retired:{t}:v{version_of(out)}"
            return None, None, f"no_adapter:{t}:v{version_of(out)}->v{version_of(out) + 1}"
        out = step.fn(out)
    declared = ev.get("data_class")
    keep = (ev.get("scope") and declared in BREADTH and BREADTH[declared] >= BREADTH[c.data_class])
    return out, (declared if keep else "restricted"), None


# Outbox row fields that are the row's own metadata, not part of the event
ROW_META = ("_id", "source", "moved_at", "fence", "todo", "due_at", "data_class", "adapted_from")


def as_current(row: dict) -> tuple[dict | None, str | None, str | None]:
    """An outbox row seen at the current version: `(row, data_class, diagnosis)`. The row keeps its own metadata.
    A `data_class` the relay recorded on the row, for example `restricted` for an adapted event, wins over the
    registry's."""
    view = {k: v for k, v in row.items() if k not in ROW_META}
    view.setdefault("event_id", row.get("_id"))
    got, cls, diag = adapt(view)
    if diag:
        return None, None, diag
    cur = {**{k: row[k] for k in ROW_META if k in row}, **got}
    return cur, row.get("data_class") or cls, None
