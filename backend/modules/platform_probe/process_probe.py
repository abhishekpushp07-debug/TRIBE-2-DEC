"""P3 harness probe: worker beside an API process, scheduler timing, WebSocket through the public preview URL."""
from __future__ import annotations

import asyncio
import os
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path

import websockets
from dotenv import dotenv_values

from . import routes, tokens
from .common import BLOCKED, OBSERVED, UNKNOWN, capability

BACKEND = Path(__file__).resolve().parents[2]
REPO = BACKEND.parent
INTERVAL_S, TICKS, TOLERANCE_MS = 5.0, 3, 5000
POLLING_FALLBACK = "foreground polling with after_seq cursor (decision 0004, realtime)"


def _free_port() -> int:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


def _spawn(args: list[str], env: dict) -> subprocess.Popen:
    return subprocess.Popen(args, cwd=BACKEND, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                            start_new_session=True)


def _stop(p: subprocess.Popen | None) -> None:
    if p and p.poll() is None:
        os.killpg(p.pid, signal.SIGTERM)
        try:
            p.wait(5)
        except subprocess.TimeoutExpired:
            os.killpg(p.pid, signal.SIGKILL)


async def _wait_port(port: int, timeout: float = 15) -> bool:
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        try:
            _, w = await asyncio.open_connection("127.0.0.1", port)
            w.close()
            return True
        except OSError:
            await asyncio.sleep(0.2)
    return False


async def ws_round_trip(url: str, db, timeout: float = 15) -> dict:
    """Token-gated round trip; then check that the server noticed the disconnect. Also probe refusals."""
    out = {"connected": False, "round_trip": False, "disconnect_noticed": False}
    t = tokens.mint(db, 120)
    async with websockets.connect(url, additional_headers={routes.TOKEN_HEADER: t}, open_timeout=timeout) as w:
        out["connected"] = True
        await w.send("ping:7")
        out["round_trip"] = (await asyncio.wait_for(w.recv(), timeout)) == "pong:7"
    for _ in range(50):
        if db.ws_events.count_documents({"event": "disconnect_noticed"}) >= 1:
            out["disconnect_noticed"] = True
            break
        await asyncio.sleep(0.1)

    async def refusal(u, hdr):
        try:
            async with websockets.connect(u, additional_headers=hdr, open_timeout=timeout):
                return "connected"
        except websockets.exceptions.InvalidStatus as e:
            return e.response.status_code
    out["no_token_status"] = await refusal(url, {})
    out["reused_token_status"] = await refusal(url, {routes.TOKEN_HEADER: t})
    out["unknown_ws_path_status"] = await refusal(url.replace("/probe/ws", "/probe/no-such-ws"), {})
    return out


async def run_process_network(ctx, db) -> str:
    env = {**os.environ, "MONGO_URL": ctx.env["MONGO_URL"], "PYTHONDONTWRITEBYTECODE": "1"}
    api = worker = None
    port = _free_port()
    api_cmd = [sys.executable, "-m", "uvicorn", "modules.platform_probe.probe_app:app", "--host", "127.0.0.1",
               "--port", str(port)]
    facts = {}
    try:
        api = _spawn(api_cmd, env)
        assert await _wait_port(port), "probe API process did not start"
        worker = _spawn([sys.executable, "-m", "modules.platform_probe.worker", "--db", db.name, "--interval",
                         str(INTERVAL_S), "--ticks", str(TICKS)], env)
        local = await ws_round_trip(f"ws://127.0.0.1:{port}/api/v1/probe/ws", db)
        await asyncio.sleep(2)
        beats_before = db.worker_heartbeats.count_documents({})
        _stop(api)  # restart the (separate) API process while the worker runs
        api = _spawn(api_cmd, env)
        api_back = await _wait_port(port)
        await asyncio.sleep(2)
        beats_after = db.worker_heartbeats.count_documents({})
        survived = worker.poll() is None and beats_after > beats_before
        rc = await asyncio.to_thread(worker.wait, INTERVAL_S * TICKS + 20)
        ticks = list(db.scheduler_ticks.find({}, {"_id": 0, "k": 1, "drift_ms": 1}).sort("k", 1))
        facts["worker"] = {"survived_api_restart": survived, "api_restarted": api_back, "exit_code": rc,
                           "heartbeats": db.worker_heartbeats.count_documents({})}
        facts["scheduler"] = {"interval_s": INTERVAL_S, "ticks": ticks, "tolerance_ms": TOLERANCE_MS}
        facts["ws_local"] = local
        db.ws_events.delete_many({})
        base = dotenv_values(REPO / "frontend" / ".env").get("REACT_APP_BACKEND_URL") or ""
        try:
            public = await ws_round_trip(base.replace("https://", "wss://", 1) + "/api/v1/probe/ws", db)
        except Exception as e:  # recorded, not hidden
            public = {"connected": False, "error": type(e).__name__}
        facts["ws_public"] = public
    finally:
        _stop(worker)
        _stop(api)
    ctx.extra["process_network"] = facts

    w = facts["worker"]
    capability(ctx, "U-04", "separate worker process beside an API process (preview pod)",
               OBSERVED if w["survived_api_restart"] and w["exit_code"] == 0 else BLOCKED,
               f"worker kept beating across a restart of a separate API process ({w['heartbeats']} beats)",
               fallback="" if w["survived_api_restart"] else "run relay work inside the API process with leases")
    capability(ctx, "U-04", "worker process in the deployed environment", UNKNOWN,
               "deploy runs fixed processes; no way to add one from here",
               check="after deploy: ask support whether a second long-running process can be declared; meanwhile "
                     "run the relay inside the API process with the fenced lease (works with N replicas)")
    drifts = [t["drift_ms"] for t in ticks]
    sched_ok = len(ticks) == TICKS and all(abs(d) <= TOLERANCE_MS for d in drifts)
    capability(ctx, "U-05", "in-process interval scheduler in the worker (preview)", OBSERVED if sched_ok else BLOCKED,
               f"{len(ticks)}/{TICKS} ticks, drift ms {drifts}", fallback="" if sched_ok else "lease-claimed due jobs")
    capability(ctx, "U-05", "platform scheduled jobs (cron) in deploy", UNKNOWN,
               "a platform webhook cron program exists in the preview pod; its contract is not documented",
               check="ask Emergent support for scheduled-job support in deploy; until then due jobs are rows claimed "
                     "by the worker's own scheduler")
    pub = facts["ws_public"]
    pub_ok = pub.get("connected") and pub.get("round_trip")
    capability(ctx, "U-06", "WebSocket through the public preview URL", OBSERVED if pub_ok else BLOCKED,
               f"connected {pub.get('connected')}, round trip {pub.get('round_trip')}, disconnect noticed "
               f"{pub.get('disconnect_noticed')}; refused handshakes: no token {pub.get('no_token_status')}, reused "
               f"{pub.get('reused_token_status')}, unknown path {pub.get('unknown_ws_path_status')}",
               fallback="" if pub_ok else POLLING_FALLBACK, facts=pub)
    assert local["round_trip"] and local["disconnect_noticed"], "local WebSocket probe failed"
    assert local["no_token_status"] == local["reused_token_status"] == local["unknown_ws_path_status"], \
        "a refused probe handshake is distinguishable from an unknown path"
    assert w["survived_api_restart"] and sched_ok, "worker or scheduler probe failed"
    return (f"worker survived API restart; ticks drift ms {drifts}; WS local ok; WS public "
            f"{'round trip ok' if pub_ok else 'BLOCKED -> polling fallback'}")
