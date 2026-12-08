"""Tribe preview shim (P002 Q, ADR P001-V decision (a)). Copied over /app/backend/server.py by
scripts/switch-to-engine.sh; the platform's `backend` program (uvicorn server:app --port 8001 --reload) runs it.

On start it runs the PostgreSQL bootstrap and the migrations (up only, idempotent), then starts the NestJS API
(:8002) and the worker as detached children, but only if they are not already running (a --reload restart must
not duplicate them). A background task supervises them with exponential backoff, and every /api/* request is
streamed to NestJS unchanged. Plain ASGI + aiohttp (not FastAPI + httpx): P002 V measured the proxy hop's cost. Rollback: scripts/rollback-legacy.sh restores the legacy server.py from the tag."""
import asyncio
import logging
import uuid
import os
import subprocess
import time
from pathlib import Path

import json

import aiohttp

ROOT = Path("/app")
RUN = ROOT / ".run"
UP = "http://127.0.0.1:8002"
UP_ISSUER = "http://127.0.0.1:8003"  # D-149: the OIDC issuer double, preview only, under /api/_issuer
HOP = {b"connection", b"keep-alive", b"transfer-encoding", b"te", b"trailer", b"upgrade", b"proxy-authorization", b"host"}
MAX_BODY = 1_048_576  # the API's own ceiling is 64 KB; media never goes through the API
# uvicorn's access log would write full paths and queries (personal data, signed links) to the supervisor log.
logging.getLogger("uvicorn.access").disabled = True
session: "aiohttp.ClientSession | None" = None
backoff = {"api": 1.0, "worker": 1.0, "issuer": 1.0}
next_try = {"api": 0.0, "worker": 0.0, "issuer": 0.0, "pg": 0.0}


def _note(msg: str) -> None:  # shim events only (never request data)
    RUN.mkdir(exist_ok=True)
    with open(RUN / "shim.log", "a") as f:
        f.write(f"{time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())} {msg}\n")


def _probe_secret(name: str = "probe-webhook") -> str:  # preview-only test-double secrets; never a provider key
    f = RUN / f"{name}.secret"
    if not f.exists():
        RUN.mkdir(exist_ok=True)
        f.write_text(os.urandom(24).hex())
        f.chmod(0o600)
    return f.read_text().strip()


ROLE_URL = {"api": "PG_APP_USER_URL", "worker": "PG_APP_WORKER_URL", "migrate": "PG_MIGRATOR_URL"}  # P003 roles


def _env(who: str) -> dict:
    env = dict(os.environ)
    pairs = dict(line.split("=", 1) for line in (ROOT / ".pgdata-app.env").read_text().splitlines() if "=" in line)
    if who in ROLE_URL:
        env["DATABASE_URL"] = pairs[ROLE_URL[who]]
    env.update({"PORT": "8002", "HOST": "127.0.0.1", "API_ENABLE_TEST_PROBE": "1", "NODE_ENV": "preview",
                "OUTBOX_PROBE_HANDLERS": "1", "PROBE_WEBHOOK_SECRET": _probe_secret()})  # preview-only test doubles (P004)
    env.update(_auth_env())
    return env


def _public_urls() -> list:
    """The preview's public origins, read from the app's .env (never hard-coded)."""
    out = []
    for line in (ROOT / "mobile" / ".env").read_text().splitlines():
        k, _, v = line.partition("=")
        if k.strip() in ("EXPO_PUBLIC_BACKEND_URL", "EXPO_PACKAGER_PROXY_URL") and v.strip():
            out.append(v.strip().strip('"').rstrip("/"))
    return out


