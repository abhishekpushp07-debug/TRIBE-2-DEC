"""What is serving (Tribe 6 P2, REQ-7). The commit is read from git's own files with a 5-second cache, and never by
shelling out. A preview pod serves its working tree (uvicorn --reload) and HEAD moves without a restart, so the cache
is short rather than once at start. Order: the `RELEASE_COMMIT` environment variable if a build sets it, then `.git`,
then the committed `backend/RELEASE_COMMIT` stamp, for images shipped without `.git` (root ruling, Tribe 7 P0). If
none is available the commit is "unknown", and close-out reports drift rather than guessing.
"""
from __future__ import annotations

import json
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path

from .common import RELEASE_DIR, REPO, utc_iso

HEX40 = re.compile(r"^[0-9a-f]{40}$")
STAMP = REPO / "backend" / "RELEASE_COMMIT"
BUILD_TIME = utc_iso(datetime.now(timezone.utc))  # this process's start: the build/start time of what is serving
TTL = 5.0
_cache: dict = {"at": -1e9, "commit": None, "manifest": None}


def _git_dir(repo: Path) -> Path | None:
    g = repo / ".git"
    if g.is_dir():
        return g
    if g.is_file():  # worktree: "gitdir: <path>"
        line = g.read_text().strip()
        if line.startswith("gitdir: "):
            return (repo / line[8:]).resolve()
    return None


def read_commit(repo: Path = REPO) -> str | None:
    try:
        g = _git_dir(repo)
        if g is None:
            return None
        head = (g / "HEAD").read_text().strip()
        if not head.startswith("ref: "):
            return head if HEX40.match(head) else None
        ref = head[5:]
        common = g
        if (g / "commondir").exists():  # linked worktree: refs live in the common dir
            common = (g / (g / "commondir").read_text().strip()).resolve()
        for base in (g, common):
            p = base / ref
            if p.is_file():
                sha = p.read_text().strip()
                return sha if HEX40.match(sha) else None
        packed = common / "packed-refs"
        if packed.is_file():
            for line in packed.read_text().splitlines():
                parts = line.split()
                if len(parts) == 2 and parts[1] == ref and HEX40.match(parts[0]):
                    return parts[0]
    except OSError:
        return None
    return None


def read_stamp(path: Path = STAMP) -> str | None:
    """The committed `backend/RELEASE_COMMIT` written by the candidate command: the commit for builds without `.git`."""
    try:
        sha = path.read_text().strip().lower()
    except OSError:
        return None
    return sha if HEX40.match(sha) else None


def newest_manifest_id(root: Path = RELEASE_DIR) -> str | None:
    best = None
    for p in root.glob("*/manifest.json"):
        try:
            m = json.loads(p.read_text())
        except (OSError, ValueError):
            continue
        key = (m.get("created_utc") or "", m.get("id") or "")
        if m.get("id") and (best is None or key > best):
            best = key
    return best[1] if best else None


def serving() -> dict:
    now = time.monotonic()
    if now - _cache["at"] >= TTL:
        env = (os.environ.get("RELEASE_COMMIT") or "").strip().lower()
        commit = env if HEX40.match(env) else (read_commit() or read_stamp())
        _cache.update(at=now, commit=commit, manifest=newest_manifest_id())
    c = _cache["commit"]
    return {"commit": c[:7] if c else "unknown", "manifest_id": _cache["manifest"], "build_time": BUILD_TIME}


def route_table(app) -> list[str]:
    """The full served route table as canonical "METHOD PATH" lines, hidden routes included (REQ-28).

    - **HTTP routes:** one line per method.
    - **WebSocket routes:** `WS`.
    - **Anything else** (mounts): its class name in upper case.
    - The lines are sorted and de-duplicated.
    """
    from starlette.routing import WebSocketRoute  # noqa: PLC0415
    out: set[str] = set()
    for r in app.routes:
        path = getattr(r, "path", "") or ""
        if isinstance(r, WebSocketRoute):
            out.add(f"WS {path}")
        elif getattr(r, "methods", None):
            out.update(f"{m} {path}" for m in r.methods)
        else:
            out.add(f"{type(r).__name__.upper()} {path}")
    return sorted(out)


def route_digest(app) -> str:
    """sha256 over the canonical route table: it proves the table without exposing the schema."""
    import hashlib  # noqa: PLC0415
    return "sha256:" + hashlib.sha256("\n".join(route_table(app)).encode()).hexdigest()
