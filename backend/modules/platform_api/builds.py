"""CS-160 · client-build registry and policy (Tribe 12, REQ-1-5, D-43).

The build comes from `x-tribe-app-version`, with an optional `x-tribe-platform` (ios, android or web).

- **deprecated:** served normally, plus `Deprecation` (RFC 9745) and `Sunset` (RFC 8594) headers.
- **blocked:** state-changing calls get `426` problem `upgrade_required`. Reads are served; sign-out and account security
  (`EXEMPT`) always keep working.
- **unknown or missing version:** the oldest supported build. Nothing is refused, and flags evaluate exactly as today
  (new flags off). Traffic is counted by platform and coarse version bucket (`COUNTS`, logged at most every 5 min).

The registry lives in code and ships with the release manifest. Today it holds one build, 1.0.0 (current on every
platform). A deprecated or blocked row must still be at or above the flag floor (`MIN_APP_VERSION`), or the
version-gated features are already off for it.
"""
from __future__ import annotations

import json
import logging
import re
import time
from collections import Counter
from dataclasses import dataclass
from datetime import UTC, date, datetime
from email.utils import format_datetime

log = logging.getLogger("platform_api.builds")

PLATFORMS = ("ios", "android", "web")
STAGES = ("current", "supported", "deprecated", "blocked")  # least to most restrictive
VERSION_HEADER, PLATFORM_HEADER = "x-tribe-app-version", "x-tribe-platform"
MUTATING = frozenset({"POST", "PUT", "PATCH", "DELETE"})


@dataclass(frozen=True)
class Build:
    platform: str
    version: str
    stage: str
    window_end: date  # last day this build is supported: a deprecated build's Sunset
    deprecated_on: date | None = None  # its Deprecation date


def _all(version: str, stage: str, end: date, deprecated_on: date | None = None) -> tuple[Build, ...]:
    return tuple(Build(p, version, stage, end, deprecated_on) for p in PLATFORMS)


REGISTRY: tuple[Build, ...] = (
    *_all("1.0.0", "current", date(2027, 12, 31)),
)

# Sign-out and account security: never blocked (REQ-3). Owning modules add their routes with `exempt`.
EXEMPT: list[tuple[str, re.Pattern]] = []
SEMVER = re.compile(r"^\d{1,4}\.\d{1,4}\.\d{1,4}$")
COUNTS: Counter = Counter()
_logged = {"at": 0.0}


def exempt(method: str, path: str) -> None:
    EXEMPT.append((method.upper(), re.compile("^" + re.sub(r"\\\{[^}]+\\\}", "[^/]+", re.escape(path)) + "$")))


def validate(entries: tuple[Build, ...]) -> None:
    seen = set()
    for b in entries:
        if b.platform not in PLATFORMS or b.stage not in STAGES or not SEMVER.match(b.version):
            raise ValueError(f"bad build row {b}")
        if (b.platform, b.version) in seen:
            raise ValueError(f"duplicate build row {b.platform} {b.version}")
        seen.add((b.platform, b.version))
    for p in PLATFORMS:
        if sum(b.stage == "current" for b in entries if b.platform == p) != 1:
            raise ValueError(f"{p}: exactly one current build")


validate(REGISTRY)


def lookup(version: str | None, platform: str | None) -> Build | None:
    """The build row, or None (unknown / missing). Without a platform, the most restrictive row for that version."""
    rows = [b for b in REGISTRY if b.version == version and (platform is None or b.platform == platform)]
    return max(rows, key=lambda b: STAGES.index(b.stage)) if rows else None


def _count(version: str | None, platform: str | None, known: bool) -> None:
    if known:
        bucket = version
    elif not version:
        bucket = "missing"
    elif SEMVER.match(version):
        bucket = ".".join(version.split(".")[:2]) + ".x"
    else:
        bucket = "malformed"
    COUNTS[(platform if platform in PLATFORMS else "unknown", bucket)] += 1
    now = time.monotonic()
    if now - _logged["at"] > 300:
        _logged["at"] = now
        log.info("client builds seen: %s", json.dumps({f"{p}/{v}": n for (p, v), n in sorted(COUNTS.items())}))


def _problem_426():
    body = json.dumps({"type": "about:blank", "title": "Update Tribe to keep going.", "status": 426,
                       "code": "upgrade_required"}).encode()
    headers = [(b"content-type", b"application/problem+json"), (b"cache-control", b"no-store"),
               (b"content-length", str(len(body)).encode())]

    async def app(scope, receive, send):
        await send({"type": "http.response.start", "status": 426, "headers": headers})
        await send({"type": "http.response.body", "body": body})
    return app


def policy(scope, headers):
    """None: serve as is. ("refuse", asgi_app) for a blocked write. ("headers", [...]) for a deprecated build."""
    version, platform = headers.get(VERSION_HEADER), headers.get(PLATFORM_HEADER)
    platform = platform.lower() if platform else None
    b = lookup(version, platform if platform in PLATFORMS else None)
    _count(version, platform, b is not None)
    if b is None:
        return None  # unknown or missing: the oldest supported build, today's safe defaults
    if b.stage == "blocked" and scope["method"] in MUTATING and not any(
            m == scope["method"] and p.match(scope["path"]) for m, p in EXEMPT):
        return "refuse", _problem_426()
    if b.stage in ("deprecated", "blocked"):
        def at(d: date) -> datetime:
            return datetime(d.year, d.month, d.day, tzinfo=UTC)
        return "headers", [(b"deprecation", f"@{int(at(b.deprecated_on or b.window_end).timestamp())}".encode()),
                           (b"sunset", format_datetime(at(b.window_end), usegmt=True).encode())]
    return None
