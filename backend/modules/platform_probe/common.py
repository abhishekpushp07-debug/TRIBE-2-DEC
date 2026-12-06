"""Shared probe vocabulary: one canonical form for names, times and capability labels (golden rule 8)."""
from __future__ import annotations

import re
from datetime import datetime, timezone

PROBE_DB_PREFIX = "tribe_probe_"
STORAGE_PREFIX = "tribe-probe/"
_DB_RE = re.compile(r"tribe_probe_[a-z0-9_]{1,48}")

# Capability labels: exactly these three words (capability-matrix legend).
OBSERVED = "Observed"  # proved working here, by a probe in this run
BLOCKED = "Blocked"  # proved not available here; a fallback is named
UNKNOWN = "Unknown"  # cannot be decided here: needs deploy or human check (the exact check is recorded)
LABELS = (OBSERVED, BLOCKED, UNKNOWN)


def utc_iso(dt: datetime | None = None) -> str:
    """The one time format: UTC ISO-8601 with microseconds and a Z suffix."""
    dt = dt or datetime.now(timezone.utc)
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


def probe_db_name(name: str) -> str:
    """The only door to a probe database: refuse anything that is not tribe_probe_*."""
    if not _DB_RE.fullmatch(name or ""):
        raise PermissionError("refused: not a tribe_probe_* database")
    return name


def run_suffix(run_id: str) -> str:
    return run_id.removeprefix("run_")


def capability(ctx, unknown: str, name: str, label: str, detail: str, *, fallback: str = "", check: str = "",
               facts: dict | None = None) -> dict:
    """Record one canonical capability row in the run file (ctx.extra['capabilities'][<unknown>][<name>])."""
    if label not in LABELS:
        raise ValueError(f"label must be one of {LABELS}")
    if label == BLOCKED and not fallback:
        raise ValueError("a Blocked capability must name its fallback")
    if label == UNKNOWN and not check:
        raise ValueError("an Unknown capability must name the exact check to run")
    row = {"unknown": unknown, "capability": name, "label": label, "detail": detail, "observed_utc": utc_iso()}
    if fallback:
        row["fallback"] = fallback
    if check:
        row["check"] = check
    if facts:
        row["facts"] = facts
    ctx.extra.setdefault("capabilities", {}).setdefault(unknown, {})[name] = row
    return row
