"""Limited replay of a consumer's events (Tribe 14 P1, CS-166; REQ-14..REQ-20; D-48). Command line only (`ops replay`).

**1. Dry run (`plan`).**
- It reads the outbox rows in `[from, to]` for the consumer's types, and writes **one document** to the isolated
  view `events_replay_runs`. It has no other effect: no receipt, no send, and no outbox or todo change.
- Each row is planned, in this order of precedence:
  - `restricted`: the entity's restriction watermark covers the event (REQ-17);
  - `schema_refused`: the event's schema version `v` (missing = 1) is not in `consumer.ACCEPTS` (REQ-18);
  - `already_applied`: a final receipt exists (REQ-20: never a second notice);
  - `would_apply`: no receipt, or one still in progress.
- Rows still in the live consumer's `todo` belong to live delivery. They are left to it and only counted
  (`left_to_live`).
- Rows are sorted by `(entity_id, rev)`, so an apply keeps per-entity order.

**2. The bound (REQ-15).** A window over 7 days is refused with `window_too_wide`. One holding over 10,000 events is
refused with `too_many_events`. Either way, no run is created.

**3. Inspect, then apply (REQ-16).**
- `inspect` shows the diff, meaning the counts and the rows by plan, and marks the run inspected.
- `apply` is refused for a run that is missing (`run_not_found`), never inspected (`run_not_inspected`), expired
  (`run_expired`, 1 hour after the dry run) or already applied (`run_done`).
- A run left `applying` by a crash may always be resumed: apply again.

**4. Apply.**
- It runs under its own lease kind, `replay`, with one slot, so there is one replay at a time.
- For each row from the checkpoint on, it applies `would_apply` rows only, through `consumer.handle`. Every guard
  is checked again at that moment: restriction (twice), schema, final receipt, the at-most-once claim-before-send,
  and fenced publish.
- It then moves the checkpoint with a compare-and-set on the old value. A row that comes back `busy` (a live attempt
  owns it, after up to 50 tries) or `stale` (the replay lease was lost) stops the apply *without* moving the
  checkpoint, so a resume handles that row again. The lease is heartbeated while waiting on live delivery too.
- A crash after the effect and before the checkpoint replays that one row on resume. The final receipt makes it
  `already`, so there is no second send (Q-2).

**5. Its own budget (REQ-19).**
- At most `REPLAY_PER_S` rows per second.
- It is **shed first:** before each apply it waits while the live consumer has open rows, so live delivery always
  goes first.
- It never runs inside a request and never uses a request's budget.
- Its sends use the same provider path and, on preview, the same notice budget, so they can't consume the sign-in
  code quota beyond the notice share.

**Privacy (Q-7):** a run holds event IDs, entity IDs, types, revs, plans, counts, the operator's name and a reason
code. Never an address.
"""
from __future__ import annotations

import asyncio
import time
from datetime import datetime, timedelta, timezone

from modules.platform_contracts import adapters, versions

from . import consumer, leases, ops, restrictions, revocation_fanout, safety_triage
from .producer import event_id
from .relay import OUTBOX, SUBSCRIPTIONS
from .restrictions import _utc, check_operator, watermarks

RUNS = "events_replay_runs"
MAX_WINDOW, MAX_EVENTS, EXPIRY = timedelta(days=7), 10_000, timedelta(hours=1)
REPLAY_PER_S, SHED_PAUSE_S, LEASE_TTL_S, BUSY_TRIES = 200.0, 0.2, 30.0, 50
PLANS = ("would_apply", "already_applied", "restricted", "schema_refused")
REASONS = ("missed_delivery", "incident_recovery", "operator_test")


