"""The storage circuit breaker (Tribe 16 P5, CS-179; REQ-78, REQ-79; Q-8; JRN-61). One per process.

- **closed:** calls pass and their outcomes are recorded. It trips `open` when, over the last `WINDOW_S`, at least
  `MIN_CALLS` calls happened and `ERROR_RATE` of them failed. Failures are errors, 5xx (after `provider.Emergent` has
  re-minted the storage key once, since P0 showed a stale key also answers 503) and timeouts (`CALL_TIMEOUT_S`
  around every call, so a 20 s hang counts as a failure at 10 s).
- **open:** for `OPEN_S` (plus up to 20% jitter), every storage request is refused by the budget gate *before* any
  pool slot or provider call: `503 storage_unavailable` with a spread `Retry-After` (the time left open plus a
  uniform 1..`SPREAD_S` s), so waiting clients do not return together.
- **probing -> half_open:** when the open period ends, one health check runs (`provider.health()`: Emergent's `/init`).
  If it fails, the breaker stays open for another period. In `half_open` only `HALF_OPEN_FRACTION` of requests are
  admitted, at most `HALF_OPEN_PER_S` per second. `HALF_OPEN_CLOSE_AFTER` successes close it; one failure reopens it.
- **ramp:** after closing, the admitted fraction rises linearly from `HALF_OPEN_FRACTION` to 1 over `RAMP_S`, so
  recovery readmits gradually. Refused requests get the same spread `Retry-After`.
- **Operator override:** `storage_controls` `{_id: "breaker", forced: "open" | "closed" | null}`, read at most every
  `FORCED_EVERY_S`. Transitions are recorded in the same document (`state`, `opened_at`, `closed_at`, `trips`) for
  `ops status`. Each episode logs exactly one scrubbed warning when it opens and one info line when it clears.
"""
from __future__ import annotations

import asyncio
import logging
import random
import time
from collections import deque
from datetime import datetime, timezone

WINDOW_S, MIN_CALLS, ERROR_RATE = 10.0, 10, 0.5
OPEN_S, SPREAD_S, CALL_TIMEOUT_S = 15.0, 10.0, 10.0
HALF_OPEN_FRACTION, HALF_OPEN_PER_S, HALF_OPEN_CLOSE_AFTER, RAMP_S = 0.1, 5.0, 5, 30.0
FORCED_EVERY_S, CONTROL = 2.0, "breaker"
log = logging.getLogger(__name__)
clock = time.monotonic  # tests speed it up


class Open(Exception):
    def __init__(self, retry_after: int):
        super().__init__("storage breaker open")
        self.retry_after = retry_after