def _auth_env() -> dict:  # P007 / D-149: sign-in against the local issuer double (preview only)
    urls = _public_urls()
    base = urls[0] if urls else "http://127.0.0.1:8001"
    routes = ["tribe://auth/callback"] + sorted({f"{u}/auth/callback" for u in urls}) + ["http://localhost:3000/auth/callback"]
    return {"AUTH_SECRET": _probe_secret("auth-derivation"), "ISSUER_SIGNING_SECRET": _probe_secret("issuer-double"),
            "ISSUER_ID": "https://issuer.tribe.test", "ISSUER_URL": UP_ISSUER + "/api/_issuer", "ISSUER_PUBLIC_URL": base + "/api/_issuer",
            "ISSUER_PORT": "8003", "AUTH_CLIENTS": json.dumps({"tribe-mobile": routes}),
            "CORS_ALLOWLIST": ",".join(sorted(set(urls + ["http://localhost:3000", "http://localhost:8081"])))}


def _run(cmd: list, **kw) -> int:
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    _note(f"{' '.join(cmd[:3])} rc={r.returncode}")
    return r.returncode


def _alive(name: str) -> bool:
    try:
        pid = int((RUN / f"{name}.pid").read_text())
        return Path(f"/proc/{pid}/cmdline").read_bytes().find(f"apps/{name}/dist".encode()) >= 0
    except (OSError, ValueError):
        return False


def _spawn(name: str) -> None:
    RUN.mkdir(exist_ok=True)
    logf = RUN / f"{name}.log"
    if logf.exists() and logf.stat().st_size > 20 * 1024 * 1024:
        logf.write_text("")
    p = subprocess.Popen(["node", str(ROOT / "apps" / name / "dist" / "src" / "main.js")], cwd=ROOT, env=_env(name),
                         stdout=open(logf, "a"), stderr=subprocess.STDOUT, start_new_session=True)
    (RUN / f"{name}.pid").write_text(str(p.pid))
    _note(f"spawned {name} pid={p.pid}")


async def _api_answers() -> int:
    try:
        async with session.get(UP + "/api/health", headers={"x-forwarded-for": "127.0.0.2"}, timeout=aiohttp.ClientTimeout(total=3)) as r:
            return r.status
    except (aiohttp.ClientError, asyncio.TimeoutError, OSError):
        return 0


async def _ensure() -> None:
    now = time.monotonic()
    code = await _api_answers()
    if code == 503 and now >= next_try["pg"]:  # NestJS is up but PostgreSQL is not: bootstrap again
        next_try["pg"] = now + 3
        await asyncio.to_thread(_run, ["bash", str(ROOT / "scripts" / "pg-bootstrap.sh")])
    if code == 0 and now >= next_try["api"] and not _alive("api"):
        _spawn("api")
        next_try["api"] = now + backoff["api"]
        backoff["api"] = min(backoff["api"] * 2, 30.0)
    elif code:
        backoff["api"] = 1.0
    for child in ("worker", "issuer"):
        if not _alive(child) and now >= next_try[child]:
            _spawn(child)
            next_try[child] = now + backoff[child]
            backoff[child] = min(backoff[child] * 2, 30.0)
        elif _alive(child):
            backoff[child] = 1.0


async def _supervise() -> None:
    while True:
        await asyncio.sleep(2)
        try:
            await _ensure()
        except Exception as e:  # never let supervision die
            _note(f"supervise error {type(e).__name__}")


async def boot() -> None:
    global session
    _note("shim start")
    session = aiohttp.ClientSession(connector=aiohttp.TCPConnector(limit=200, keepalive_timeout=30),
                                    timeout=aiohttp.ClientTimeout(total=None, sock_connect=2, sock_read=30), auto_decompress=False)
    await asyncio.to_thread(_run, ["bash", str(ROOT / "scripts" / "pg-bootstrap.sh")])
    if not all((ROOT / "apps" / n / "dist" / "src" / "main.js").exists() for n in ("api", "worker", "issuer")):
        await asyncio.to_thread(_run, ["npm", "run", "-s", "build"], cwd=ROOT)
    await asyncio.to_thread(_run, ["node", str(ROOT / "db" / "migrate.mjs"), "up"], env=_env("migrate"))
    await _ensure()
    for _ in range(150):
        if await _api_answers():
            break
        await asyncio.sleep(0.2)
    asyncio.get_running_loop().create_task(_supervise())


