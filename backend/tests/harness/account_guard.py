"""Tribe 21 P0 (D-99): test-data hygiene for the shared preview database.

- **Match rule** (`TEST_ADDRESS`): an account is a test account only if its address is on a known test sink: Resend's
  reserved sink (`delivered+…@resend.dev`, `bounced+…`, `complained+…`), or the reserved example and invalid
  domains (RFC 2606: `example.com|net|org`, `.invalid`, `.test`). Nothing else is ever touched.
- **Session guard:** at session start the controller snapshots every `identity_accounts._id`. The shared helpers
  (`e1_tests/devhelp.make_account(s)`) also append the IDs they create to the session ledger. At session end the guard
  sweeps the accounts *created during this session* (new IDs plus ledger IDs, tracked by ID) that still exist **and**
  match the rule, through the audited purge (`devhelp.purge_test_accounts`), and writes one `identity_audit` row
  `test_hygiene:session_sweep` with the counts. An account created during the session that is not on a test sink is
  kept and counted (`kept_not_test`).
"""
from __future__ import annotations

import json
import os
import re
from pathlib import Path

TEST_ADDRESS = re.compile(r"^((delivered|bounced|complained)\+[^@\s]+@resend\.dev"
                          r"|[^@\s]+@example\.(com|net|org)|[^@\s]+@[^@\s]+\.(invalid|test))$", re.IGNORECASE)
LEDGER_ENV = "TRIBE_ACCOUNT_LEDGER"


def is_test_address(email: str | None) -> bool:
    return bool(email) and TEST_ADDRESS.match(email) is not None


def _db():
    from dotenv import load_dotenv  # noqa: PLC0415
    from pymongo import MongoClient  # noqa: PLC0415
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    c = MongoClient(os.environ["MONGO_URL"], serverSelectionTimeoutMS=5000)
    return c, c[os.environ["DB_NAME"]]


def record(ids) -> None:
    """Called by the shared helpers for every account they create (any process of the session)."""
    led = os.environ.get(LEDGER_ENV)
    if led and ids:
        with open(Path(led) / "created.jsonl", "a") as fh:
            fh.write(json.dumps(list(ids)) + "\n")


def start(ledger_dir: Path) -> None:
    ledger_dir.mkdir(parents=True, exist_ok=True)
    c, d = _db()
    try:
        ids = [a["_id"] for a in d.identity_accounts.find({}, {"_id": 1})]
    finally:
        c.close()
    (ledger_dir / "start.json").write_text(json.dumps(ids))
    (ledger_dir / "created.jsonl").write_text("")
    os.environ[LEDGER_ENV] = str(ledger_dir)


def created_ids(ledger_dir: Path) -> set[str]:
    before = set(json.loads((ledger_dir / "start.json").read_text()))
    c, d = _db()
    try:
        now = {a["_id"] for a in d.identity_accounts.find({}, {"_id": 1})}
    finally:
        c.close()
    rec = set()
    for line in (ledger_dir / "created.jsonl").read_text().splitlines():
        rec |= set(json.loads(line))
    return (now - before) | (rec & now)


def finish(ledger_dir: Path, operator: str = "pytest-session-guard") -> dict:
    from e1_tests import devhelp  # noqa: PLC0415
    ids = sorted(created_ids(ledger_dir))
    out = devhelp.purge_test_accounts(ids, operator=operator, reason="session-end sweep (D-99)",
                                      action="test_hygiene:session_sweep")
    os.environ.pop(LEDGER_ENV, None)
    return out
