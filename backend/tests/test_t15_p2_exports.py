"""Tribe 15 P2 · CS-218: safe operator report exports (`ops export`).

REQ-39..REQ-42; JRN-34..JRN-36; Q-3, Q-4 (Q-9 re-checked by the P1 test).
Exported files go only to a per-test export directory (`OPS_EXPORT_DIR`), never into the repository.
"""
import asyncio
import csv
import hashlib
import io
import json
import re
import subprocess
import sys
import threading
import time
import unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from starlette.testclient import TestClient

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from modules.identity.tests.support import H, app, ident, worker_db_name  # noqa: E402,F401
from modules.platform_contracts import exports  # noqa: E402
from modules.platform_events import restrictions  # noqa: E402
from modules.platform_events.producer import event_id  # noqa: E402
from tests.test_t13_p2_consumer import make  # noqa: E402
from tests.test_t14_p1_replay import _p95, _sign_in_calls, cli  # noqa: E402

T = "identity.account_locked"
NOW = datetime.now(timezone.utc)
MANIFEST_KEYS = {"_id", "report", "rows", "classes", "allowed_classes", "columns", "sha256", "bytes", "file",
                 "operator", "reason", "excluded", "truncated", "row_cap", "bom", "started_at", "finished_at",
                 "duration_ms"}


@pytest.fixture(autouse=True)
def _export_dir(tmp_path, monkeypatch):
    monkeypatch.setenv(exports.EXPORT_DIR_ENV, str(tmp_path / "exports"))
    return tmp_path / "exports"


def receipts(db, entities, per=10, **extra):
    docs = []
    for a in entities:
        for i in range(per):
            e = event_id()
            docs.append({"_id": f"security_notice:{e}", "consumer": "security_notice", "event_id": e,
                         "entity_id": a, "type": T, "rev": i + 1, "status": "applied", "reason": "sent",
                         "attempt": 1, "updated_at": NOW, **extra})
    db.events_receipts.insert_many(docs)
    return docs


def read_csv(path):
    raw = Path(path).read_bytes()
    assert not raw.startswith(b"\xef\xbb\xbf")  # no BOM, by decision (see exports.py)
    rows = list(csv.reader(io.StringIO(raw.decode("utf-8"), newline="")))
    return raw, rows[0], rows[1:]


def export(db, report="receipt_outcomes", **kw):
    m = exports.run(db, report, "tests", "t15 p2", **kw)
    return m, exports.export_dir() / m["file"]


# ---- JRN-34, REQ-39, REQ-41: only allowed classes; the manifest records everything but the rows


def test_jrn34_export_holds_only_allowed_classes_and_a_manifest_without_row_contents(ident, _export_dir):
    db, _, _ = ident
    accs = make(db, 5)
    docs = receipts(db, accs, per=4)
    db.events_receipts.insert_one({**docs[0], "_id": "security_notice:evt_X", "type": "identity.debug_dump"})
    db.events_dlq.insert_one({"_id": "relay:evt_Y", "consumer": "relay", "type": None, "entity_id": None,
                              "reason": "contract_violation", "state": "open", "at": NOW})
    r = cli("export", "receipt_outcomes", "--operator", "tests", "--reason", "jrn34")
    assert r.returncode == 0, r.stderr
    m = json.loads(r.stdout)["export"]
    raw, head, rows = read_csv(_export_dir / m["file"])
    assert head == list(exports.REPORTS["receipt_outcomes"].columns) and len(rows) == 20 == m["rows"]
    assert {row[4] for row in rows} == {T} and m["classes"] == ["ids_only"] and m["excluded"]["class"] == 1
    assert hashlib.sha256(raw).hexdigest() == m["sha256"] and m["bytes"] == len(raw)
    stored = db.contracts_export_manifests.find_one({"_id": m["_id"]})
    assert set(stored) == MANIFEST_KEYS
    blob = json.dumps(stored, default=str)
    assert not any(d["event_id"] in blob or d["entity_id"] in blob for d in docs)  # no row contents
    m2, path2 = export(db, "dlq_summary")
    assert m2["rows"] == 0 and m2["excluded"]["class"] == 1  # an unclassified (unregistered) row never leaves
    for bad in (["--operator", "a@b.example", "--reason", "x"], ["--operator", "t", "--reason", "x@y"],
                ["--operator", "t", "--reason", "x", "--out", str(BACKEND.parent / "docs" / "evidence" / "x.csv")],
                ["--operator", "t", "--reason", "x", "--out", "../../escape.csv"]):
        assert cli("export", "receipt_outcomes", *bad).returncode != 0
    assert cli("export", "no_such_report", "--operator", "t", "--reason", "x").returncode != 0
    assert not list((BACKEND.parent / "docs").rglob("*.csv"))

    async def inside_a_loop():
        return exports.run(db, "dlq_summary", "tests", "x")
    with pytest.raises(RuntimeError, match="never run inside a request"):
        asyncio.run(inside_a_loop())