async def _problem(send, status: int, code: str, title: str, extra: list | None = None) -> None:
    cid = str(uuid.uuid4())  # 503, not 502, when NestJS is down: the edge proxy replaces 502 bodies with its own HTML page
    body = json.dumps({"type": f"https://tribe.invalid/problems/{code.lower().replace('_', '-')}", "title": title, "status": status,
                       "code": code, "correlationId": cid}).encode()
    await send({"type": "http.response.start", "status": status, "headers": [
        (b"content-type", b"application/problem+json"), (b"content-length", str(len(body)).encode()), (b"x-correlation-id", cid.encode()),
        (b"cache-control", b"no-store"), *(extra or [])]})
    await send({"type": "http.response.body", "body": body})


async def _proxy(scope, receive, send) -> None:
    if not (scope["path"] == "/api" or scope["path"].startswith("/api/")):
        return await _problem(send, 404, "NOT_FOUND", "There is nothing at this address")
    chunks, size, more = [], 0, True
    while more:
        m = await receive()
        if m["type"] == "http.disconnect":
            return
        chunks.append(m.get("body", b""))
        size += len(chunks[-1])
        more = m.get("more_body", False)
        if size > MAX_BODY:
            return await _problem(send, 413, "BODY_TOO_LARGE", "The request body is too large")
    headers, chain = [], []
    for k, v in scope["headers"]:
        if k == b"x-forwarded-for":
            chain += [x.strip() for x in v.decode("latin-1").split(",") if x.strip()]
        elif k not in HOP and k != b"content-length":
            headers.append((k.decode("latin-1"), v.decode("latin-1")))
    if scope.get("client") and not chain:  # direct (in-pod) call; behind the ingress its X-Forwarded-For already names the client
        chain.append(scope["client"][0])
    if chain:
        headers.append(("x-forwarded-for", ", ".join(chain)))
    if not any(k.lower() == "x-forwarded-proto" for k, _ in headers):
        headers.append(("x-forwarded-proto", scope.get("scheme", "http")))
    up = UP_ISSUER if scope["path"].startswith("/api/_issuer/") else UP
    url = up + scope["raw_path"].decode("latin-1") + ("?" + scope["query_string"].decode("latin-1") if scope["query_string"] else "")
    started = False
    try:
        async with session.request(scope["method"], url, headers=headers, data=b"".join(chunks) if size else None,
                                   allow_redirects=False, skip_auto_headers=("User-Agent", "Accept", "Accept-Encoding", "Content-Type")) as r:
            out = [(k, v) for k, v in r.raw_headers if k.lower() not in HOP and k.lower() not in (b"date", b"server")]  # uvicorn adds its own
            await send({"type": "http.response.start", "status": r.status, "headers": out})
            started = True
            async for part in r.content.iter_any():
                await send({"type": "http.response.body", "body": part, "more_body": True})
            await send({"type": "http.response.body", "body": b""})
    except (aiohttp.ClientError, asyncio.TimeoutError, OSError):
        if started:  # NestJS failed mid-response: the status line is already sent, so end the body (the client sees it short)
            _note("upstream failed mid-response")
            await send({"type": "http.response.body", "body": b""})
            return
        await _problem(send, 503, "UPSTREAM_UNAVAILABLE", "The API is restarting", [(b"retry-after", b"2")])


async def app(scope, receive, send) -> None:
    if scope["type"] == "http":
        return await _proxy(scope, receive, send)
    if scope["type"] == "lifespan":
        while True:
            m = await receive()
            if m["type"] == "lifespan.startup":
                await boot()
                await send({"type": "lifespan.startup.complete"})
            elif m["type"] == "lifespan.shutdown":
                if session:
                    await session.close()
                await send({"type": "lifespan.shutdown.complete"})
                return
