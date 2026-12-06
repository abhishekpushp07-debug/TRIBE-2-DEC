"""Devices: list and manage my signed-in sessions (Tribe 9 P1, CS-004, REQ-3..REQ-12; D-36 §4).

- **What is shown:** the session ID, a label, the device kind, and two bands: created and last active. Bands are
  `now` (within 5 min), `today` (24 h), `this_week` (7 days), `this_month` (30 days) and `earlier`. The query
  projects only those fields, so no token, digest, IP, user agent or exact time can leak; none is stored anyway.
- **Order (REQ-5):** sessions with a real `last_used_at` come first, newest first, ties broken by ID. Then come old
  or imported rows whose `last_used_at` is missing or not a date, by ID. Each part is a keyset over an index-friendly
  sort, and the cursor says which part it stopped in, so pages never skip or repeat a row (REQ-8, REQ-12).
  Tribe 11 (CS-158): the cursor is the shared signed codec, bound to the actor, 15 min. Paging mode: a snapshot-free
  keyset. Sessions created after page 1 sort before the cursor, so they never duplicate or displace existing rows;
  they show on the next first-page load.
- **Labels (REQ-6/7):** normalised once on write: NFC; control, format (bidi, zero-width) and private-use
  characters removed; whitespace collapsed and trimmed; 1-40 characters. A stored label that isn't already in that
  form is shown as no label.
- **Ending (REQ-9/10):** through `sessions.revoke_family`, the Tribe 8 path. The session's tokens go at once, and
  its socket closes within 1 s.
"""
from __future__ import annotations

import base64
import json
import unicodedata
from datetime import datetime, timedelta, timezone

from modules.platform_api import cursor as codec
from modules.platform_schema import enums

from .sessions import revoke_family

PAGE_MAX, LABEL_MAX = 50, 40
_DROP = {"Cc", "Cf", "Co", "Cs", "Cn"}
_BANDS = ((timedelta(minutes=5), "now"), (timedelta(hours=24), "today"), (timedelta(days=7), "this_week"),
          (timedelta(days=30), "this_month"))
_FIELDS = {"_id": 1, "device": 1, "label": 1, "created_at": 1, "last_used_at": 1}
_DATE = {"$type": "date"}


class BadCursor(ValueError):
    pass


def normalise_label(raw) -> str | None:
    if not isinstance(raw, str) or len(raw) > 1000:
        return None
    s = "".join(" " if ch.isspace() else ch for ch in unicodedata.normalize("NFC", raw))
    s = " ".join("".join(ch for ch in s if unicodedata.category(ch) not in _DROP).split())
    return s if 1 <= len(s) <= LABEL_MAX else None


def shown_label(stored) -> str | None:
    return stored if isinstance(stored, str) and normalise_label(stored) == stored else None


def band(ts, now: datetime) -> str:
    if not isinstance(ts, datetime):
        return "earlier"
    age = now - (ts if ts.tzinfo else ts.replace(tzinfo=timezone.utc))
    return next((name for limit, name in _BANDS if age <= limit), "earlier")


def entry(s: dict, current: str, now: datetime) -> dict:
    return {"id": s["_id"], "label": shown_label(s.get("label")),
            "device": enums.read("device", s.get("device")),  # T10 REQ-18
            "created": band(s.get("created_at"), now), "last_active": band(s.get("last_used_at"), now),
            "current": s["_id"] == current}


ROUTE = "identity.devices.list"
# T11 REQ-11: a Tribe 9 cursor (unsigned, no expiry) is still read until this sunset, so mixed app and server versions
# keep paging through the rollout. It can only say where a page starts: the actor's scope is applied whatever it says.
LEGACY_UNTIL = datetime(2027, 1, 31, tzinfo=timezone.utc)


def _position(part: str, ts, sid: str) -> tuple[str, datetime | None, str]:
    assert part in ("d", "n") and isinstance(sid, str) and (part == "n" or ts)
    return part, datetime.fromisoformat(ts) if ts else None, sid


def _decode(cursor: str, account_id: str, now: datetime) -> tuple[str, datetime | None, str]:
    """T11 (REQ-7/8/11): the shared codec, or a Tribe 9 cursor before LEGACY_UNTIL. Anything else is BadCursor."""
    try:
        if cursor.startswith(codec.PREFIX):
            return _position(*codec.open_cursor(cursor, ROUTE, account_id, {}))
        if now >= LEGACY_UNTIL:
            raise BadCursor("legacy cursor past its sunset")
        part, ts, sid = json.loads(base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4)))
        return _position(part, ts, sid)
    except Exception as e:  # noqa: BLE001 - any malformed, re-signed, expired or foreign cursor is the same refusal
        raise BadCursor("bad cursor") from e


async def list_devices(d, account_id: str, current: str, cursor: str | None, limit: int) -> dict:
    now, limit = datetime.now(timezone.utc), max(1, min(limit, PAGE_MAX))
    part, ts, sid = _decode(cursor, account_id, now) if cursor else ("d", None, None)
    live = {"account_id": account_id, "revoked_at": None}
    rows: list[dict] = []
    if part == "d":
        q = {**live, "last_used_at": _DATE}
        if ts is not None:
            q["$or"] = [{"last_used_at": {"$lt": ts}}, {"last_used_at": ts, "_id": {"$lt": sid}}]
        rows = await d.identity_sessions.find(q, _FIELDS).sort([("last_used_at", -1), ("_id", -1)]).to_list(limit + 1)
        rows = [dict(r, _part="d") for r in rows]
        sid = None
    if len(rows) <= limit:
        q = {**live, "last_used_at": {"$not": _DATE}, **({"_id": {"$lt": sid}} if sid else {})}
        more = await d.identity_sessions.find(q, _FIELDS).sort("_id", -1).to_list(limit + 1 - len(rows))
        rows += [dict(r, _part="n") for r in more]
    page, nxt = rows[:limit], None
    if len(rows) > limit:
        last = page[-1]
        ts = last.get("last_used_at") if last["_part"] == "d" else None
        nxt = codec.seal(ROUTE, account_id, {}, [last["_part"], ts.isoformat() if ts else None, last["_id"]])
    return {"devices": [entry(r, current, now) for r in page], "next_cursor": nxt}


async def owned(d, account_id: str, session_id: str) -> bool:
    return await d.identity_sessions.find_one({"_id": session_id, "account_id": account_id, "revoked_at": None},
                                              {"_id": 1}) is not None


async def rename(d, account_id: str, session_id: str, label: str) -> bool:
    r = await d.identity_sessions.update_one({"_id": session_id, "account_id": account_id, "revoked_at": None},
                                             {"$set": {"label": label}})
    return r.matched_count == 1


async def end(d, account_id: str, session_id: str) -> bool:
    return await owned(d, account_id, session_id) and await revoke_family(d, session_id, "device_end")


async def end_others(d, account_id: str, current: str) -> int:
    others = await d.identity_sessions.find({"account_id": account_id, "revoked_at": None, "_id": {"$ne": current}},
                                            {"_id": 1}).to_list(None)
    return sum([await revoke_family(d, s["_id"], "signed_out_elsewhere") for s in others])