class Breaker:
    def __init__(self) -> None:
        self.reset()

    def reset(self) -> None:
        self.state, self.calls, self.open_until, self.trips = "closed", deque(), 0.0, 0
        self.half_ok, self.ramp_from, self.tokens, self.token_at = 0, None, HALF_OPEN_PER_S, 0.0
        self.forced, self.forced_at, self.probing = None, -1e9, False

    # ------------------------------------------------------------------------------------------- admission
    def retry_after(self) -> int:
        left = max(0.0, self.open_until - clock()) if self.state in ("open", "probing") else 0.0
        return int(left + random.uniform(1.0, SPREAD_S)) + 1

    def admit(self) -> int | None:
        """None when a request may go on; else its Retry-After seconds. Sync and in memory."""
        self._maybe_refresh()
        if self.forced == "open":
            return self.retry_after()
        if self.forced == "closed":
            return None
        now = clock()
        if self.state == "open" and now >= self.open_until and not self.probing:
            self.state, self.probing = "probing", True
            _spawn(self._probe())
        if self.state in ("open", "probing"):
            return self.retry_after()
        if self.state == "half_open":
            self.tokens = min(HALF_OPEN_PER_S, self.tokens + (now - self.token_at) * HALF_OPEN_PER_S)
            self.token_at = now
            if self.tokens >= 1 and random.random() < HALF_OPEN_FRACTION:
                self.tokens -= 1
                return None
            return self.retry_after()
        if self.ramp_from is not None:
            frac = HALF_OPEN_FRACTION + (1 - HALF_OPEN_FRACTION) * (now - self.ramp_from) / RAMP_S
            if frac >= 1:
                self.ramp_from = None
            elif random.random() >= frac:
                return self.retry_after()
        return None

    # ------------------------------------------------------------------------------------------- outcomes
    def record(self, ok: bool) -> None:
        if self.forced:
            return
        now = clock()
        if self.state == "half_open":
            if not ok:
                return self._trip(now)
            self.half_ok += 1
            if self.half_ok >= HALF_OPEN_CLOSE_AFTER:
                self._close(now)
            return
        if self.state != "closed":
            return
        self.calls.append((now, ok))
        while self.calls and self.calls[0][0] < now - WINDOW_S:
            self.calls.popleft()
        bad = sum(1 for _, k in self.calls if not k)
        if len(self.calls) >= MIN_CALLS and bad / len(self.calls) >= ERROR_RATE:
            self._trip(now)

    def _trip(self, now: float) -> None:
        first = self.state == "closed"
        self.state, self.open_until = "open", now + OPEN_S * (1 + 0.2 * random.random())
        self.calls.clear()
        self.half_ok, self.ramp_from = 0, None
        if first:  # one warning per episode (half_open -> open is the same episode)
            self.trips += 1
            log.warning("storage breaker open: provider errors or timeouts over the last %.0fs", WINDOW_S)
            _spawn(_persist({"state": "open", "opened_at": _utcnow()}, trips=1))

    def _close(self, now: float) -> None:
        self.state, self.ramp_from, self.half_ok = "closed", now, 0
        log.info("storage breaker closed: provider healthy again (readmitting over %.0fs)", RAMP_S)
        _spawn(_persist({"state": "closed", "closed_at": _utcnow()}))

    async def _probe(self) -> None:
        from . import provider  # noqa: PLC0415
        try:
            ok = await asyncio.wait_for(provider.current().health(), CALL_TIMEOUT_S)
        except Exception:  # noqa: BLE001
            ok = False
        if self.state == "probing":
            if ok:
                self.state, self.half_ok, self.tokens, self.token_at = "half_open", 0, 1.0, clock()
            else:
                self.state, self.open_until = "open", clock() + OPEN_S * (1 + 0.2 * random.random())
        self.probing = False

    # ------------------------------------------------------------------------------------------- override
    def _maybe_refresh(self) -> None:
        if clock() - self.forced_at >= FORCED_EVERY_S:
            self.forced_at = clock()
            _spawn(self.refresh())

    async def refresh(self) -> None:
        from .uploads import db  # noqa: PLC0415
        try:
            doc = await db()["storage_controls"].find_one({"_id": CONTROL}, {"forced": 1})
        except Exception:  # noqa: BLE001 - Mongo unreachable: keep the last known override
            return
        self.forced = (doc or {}).get("forced")


BREAKER = Breaker()


async def call(fn, *args):
    """Run one provider call through the breaker: refused at once while open, outcome recorded, bounded in time."""
    from . import provider  # noqa: PLC0415
    if BREAKER.state in ("open", "probing") and BREAKER.forced != "closed" or BREAKER.forced == "open":
        raise Open(BREAKER.retry_after())
    try:
        out = await asyncio.wait_for(fn(*args), CALL_TIMEOUT_S)
    except (asyncio.TimeoutError, provider.Transient):
        BREAKER.record(False)
        raise provider.Transient("timeout or error") from None
    except provider.Refused:  # the provider answered (a 4xx): reachable, so not an outage
        BREAKER.record(True)
        raise
    BREAKER.record(True)
    return out


def gate(method: str, path: str):
    """The budget gate for storage routes (before any pool slot): revoke never needs the provider."""
    if path.endswith("/revoke"):
        return None
    ra = BREAKER.admit()
    if ra is None:
        return None
    return (503, "storage_unavailable", "Images and uploads are unavailable right now. Try again in a moment.", ra)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _spawn(coro) -> None:
    try:
        asyncio.get_running_loop().create_task(coro)
    except RuntimeError:  # no loop (a CLI or a sync test): nothing to persist or refresh here
        coro.close()


async def _persist(fields: dict, trips: int = 0) -> None:
    from .uploads import db  # noqa: PLC0415
    try:
        await db()["storage_controls"].update_one({"_id": CONTROL}, {"$set": fields, **({"$inc": {"trips": trips}}
                                                                                        if trips else {})}, upsert=True)
    except Exception:  # noqa: BLE001 - best effort; the breaker itself is in memory
        pass


async def force(d, mode: str | None, operator: str, reason: str) -> dict:
    """Operator override (`open`, `closed`, or None for automatic), audited."""
    await d["storage_controls"].update_one({"_id": CONTROL}, {"$set": {"forced": mode, "forced_by": operator,
                                                                      "forced_at": _utcnow()}}, upsert=True)
    await d["storage_audit"].insert_one({"at": _utcnow(), "kind": "breaker_forced", "mode": mode or "auto",
                                         "operator": operator, "reason": reason})
    return await d["storage_controls"].find_one({"_id": CONTROL}, {"_id": 0})
