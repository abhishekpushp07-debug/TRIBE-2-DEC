"""Safe operator report exports (Tribe 15 P2, CS-218; REQ-39..REQ-42; Q-3, Q-4).

    python -m modules.platform_events.ops export <report> --operator NAME --reason TEXT [--out FILE] [--max-rows N]

This runs on the command line only. There is no route, and `run()` refuses to run inside an event loop, so an
export can never run inside a request.

**Reports** read data that already exists. Each one declares the data classes it allows, through the P1 registry:
- `dlq_summary`: one row per dead-letter entry (IDs, type, reason code, attempts, state, time).
- `receipt_outcomes`: one row per delivery receipt (IDs, type, status, reason code, attempts, time).

A row's class is its event type's `data_class`. A row whose type is not registered has no class, and is never
exported.

**Rows**
- Each row is checked against the restriction watermark (`events_restrictions`) as it is written. A restricted
  entity is excluded whole. A restriction set mid-export therefore excludes that entity's remaining rows (REQ-42).
- Both exclusion counts go in the manifest.

**CSV**
- RFC 4180: `,` separators, `"` quoting where needed, CRLF line ends, UTF-8.
- **No BOM.** Every allowed column holds IDs and codes, which are ASCII, so the file is byte-stable for its sha256
  and readable as plain UTF-8 by every tool.
- **Neutralising (REQ-40):** a cell is prefixed with `'` if it starts with `=`, `+`, `-`, `@`, a tab or a CR. The same
  applies after leading whitespace, and after NFKC folding, so fullwidth and lookalike forms count too (`＝`, `＋`,
  `－`, `＠`, `﹦`, `−`).

**Bounded**
- A row cap: the default is 50,000 and it can be lowered with `--max-rows`. A capped export says `truncated: true`.
- Streaming: a 500-row cursor, rows hashed and written as they go.
- A budget of at most 5,000 rows per second, so sign-in p95 is unaffected (proved in the P2 tests).

**Files** go only under the gitignored export directory: `backend/exports/` by default, or `OPS_EXPORT_DIR`. Any
`--out` outside it, including `docs/`, is refused.

**Manifest (REQ-41):** one document per export in `contracts_export_manifests`. It records the report, rows,
classes, sha256, bytes, columns, operator, reason, the exclusion counts, `truncated` and the timing. It never holds
row contents.
"""
from __future__ import annotations

import asyncio
import csv
import hashlib
import io
import os
import time
import unicodedata
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

from .registry import REGISTRY

BACKEND = Path(__file__).resolve().parents[2]
EXPORT_DIR_ENV, DEFAULT_DIR = "OPS_EXPORT_DIR", BACKEND / "exports"
MANIFESTS = "contracts_export_manifests"
MAX_ROWS, BATCH, ROWS_PER_S = 50_000, 500, 5_000
DANGEROUS = ("=", "+", "-", "@", "\t", "\r", "\u2212")  # U+2212 MINUS SIGN does not fold to "-"
LEADING = " \n\u00a0\u3000\u200b\u200c\u200d\u2060\ufeff\u2028\u2029"  # whitespace and zero-width


def _iso(v) -> str:
    return v.astimezone(timezone.utc).isoformat() if isinstance(v, datetime) else ("" if v is None else str(v))


@dataclass(frozen=True)
class Report:
    name: str
    source: str
    classes: tuple[str, ...]
    columns: tuple[str, ...]
    row: Callable[[dict], list]


REPORTS = {r.name: r for r in (
    Report("dlq_summary", "events_dlq", ("ids_only",),
           ("entry_id", "consumer", "event_id", "entity_id", "type", "reason", "attempts", "state", "at"),
           lambda e: [e["_id"], e.get("consumer"), e.get("event_id"), e.get("entity_id"), e.get("type"),
                      e.get("reason"), e.get("attempts"), e.get("state"), _iso(e.get("at"))]),
    Report("receipt_outcomes", "events_receipts", ("ids_only",),
           ("receipt_id", "consumer", "event_id", "entity_id", "type", "status", "reason", "attempt", "updated_at"),
           lambda r: [r["_id"], r.get("consumer"), r.get("event_id"), r.get("entity_id"), r.get("type"),
                      r.get("status"), r.get("reason"), r.get("attempt"), _iso(r.get("updated_at"))]),
)}


