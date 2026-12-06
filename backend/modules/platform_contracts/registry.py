"""The event schema registry (Tribe 15 P1, CS-217; REQ-34, REQ-35, REQ-38; D-52).

Every event type that any producer emits is registered here, in code. Each entry has:
- its version and producer;
- its `data_class`: `ids_only`, `internal` or `restricted`;
- its ordering key (`entity_id`, `rev`) and its retention;
- its fields, each with a type and a maximum size;
- the versions each consumer accepts.

`validate()` is the runtime check the relay runs on every event before it reaches the outbox (REQ-37). It returns
finding codes only, never a field value. The CI gate (`gate.py`) checks the registry itself, and the code that emits
and consumes events, against these entries.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime

import bson

MAX_EVENT_BYTES = 512  # REQ-38: one serialized (BSON) event, worst case over every field's maximum
DATA_CLASSES = ("ids_only", "internal", "restricted")
_BREADTH = {c: i for i, c in enumerate(DATA_CLASSES)}  # how sensitive a class is: restricted is the most
# T15 P3: the classes each consumer may act on (docs/events/restricted-policy.md). A security notice goes only to
# the account's own current main email and carries no data, so it may act on `restricted`; exports never do.
CONSUMER_CLASSES = {"security_notice": ("ids_only", "restricted"),
                    "security_state": ("ids_only", "restricted"),  # T15 P5: restricted rows are withheld
                    "safety_triage": ("ids_only",),  # T19 P2: reports are ids_only
                    "revocation_fanout": ("ids_only",)}  # T21 P3: the revocation ledger entry's ID only
ORDERING = ("entity_id", "rev")

# Field types. Only the first five may appear in an `ids_only` event: each is an opaque identifier, a registered
# enumeration, a number or a time, and none can carry an email, a name, a code, a token, an IP or raw text (REQ-35).
ID_SAFE_TYPES = ("event_id", "entity_id", "event_type", "int", "datetime")
TYPES = (*ID_SAFE_TYPES, "text")  # "text" exists so the gate can name it; no registered field uses it
# Names that suggest personal data or free text, refused in an `ids_only` event whatever their declared type.
FORBIDDEN_NAME = re.compile(r"(?i)(e[-_]?mail|name|phone|code|otp|token|secret|password|ip(_?addr(ess)?)?$|^ip|"
                            r"text|body|message|note|comment|debug|raw|payload|address|user_agent)")
EVENT_ID = re.compile(r"^evt_[0-9A-HJKMNP-TV-Z]{26}$")
ENTITY_ID = re.compile(r"^[a-z]{2,5}_[0-9A-HJKMNP-TV-Z]{26}$")


@dataclass(frozen=True)
class Field:
    name: str
    type: str
    max_bytes: int = 0  # strings only: the longest value allowed, in UTF-8 bytes
    required: bool = True


@dataclass(frozen=True)
class EventContract:
    type: str
    version: int
    producer: str
    data_class: str
    retention_days: int
    fields: tuple[Field, ...]
    consumers: dict = field(default_factory=dict)  # consumer -> accepted versions
    ordering: tuple[str, ...] = ORDERING
    old_versions: tuple[int, ...] = ()  # T15 P3: versions that still exist in data; each needs an adapter path

    def field_map(self) -> dict[str, Field]:
        return {f.name: f for f in self.fields}


# The five keys every identity event carries (producer.EVENT_KEYS), plus the optional schema version `v` (T14
# REQ-18: a missing `v` is version 1).
_IDENTITY_FIELDS = (
    Field("event_id", "event_id", 30),
    Field("type", "event_type", 32),
    Field("entity_id", "entity_id", 32),
    Field("rev", "int"),
    Field("at", "datetime"),
    Field("v", "int", required=False),
)


def _identity(t: str) -> EventContract:
    return EventContract(type=t, version=1, producer="identity", data_class="ids_only", retention_days=90,
                         fields=_IDENTITY_FIELDS, consumers={"security_notice": (1,), "security_state": (1,)},
                         old_versions=(0,))


REGISTRY: dict[str, EventContract] = {c.type: c for c in map(_identity, (
    "identity.method_added", "identity.method_removed", "identity.account_locked", "identity.account_unlocked"))}
# T16 P1 (REQ-69): an asset's revision is pinned `ready`. IDs only (the asset ID and its revision); no consumer yet
# (the avatar, Tribe 17, is the first). Same five keys as the identity events.
REGISTRY["storage.asset_ready"] = EventContract(type="storage.asset_ready", version=1, producer="platform_storage",
                                                data_class="ids_only", retention_days=90, fields=_IDENTITY_FIELDS)
# T17 P1 (REQ-87): a profile field or its audience changed. IDs only (the account id and the new profile_rev),
# never a value or an audience; no consumer yet.
REGISTRY["profile.changed"] = EventContract(type="profile.changed", version=1, producer="profile",
                                            data_class="ids_only", retention_days=90, fields=_IDENTITY_FIELDS)
# T18 P1 (REQ-101): a block between two members was added or removed. IDs only (the pair's opaque blk_ ID and its
# rev), never who blocked whom; no consumer yet (feeds, notifications, chat and dating re-check policy at effect time).
# T18 P3a (REQ-111): a deletion was requested or cancelled. IDs only (the account ID and the deletion's rev); the
# security_notice consumer sends the one bilateral notice for each.
for _t in ("identity.deletion_requested", "identity.deletion_cancelled"):
    REGISTRY[_t] = EventContract(type=_t, version=1, producer="identity", data_class="ids_only", retention_days=90,
                                 fields=_IDENTITY_FIELDS, consumers={"security_notice": (1,)})
# T19 P1 (CS-133, REQ-119; D-72): IDs only, never the note. T19 P2: consumed by `safety_triage` (CS-134).
REGISTRY["moderation.report_received"] = EventContract(type="moderation.report_received", version=1, producer="safety",
                                                       data_class="ids_only", retention_days=90,
                                                       fields=_IDENTITY_FIELDS, consumers={"safety_triage": (1,)})
# T19 P3a-2 (CS-135, REQ-142; D-72): one per applied moderation action, IDs only (the case and its rev); never the
# staff note or a reason text. No consumer yet, so no `todo`.
REGISTRY["moderation.action_applied"] = EventContract(type="moderation.action_applied", version=1, producer="safety",
                                                      data_class="ids_only", retention_days=90,
                                                      fields=_IDENTITY_FIELDS)
# T21 P3 (CS-141, REQ-196; D-98): one per revocation ledger entry, IDs only (the entry's `rvk_` ID, rev 1); the
# subjects and the cause stay in `trust_revocations`. Consumed by `revocation_fanout`.
REGISTRY["trust.revoked"] = EventContract(type="trust.revoked", version=1, producer="trust", data_class="ids_only",
                                          retention_days=90, fields=_IDENTITY_FIELDS,
                                          consumers={"revocation_fanout": (1,)})
REGISTRY["policy.relationship_changed"] = EventContract(type="policy.relationship_changed", version=1,
                                                        producer="relationships", data_class="ids_only",
                                                        retention_days=90, fields=_IDENTITY_FIELDS)


def _sample(f: Field):
    """The largest value a field may hold, for the worst-case size."""
    if f.type == "int":
        return 2**62
    if f.type == "datetime":
        return datetime(2026, 1, 1)
    return "x" * f.max_bytes


def worst_case_bytes(c: EventContract) -> int:
    return len(bson.encode({f.name: _sample(f) for f in c.fields}))


def version_of(ev: dict) -> int:
    v = ev.get("v", 1)
    return v if isinstance(v, int) and not isinstance(v, bool) else -1


def _type_ok(f: Field, value) -> bool:
    if f.type == "int":
        return isinstance(value, int) and not isinstance(value, bool)
    if f.type == "datetime":
        return isinstance(value, datetime)
    if not isinstance(value, str) or len(value.encode()) > f.max_bytes:
        return False
    if f.type == "event_id":
        return bool(EVENT_ID.match(value))
    if f.type == "entity_id":
        return bool(ENTITY_ID.match(value))
    if f.type == "event_type":
        return value in REGISTRY
    return f.type == "text"


def validate(ev: dict, registry: dict[str, EventContract] | None = None) -> list[str]:
    """REQ-37: the finding codes for one event, empty when it keeps its contract. Codes name a field at most, never
    a value."""
    reg = REGISTRY if registry is None else registry
    c = reg.get(ev.get("type")) if isinstance(ev.get("type"), str) else None
    if c is None:
        return ["unregistered_type"]
    out = []
    fields = c.field_map()
    out += [f"unregistered_field:{k}" for k in ev if k not in fields and FORBIDDEN_NAME.search(k) is None]
    out += [f"forbidden_field:{k}" for k in ev if k not in fields and FORBIDDEN_NAME.search(k) is not None]
    for f in c.fields:
        if f.name not in ev:
            if f.required:
                out.append(f"missing_field:{f.name}")
        elif not _type_ok(f, ev[f.name]):
            out.append(f"bad_field:{f.name}")
    if version_of(ev) != c.version:
        out.append("unregistered_version")
    try:
        if len(bson.encode(ev)) > MAX_EVENT_BYTES:
            out.append("oversize")
    except Exception:  # noqa: BLE001 - an unencodable value is a contract break, not a relay crash
        out.append("unencodable")
    return out
