"""Pure flag evaluation (REQ-8, REQ-10, REQ-11). No I/O; any error means off.

Order: emergency off -> (expired overrides ignored) -> account override -> campus rule -> app-version rule ->
environment rule -> default. Hard gates that force off before the rules: unknown key, a client below the supported
minimum version (non-shell keys), and any prerequisite that is off.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime

from .registry import BY_KEY, MIN_APP_VERSION, Feature

SEMVER = re.compile(r"^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$")
CAMPUS = re.compile(r"^[A-Z][A-Z0-9_]{0,39}$")


@dataclass(frozen=True)
class Context:
    environment: str  # preview | production | unknown
    campus: str | None = None
    app_version: str | None = None
    account: str | None = None  # always None until accounts exist (Tribe 8)


def parse_version(v: str | None) -> tuple[int, int, int] | None:
    m = SEMVER.match(v or "")
    return tuple(int(x) for x in m.groups()) if m else None  # type: ignore[return-value]


def normalise_campus(c: str | None) -> str | None:
    c = (c or "").strip().upper()
    return c if CAMPUS.match(c) else None


def _emergency(f: Feature, snap: dict) -> bool:
    """Per-key emergency applies to every non-exempt entry. Risk-class emergency never hides the shell tabs: they hold
    only empty states, and an empty app is not a safer app (testing iteration 7)."""
    targets = {f"key:{f.key}"} | (set() if f.audience == "shell" else {f"risk:{f.risk}"})
    return any(e["target"] in targets for e in snap.get("emergency", ()))


def _latest(rules: list[dict], scope: str, pred) -> bool | None:
    hits = [r for r in rules if r["scope"] == scope and pred(r["match"])]
    return max(hits, key=lambda r: r["created_at"])["value"] if hits else None


def evaluate(key: str, ctx: Context, snap: dict, now: datetime, _path: tuple[str, ...] = ()) -> bool:
    try:
        f = BY_KEY.get(key)
        if f is None or key in _path:
            return False
        if not f.emergency_exempt and _emergency(f, snap):
            return False
        if f.audience not in ("shell", "safety"):  # reporting stays reachable on old clients too (REQ-14)
            v, floor = parse_version(ctx.app_version), parse_version(f.min_app_version or MIN_APP_VERSION)
            if v is None or v < floor:
                return False
        if not all(evaluate(p, ctx, snap, now, _path + (key,)) for p in f.prerequisites):
            return False
        rules = [r for r in snap.get("rules", ()) if r["key"] == key and (r.get("expires_at") is None or r["expires_at"] > now)]
        for scope, val in (("account", ctx.account), ("campus", ctx.campus)):
            if val is not None:
                hit = _latest(rules, scope, lambda m, val=val: m == val)
                if hit is not None:
                    return bool(hit)
        v = parse_version(ctx.app_version)
        if v is not None:
            hit = _latest(rules, "app_version", lambda m: parse_version(m) is not None and v >= parse_version(m))
            if hit is not None:
                return bool(hit)
        hit = _latest(rules, "environment", lambda m: m == ctx.environment)
        if hit is not None:
            return bool(hit)
        return bool(f.default)
    except Exception:  # noqa: BLE001 - REQ-8: any evaluation error means off
        return False


def evaluate_all(ctx: Context, snap: dict, now: datetime) -> dict[str, bool]:
    return {k: evaluate(k, ctx, snap, now) for k in BY_KEY}
