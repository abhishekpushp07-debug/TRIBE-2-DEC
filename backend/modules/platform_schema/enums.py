"""The enum registry (Tribe 10 P4, CS-154, REQ-17..REQ-19; D-39 §3).

Each canonical enum lists its values and the meaning an unknown value is read as, always the most restrictive one:
- an unknown `security_state` is read as LOCKED;
- an unknown `age_state` means 18+ is not confirmed;
- an unknown identity `provider` can't be used to sign in;
- an unknown session `device` shows as "unknown";
- an unknown token `kind` is never accepted (no meaning: the token is refused).

Readers call `read`. It logs the field and the value name only, never user data. Writers call `check`, which refuses a
value outside the registry, so an older binary never meets a value it can't read safely.
"""
from __future__ import annotations

import logging
import re
from dataclasses import dataclass

log = logging.getLogger("platform_schema.enums")


class UnknownEnumValue(ValueError):
    pass


@dataclass(frozen=True)
class Enum:
    values: tuple[str, ...]  # every value with a meaning
    unknown_reads_as: str | None  # the most restrictive meaning; None = refused outright
    writable: tuple[str, ...]  # values a writer may store


REGISTRY: dict[str, Enum] = {
    "security_state": Enum(("ACTIVE", "LOCKED"), "LOCKED", ("ACTIVE", "LOCKED")),
    "age_state": Enum(("AGE_DECLARED", "AGE_UNCONFIRMED"), "AGE_UNCONFIRMED", ("AGE_DECLARED",)),
    "provider": Enum(("email_otp", "google", "unknown"), "unknown", ("email_otp", "google")),
    "device": Enum(("ios", "android", "web", "unknown"), "unknown", ("ios", "android", "web", "unknown")),
    "token_kind": Enum(("access", "refresh"), None, ("access", "refresh")),
}
UNUSABLE_PROVIDER = "unknown"
_SAFE = re.compile(r"[^A-Za-z0-9_.\-]")


def read(name: str, value) -> str | None:
    e = REGISTRY[name]
    if value in e.values:
        return value
    log.warning("unknown enum value: field=%s value=%s read_as=%s", name, _SAFE.sub("?", str(value))[:32],
                e.unknown_reads_as)
    return e.unknown_reads_as


def check(name: str, value) -> str:
    if value not in REGISTRY[name].writable:
        raise UnknownEnumValue(f"{name}: {_SAFE.sub('?', str(value))[:32]!r} is not a value writers may store")
    return value
