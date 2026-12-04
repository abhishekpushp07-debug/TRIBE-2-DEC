"""T15 batch A helpers: harness DB fixtures for the contract gate, runtime violation and exports."""
import json
import os
import subprocess
from datetime import datetime, timezone

from t13 import PY, CWD, harness_name, run_harness, drop  # noqa: F401
from shared_mongo import client as shared_client


def mdb(dbn):
    assert dbn.startswith("tribe_harness_tscheck_")
    return shared_client(True)[dbn]


def ops_rc(*args, env=None):
    r = subprocess.run([PY, "-m", "modules.platform_events.ops", *args], cwd=CWD, capture_output=True, text=True,
                       timeout=120, env={**os.environ, **(env or {})})
    try:
        out = json.loads(r.stdout) if r.stdout.strip() else {}
    except ValueError:
        out = {"raw": r.stdout[-300:]}
    return r.returncode, out, r.stderr[-400:]


def ent_id():
    from modules.platform_events.producer import event_id
    return "acc_" + event_id()[4:]


def now():
    return datetime.now(timezone.utc)