# ---- JRN-35, REQ-40, Q-3: 50 hostile values, each opens as literal text

HOSTILE = [
    "=1+1", "=HYPERLINK(\"http://x\",\"y\")", "+1", "-1", "@SUM(A1)", "\t=1", "\r=1", "=cmd|' /C calc'!A0",
    "+cmd", "-2+3", "@", "=", "+", "-", "\t", "\r", "\tplain", "\rplain", "=1\n=2", "-\n-",
    "＝1+1", "＋1", "－1", "＠SUM(A1)", "﹦1", "﹢1", "﹣1", "﹫x", "−1", " =1", "  +1", "\u00a0=1", "\u3000=1",
    "\u200b=1", "\ufeff=1", "\n=1", "\u2028=1", "a\n=b", "safe, \"quoted\"", "line1\r\nline2",
    "\"=1\"", "'=1", "x=1", "1-2", "ok@ok", "=\"", "+\n", "-\r", "@\t", "=1,2",
]


def formula_like(cell: str) -> bool:
    """What a spreadsheet would read as a formula: a dangerous first character, after whitespace or zero-width
    characters, after NFKC folding, with no leading `'`."""
    if cell.startswith("'"):
        return False
    rest = cell.lstrip(exports.LEADING)
    heads = (cell[:1], unicodedata.normalize("NFKC", cell[:1]), unicodedata.normalize("NFKC", rest[:1]))
    return any(h[:1] in exports.DANGEROUS for h in heads if h)


def test_jrn35_q3_fifty_hostile_values_open_as_literal_text(ident, _export_dir):
    db, _, _ = ident
    assert len(HOSTILE) == 50 and len(set(HOSTILE)) == 50
    [acc] = make(db, 1)
    db.events_dlq.insert_many([{"_id": f"security_notice:{event_id()}", "consumer": "security_notice",
                                "event_id": event_id(), "entity_id": acc, "type": T, "reason": v, "attempts": 0,
                                "state": "open", "at": NOW, "i": i} for i, v in enumerate(HOSTILE)])
    m, path = export(db, "dlq_summary")
    raw, head, rows = read_csv(path)
    by_order = {d["_id"]: d["i"] for d in db.events_dlq.find({}, {"i": 1})}
    got = {by_order[row[0]]: row[5] for row in rows}
    formulas = sum(formula_like(c) for row in rows for c in row)
    mismatched = [i for i, v in enumerate(HOSTILE) if got[i] not in (v, "'" + v)]
    neutralised = sum(1 for i, v in enumerate(HOSTILE) if got[i] == "'" + v)
    print("Q-3", {"hostile": 50, "neutralised": neutralised, "kept_literal": 50 - neutralised,
                  "formula_cells": formulas, "round_trip_mismatches": len(mismatched), "rows": len(rows)})
    assert m["rows"] == 50 and formulas == 0 and mismatched == []
    assert all(got[i] == "'" + v for i, v in enumerate(HOSTILE) if formula_like(v))  # each risky one prefixed
    assert got[HOSTILE.index("x=1")] == "x=1" and got[HOSTILE.index("ok@ok")] == "ok@ok"  # safe ones untouched
    assert raw.count(b"\r\n") >= 51  # RFC 4180 CRLF rows; embedded newlines are inside quotes