def safe_cell(v) -> str:
    """REQ-40: the cell as literal text. A spreadsheet reads anything that starts with `= + - @`, a tab or a CR as a
    formula. That includes a start after leading whitespace or zero-width characters, and a start after NFKC folding
    (fullwidth and lookalike forms). Such a cell gets a leading `'`."""
    s = "" if v is None else str(v)
    rest = s.lstrip(LEADING)
    heads = (s[:1], unicodedata.normalize("NFKC", s[:1]), unicodedata.normalize("NFKC", rest[:1]))
    if any(x[:1] in DANGEROUS for x in heads if x):
        return "'" + s
    return s


def export_dir() -> Path:
    return Path(os.environ.get(EXPORT_DIR_ENV) or DEFAULT_DIR).resolve()


def _target(report: str, out: str | None, export_id: str) -> Path:
    root = export_dir()
    p = (root / f"{report}-{export_id}.csv") if not out else Path(out)
    p = (root / p).resolve() if not p.is_absolute() else p.resolve()
    if root not in p.parents:
        raise SystemExit(f"refused: --out must be inside the export directory {root} (gitignored)")
    return p


def run(db, report: str, operator: str, reason: str, out: str | None = None, max_rows: int | None = None,
        on_row: Callable[[int], None] | None = None) -> dict:
    """Write one export and record its manifest. `on_row(n)` is a test hook, called after row n is written."""
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        pass
    else:
        raise RuntimeError("exports never run inside a request or an event loop; use `ops export`")
    from modules.platform_events.producer import event_id  # noqa: PLC0415 - a ULID
    from modules.platform_events.restrictions import RESTRICTIONS, check_operator  # noqa: PLC0415
    from .versions import note_sync  # noqa: PLC0415
    check_operator(operator, reason)
    rep = REPORTS.get(report)
    if rep is None:
        raise SystemExit(f"refused: unknown report {report!r}; reports: {', '.join(REPORTS)}")
    cap = min(MAX_ROWS, max_rows or MAX_ROWS)
    export_id = "exp_" + event_id()[4:]
    path = _target(report, out, export_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    t0, started = time.monotonic(), datetime.now(timezone.utc)
    h, rows, size, truncated = hashlib.sha256(), 0, 0, False
    excluded = {"restricted": 0, "class": 0}
    classes: set[str] = set()
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\r\n", quoting=csv.QUOTE_MINIMAL)

    def emit(cells: list, f) -> int:
        buf.seek(0)
        buf.truncate()
        w.writerow([safe_cell(c) for c in cells])
        b = buf.getvalue().encode("utf-8")
        f.write(b)
        h.update(b)
        return len(b)

    with open(path, "wb") as f:
        size += emit(list(rep.columns), f)
        for doc in db[rep.source].find({}).sort("_id", 1).batch_size(BATCH):
            c = REGISTRY.get(doc.get("type")) if isinstance(doc.get("type"), str) else None
            row_class = doc.get("data_class") or (c.data_class if c else None)  # T15 P3: an adapted event's class
            if c is None or row_class not in rep.classes:
                excluded["class"] += 1
                continue
            note_sync(db, f"export:{report}", doc.get("type"), c.version)  # T15 P6 (REQ-53): read at the current version
            entity = doc.get("entity_id")
            if entity is None or db[RESTRICTIONS].find_one({"_id": entity}, {"_id": 1}) is not None:
                excluded["restricted"] += 1  # checked as the row is written: a mid-export restriction counts
                continue
            if rows >= cap:
                truncated = True
                break
            size += emit(rep.row(doc), f)
            rows += 1
            classes.add(row_class)
            if on_row is not None:
                on_row(rows)
            if rows % BATCH == 0:  # the budget: never faster than ROWS_PER_S
                ahead = rows / ROWS_PER_S - (time.monotonic() - t0)
                if ahead > 0:
                    time.sleep(ahead)
    manifest = {"_id": export_id, "report": report, "rows": rows, "classes": sorted(classes),
                "allowed_classes": list(rep.classes), "columns": list(rep.columns), "sha256": h.hexdigest(),
                "bytes": size, "file": path.name, "operator": operator, "reason": reason,
                "excluded": excluded, "truncated": truncated, "row_cap": cap, "bom": False,
                "started_at": started, "finished_at": datetime.now(timezone.utc),
                "duration_ms": round((time.monotonic() - t0) * 1000, 1)}
    db[MANIFESTS].insert_one(manifest)
    return manifest
