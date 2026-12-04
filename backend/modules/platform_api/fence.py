"""CS-162 · endpoint fences on the signed flags store (Tribe 12, REQ-10-13, D-43).

  python -m modules.platform_api.fence disable devices_list --expires-in 30m --operator NAME --reason TEXT
  python -m modules.platform_api.fence throttle devices_list --expires-in 30m --operator NAME --reason TEXT
  python -m modules.platform_api.fence clear devices_list --operator NAME --reason TEXT
  python -m modules.platform_api.fence status

- **Store:** a fence is the flag `fence.<target>_<mode>` (on = fenced), set for this environment through the flags
  CLI's `set_rule`. That gives the audit entry, the expiry, the epoch bump (every worker reloads within about 1 s) and
  emergency-off, with no second channel. `emergency-off --key fence.<target>_<mode>` lifts a fence at once.
- **disabled:** `503` problem `endpoint_fenced` + `Retry-After`. **throttle:** a low per-route cap (`THROTTLE`); the
  excess gets the same 503.
- **Emergency callers** pass a fence under their own quota (`EMERGENCY`, `429` past it). They are account-security
  actions (`emergency_route`, registered by owning modules) and operator checks carrying a valid probe token.
- **Fail open:** if the flags store can't be read, no fence applies; fences are a degradation tool, not access control.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
from dataclasses import dataclass
from datetime import UTC, datetime

THROTTLE = (2.0, 5)    # tokens per second, burst: the fenced route's whole cap in this process
EMERGENCY = (5.0, 20)  # per emergency caller, independent of the fence and of ordinary budgets
RETRY_AFTER_S = 5
MODES = ("disabled", "throttle")


@dataclass(frozen=True)
class Target:
    name: str
    method: str | None  # None: every method
    pattern: re.Pattern


TARGETS: list[Target] = []
EMERGENCY_ROUTES: list[tuple[str, re.Pattern]] = []


def _rx(path: str, prefix: bool) -> re.Pattern:
    body = re.sub(r"\\\{[^}]+\\\}", "[^/]+", re.escape(path))
    return re.compile("^" + body + (r"(/.*)?$" if prefix else "$"))


def target(name: str, path: str, method: str | None = None, prefix: bool = False) -> None:
    TARGETS.append(Target(name, method.upper() if method else None, _rx(path, prefix)))


def emergency_route(method: str, path: str) -> None:
    EMERGENCY_ROUTES.append((method.upper(), _rx(path, False)))


def key(name: str, mode: str) -> str:
    return f"fence.{name}_{mode}"


def _problem(status: int, code: str, title: str, retry_after: int, mode: str | None = None):
    body = {"type": "about:blank", "title": title, "status": status, "code": code, **({"mode": mode} if mode else {})}
    raw = json.dumps(body).encode()
    headers = [(b"content-type", b"application/problem+json"), (b"cache-control", b"no-store"),
               (b"content-length", str(len(raw)).encode()), (b"retry-after", str(retry_after).encode())]

    async def app(scope, receive, send):
        await send({"type": "http.response.start", "status": status, "headers": headers})
        await send({"type": "http.response.body", "body": raw})
    return app


async def active(names: list[str]) -> dict[str, str]:
    """{target: mode} for the fenced ones among `names`; {} when the flags store can't be read (fail open)."""
    from modules.platform_flags import store  # noqa: PLC0415
    from modules.platform_flags.evaluate import Context, evaluate  # noqa: PLC0415
    from modules.platform_flags.guard import environment  # noqa: PLC0415
    from modules.platform_flags.registry import MIN_APP_VERSION  # noqa: PLC0415
    try:
        snap = await store.snapshot()
    except Exception:  # noqa: BLE001 - fail open
        return {}
    ctx, now = Context(environment=environment(), campus=None, app_version=MIN_APP_VERSION, account=None), datetime.now(UTC)
    out = {}
    for n in names:
        for mode in MODES:  # disabled wins over throttle
            if evaluate(key(n, mode), ctx, snap, now):
                out[n] = mode
                break
    return out