# ---- JRN-36, REQ-42, Q-4: 1,000 rows, 50 restricted entities (5 restricted mid-export): 0 restricted rows out


def test_jrn36_q4_restricted_entities_never_exported_even_mid_export(ident, _export_dir):
    db, _, _ = ident
    accs = make(db, 100)
    receipts(db, accs, per=10)  # 1,000 rows; event IDs grow with entity order, so later entities sort later
    before, mid = accs[:45], accs[95:]
    for a in before:
        restrictions.restrict(db, a, "privacy_request", "tests")
    hooked = {}

    def on_row(n):
        if n == 200 and not hooked:
            hooked["at"] = n
            for a in mid:
                restrictions.restrict(db, a, "privacy_request", "tests")
    m, path = export(db, on_row=on_row)
    _, _, rows = read_csv(path)
    restricted = set(before) | set(mid)
    leaked = [r for r in rows if r[3] in restricted]
    print("Q-4", {"rows_total": 1000, "restricted_entities": len(restricted), "restricted_mid_export": len(mid),
                  "exported": m["rows"], "excluded_restricted": m["excluded"]["restricted"],
                  "restricted_rows_exported": len(leaked)})
    assert leaked == [] and m["rows"] == 500 and m["excluded"]["restricted"] == 500
    assert hooked["at"] == 200


# ---- privacy of the files, the cap, and the export budget against sign-in


PII = [re.compile(p) for p in (r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}",
                               r"(?<![A-Za-z0-9])\d{6}(?![A-Za-z0-9])", r"\b\d{1,3}(?:\.\d{1,3}){3}\b",
                               r"eyJ[A-Za-z0-9_-]{8,}", r"(?i)bearer\s")]
TIME = re.compile(r"\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[+-]\d{2}:\d{2}|Z)?")


def test_exports_hold_no_email_name_code_token_or_ip_and_respect_the_cap(ident):
    db, _, _ = ident
    accs = make(db, 30)
    receipts(db, accs, per=5)
    emails = [a["email"] for a in db.identity_accounts.find({}, {"email": 1}) if a.get("email")]
    texts = []
    for report in exports.REPORTS:
        m, path = export(db, report)
        texts.append(TIME.sub("<t>", path.read_text()))
    capped, _ = export(db, max_rows=40)
    assert capped["rows"] == 40 and capped["truncated"] is True
    blob = "\n".join(texts)
    hits = [p.pattern for p in PII if p.search(blob)]
    assert hits == [] and not any(e.split("@")[0] in blob for e in emails)


@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_export_budget_leaves_sign_in_p95_unaffected(ident):
    db, sink, _ = ident
    accs = make(db, 200)
    receipts(db, accs, per=100)  # 20,000 rows: about 4 s at the 5,000 rows/s budget
    with TestClient(app(), headers=H) as tc:
        before = _sign_in_calls(tc, sink, "xpbefore")
        proc = subprocess.Popen([sys.executable, "-m", "modules.platform_events.ops", "export", "receipt_outcomes",
                                 "--operator", "tests", "--reason", "budget", "--db", worker_db_name()],
                                cwd=BACKEND, stdout=subprocess.PIPE, text=True)
        time.sleep(0.3)
        during = _sign_in_calls(tc, sink, "xpduring")
        running = proc.poll() is None
        out, _ = proc.communicate(timeout=60)
    m = json.loads(out)["export"]
    delta = _p95(during) - _p95(before)
    print("budget", {"rows": m["rows"], "duration_ms": m["duration_ms"], "rows_per_s":
                     round(m["rows"] / (m["duration_ms"] / 1000)), "p95_before_ms": round(_p95(before), 2),
                     "p95_during_ms": round(_p95(during), 2), "delta_ms": round(delta, 2),
                     "export_still_running_after_calls": running})
    assert m["rows"] == 20_000 and m["rows"] / (m["duration_ms"] / 1000) <= exports.ROWS_PER_S * 1.05
    assert running and delta <= 20  # the export overlapped every call; the Q-5 Must: +20 ms