class Refused(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def _now() -> datetime:
    return datetime.now(timezone.utc)


async def plan(d, consumer_name: str, frm: datetime, to: datetime, operator: str, reason: str) -> dict:
    """The dry run: one run document in the isolated view, and nothing else."""
    if reason not in REASONS:
        raise Refused("bad_reason")
    _check(operator, reason)
    if consumer_name not in SUBSCRIPTIONS:
        raise Refused("unknown_consumer")
    if not frm < to:
        raise Refused("bad_window")
    if to - frm > MAX_WINDOW:
        raise Refused("window_too_wide")
    q = {"at": {"$gte": frm, "$lte": to}, "type": {"$in": list(SUBSCRIPTIONS[consumer_name])}}
    if await d[OUTBOX].count_documents(q, limit=MAX_EVENTS + 1) > MAX_EVENTS:
        raise Refused("too_many_events")
    evs = [e async for e in d[OUTBOX].find(q, {"entity_id": 1, "type": 1, "rev": 1, "at": 1, "v": 1, "todo": 1,
                                                    "seq": 1, "data_class": 1})]
    evs = [adapters.as_current(e)[0] or e for e in evs]  # T15 P3: planned at the current version where possible
    evs.sort(key=lambda e: (e["entity_id"], e.get("rev", e.get("seq", 0))))
    rows, left_to_live = [], 0
    for i in range(0, len(evs), 500):
        chunk = evs[i:i + 500]
        final = {r["event_id"] async for r in d[consumer.RECEIPTS].find(
            {"_id": {"$in": [f"{consumer_name}:{e['_id']}" for e in chunk]}, "status": {"$in": list(consumer.FINAL)}},
            {"event_id": 1})}
        marks = await watermarks(d, list({e["entity_id"] for e in chunk}))
        gone = await restrictions.erased(d, set(marks))  # T18 P3b-3: erasure covers all (restricted entities only)
        for e in chunk:
            if consumer_name in e.get("todo", []):
                left_to_live += 1
                continue
            mark = marks.get(e["entity_id"])
            p = ("restricted" if (mark and _utc(e["at"]) <= mark) or e["entity_id"] in gone else
                 "schema_refused" if adapters.as_current(e)[2] or (adapters.as_current(e)[0] or {}).get("v", 1)
                 not in consumer.ACCEPTS else
                 "already_applied" if e["_id"] in final else "would_apply")
            rows.append({"event_id": e["_id"], "entity_id": e["entity_id"], "type": e["type"], "rev": e.get("rev", e.get("seq")),
                         "plan": p})
    now = _now()
    doc = {"_id": "rpl_" + event_id()[4:], "consumer": consumer_name, "from": frm, "to": to, "state": "dry_run",
           "created_at": now, "expires_at": now + EXPIRY, "by": operator, "reason": reason,
           "counts": {p: sum(r["plan"] == p for r in rows) for p in PLANS}, "left_to_live": left_to_live,
           "rows": rows, "checkpoint": 0, "results": {}}
    await d[RUNS].insert_one(doc)
    return {k: v for k, v in doc.items() if k != "rows"}


async def inspect(d, run_id: str, operator: str) -> dict:
    _check(operator, "inspect")
    run = await d[RUNS].find_one({"_id": run_id})
    if run is None:
        raise Refused("run_not_found")
    if run["state"] == "dry_run":
        if _utc(run["expires_at"]) <= _now():
            raise Refused("run_expired")
        await d[RUNS].update_one({"_id": run_id, "state": "dry_run"},
                                 {"$set": {"state": "inspected", "inspected_at": _now(), "inspected_by": operator}})
    by_plan = {p: [r["event_id"] for r in run["rows"] if r["plan"] == p] for p in PLANS}
    return {"run": run_id, "consumer": run["consumer"], "counts": run["counts"], "left_to_live": run["left_to_live"],
            "rows_by_plan": by_plan}


async def apply(d, run_id: str, operator: str, reason: str, holder: str, *, hooks: dict | None = None,
                rate: float = REPLAY_PER_S) -> dict:
    """T15 P6: every use under a replay is recorded as `replay:<run_id>` in the adoption report (REQ-53)."""
    token = versions.ACTOR.set(f"replay:{run_id}")
    try:
        return await _apply(d, run_id, operator, reason, holder, hooks=hooks, rate=rate)
    finally:
        versions.ACTOR.reset(token)


async def _apply(d, run_id: str, operator: str, reason: str, holder: str, *, hooks: dict | None = None,
                 rate: float = REPLAY_PER_S) -> dict:
    if reason not in REASONS:
        raise Refused("bad_reason")
    _check(operator, reason)
    run = await d[RUNS].find_one({"_id": run_id})
    if run is None:
        raise Refused("run_not_found")
    if run["state"] == "dry_run":
        raise Refused("run_not_inspected")
    if run["state"] == "applied":
        raise Refused("run_done")
    if run["state"] == "inspected" and _utc(run["expires_at"]) <= _now():
        raise Refused("run_expired")
    lease = await leases.grant(d, "replay", holder, LEASE_TTL_S)
    if lease is None:
        raise Refused("replay_running")
    try:
        await d[RUNS].update_one({"_id": run_id, "state": {"$in": ["inspected", "applying"]}},
                                 {"$set": {"state": "applying", "applied_by": operator, "apply_reason": reason}})
        beat, gap = time.monotonic(), 1.0 / rate
        live = {"safety_triage": safety_triage, "revocation_fanout": revocation_fanout}.get(run["consumer"], consumer)  # T19 P2: the run's own consumer
        for i in range(run["checkpoint"], len(run["rows"])):
            row, t0 = run["rows"][i], time.monotonic()
            out = row["plan"]
            if row["plan"] == "would_apply":
                if "replay" in await ops.paused(d):  # an operator pause stops a replay at a safe point too
                    raise Refused("paused")
                ev = await d[OUTBOX].find_one({"_id": row["event_id"]},
                                              {"entity_id": 1, "type": 1, "rev": 1, "at": 1, "v": 1, "seq": 1,
                                               "data_class": 1})
                for _ in range(BUSY_TRIES):
                    while await live.has_todo(d):  # shed first: live delivery goes before any replay row
                        await asyncio.sleep(SHED_PAUSE_S)
                        beat = await _keep(d, lease, beat)
                    beat = await _keep(d, lease, beat)
                    out = "missing" if ev is None else await live.handle(d, ev, lease, hooks=hooks)
                    if out != "busy":
                        break
                    await asyncio.sleep(SHED_PAUSE_S)  # a live attempt owns this receipt: let it finish
                if out in ("paused", "held"):  # T14 P3: the consumer's scope is paused; resume the run later
                    raise Refused("consumer_paused")
                if out in ("busy", "stale"):  # never move the checkpoint past a row that was not settled
                    raise Refused("row_busy" if out == "busy" else "lease_lost")
                await _hook(hooks, "effect")  # after the effect, before the checkpoint
            moved = await d[RUNS].update_one({"_id": run_id, "checkpoint": i},
                                             {"$set": {"checkpoint": i + 1}, "$inc": {f"results.{out}": 1}})
            if not moved.matched_count:
                raise Refused("checkpoint_moved")  # another apply advanced it; never double-count
            beat = await _keep(d, lease, beat)
            if row["plan"] == "would_apply" and (wait := gap - (time.monotonic() - t0)) > 0:
                await asyncio.sleep(wait)
        await d[RUNS].update_one({"_id": run_id, "state": "applying"},
                                 {"$set": {"state": "applied", "finished_at": _now()}})
    finally:
        await leases.release(d, lease)
    done = await d[RUNS].find_one({"_id": run_id}, {"rows": 0})
    return {"run": run_id, "state": done["state"], "checkpoint": done["checkpoint"], "results": done["results"]}


async def _keep(d, lease, beat: float) -> float:
    """Heartbeat the replay lease at a third of its TTL, also while waiting on live delivery; stop once it is lost."""
    if time.monotonic() - beat < LEASE_TTL_S / 3:
        return beat
    if not await leases.heartbeat(d, lease, LEASE_TTL_S):
        raise Refused("lease_lost")
    return time.monotonic()


def _check(operator: str, reason: str) -> None:
    try:
        check_operator(operator, reason)
    except SystemExit as e:
        raise Refused("bad_operator") from e


async def _hook(hooks, point: str) -> None:
    fn = (hooks or {}).get(point)
    if fn:
        r = fn()
        if asyncio.iscoroutine(r):
            await r