async def _probe_token_valid(token: str) -> bool:
    from modules.platform_probe import tokens  # noqa: PLC0415
    from modules.platform_probe.routes import motor  # noqa: PLC0415
    name = tokens.db_name_of(token)
    if not name:
        return False
    secret = token.rsplit(".", 1)[-1]
    doc = await motor()[name][tokens.COLLECTION].find_one(
        {"_id": tokens._digest(secret), "used_at": None, "expires_at": {"$gt": datetime.now(UTC)}}, {"_id": 1})
    return doc is not None


async def check(scope, headers, take, caller: str) -> object | None:
    """None to pass, or the ASGI answer. `take(bucket, rate, burst)` is the budgets token bucket (0 = allowed)."""
    method, path = scope["method"], scope["path"]
    hits = [t.name for t in TARGETS if (t.method is None or t.method == method) and t.pattern.match(path)]
    if not hits:
        return None
    fenced = await active(hits)
    if not fenced:
        return None
    probe = headers.get("x-probe-token")
    who = None
    if any(m == method and p.match(path) for m, p in EMERGENCY_ROUTES):
        who = f"security:{caller}"  # account-security actions: one quota per caller
    elif probe and await _probe_token_valid(probe):
        from modules.platform_probe import tokens  # noqa: PLC0415
        who = f"operator:{tokens.db_name_of(probe)}"  # operator checks: their own quota
    if who is not None:
        wait = take(f"emergency:{who}", *EMERGENCY)
        if wait:
            return _problem(429, "rate_limited", "Too many requests. Try again in a moment.", max(1, int(wait + 0.999)))
        return None
    name, mode = next(iter(fenced.items()))
    if mode == "throttle" and not take(f"fence:{name}", *THROTTLE):
        return None
    return _problem(503, "endpoint_fenced", "This part of Tribe is paused. Try again in a moment.", RETRY_AFTER_S, mode)


# ------------------------------------------------------------------------------------------------- operator CLI
def _environment() -> str:
    """Tribe 12 R2: the same config the server reads, so a plain shell works (or refuses clearly)."""
    from modules.platform_config.environment import resolve_for_cli  # noqa: PLC0415
    return resolve_for_cli()[0]


def fence(db, name: str, mode: str, operator: str, reason: str, expires_in: str, env: str) -> dict:
    from modules.platform_flags.cli import ChangeRefused, set_rule  # noqa: PLC0415
    if not expires_in:
        raise ChangeRefused("a fence must expire (--expires-in, at most 30 days)")
    return set_rule(db, key(name, mode), "environment", env, True, operator, reason, expires_in=expires_in)


def clear(db, name: str, operator: str, reason: str, env: str) -> list[dict]:
    from modules.platform_flags.cli import set_rule  # noqa: PLC0415
    return [set_rule(db, key(name, m), "environment", env, False, operator, reason) for m in MODES]


def main(argv=None) -> int:
    from modules.platform_flags.cli import ChangeRefused, _db  # noqa: PLC0415
    from modules.platform_flags.registry import BY_KEY  # noqa: PLC0415
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    for c in ("disable", "throttle", "clear"):
        p = sub.add_parser(c)
        p.add_argument("target")
        p.add_argument("--operator", required=True)
        p.add_argument("--reason", required=True)
        if c != "clear":
            p.add_argument("--expires-in", required=True)
    sub.add_parser("status")
    a = ap.parse_args(argv)
    _environment()  # before anything evaluates flags: status and changes see this environment
    db = _db()
    names = sorted({k[len("fence."):].rsplit("_", 1)[0] for k in BY_KEY if k.startswith("fence.")})
    if a.cmd == "status":
        import asyncio  # noqa: PLC0415
        print(json.dumps(asyncio.run(active(names))))
        return 0
    if a.target not in names:
        print(f"refused: unknown fence target {a.target!r}; known: {names}", file=sys.stderr)
        return 2
    t0, env = time.time(), _environment()
    try:
        if a.cmd == "clear":
            clear(db, a.target, a.operator, a.reason, env)
        else:
            fence(db, a.target, "disabled" if a.cmd == "disable" else "throttle", a.operator, a.reason, a.expires_in, env)
    except ChangeRefused as e:
        print(f"refused: {e}", file=sys.stderr)
        return 2
    print(json.dumps({"target": a.target, "command": a.cmd, "environment": env, "at": t0}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
