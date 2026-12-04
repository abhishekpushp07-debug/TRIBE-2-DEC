"""JRN-10 (Tribe 10 P4): OpenAPI additive diff against T9-C1, and differential reads old vs new, including data
restored from a dump.

  cd /app/backend && /etc/supervisor/emergent-env-exec /root/.venv/bin/python \
      ../docs/evidence/tribe/phase-010/tools/compat.py --old-port 8002 --new-port 8001 --old-tree /tmp/t10_old --out FILE

- **OpenAPI:** each path, operation, schema and property in the T9-C1 contract must still be in the new one with the
  same type. A request property must not become newly required. Anything else counts as breaking.
- **Differential reads:** the same fixture documents go through the T9-C1 readers (run from the old worktree) and the
  current readers (`is_locked`, `Account.from_mongo().age_state`, the Devices `entry().device`). Values both binaries
  know must read the same. Unknown values must read the same or more restrictively in the new binary.
- **Dump:** the fixtures are written to the test collection `t10_p4_fixture`, `mongodump`ed, `mongorestore`d into
  `t10_p4_restored`, and read back. Both collections and the dump directory are removed at the end. Hosts and
  connection strings come from the environment and are never printed.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import urlunsplit

sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv  # noqa: E402

load_dotenv("/app/backend/.env")
import httpx  # noqa: E402
from pymongo import MongoClient  # noqa: E402

READER = r'''
import json, sys
from datetime import datetime, timezone
from modules.identity import accounts, devices, security
out = []
now = datetime.now(timezone.utc)
for doc in json.load(sys.stdin):
    if doc["kind"] == "account":
        a = doc["doc"]
        out.append({"id": a["_id"], "locked": security.is_locked(a), "age": accounts.Account.from_mongo(a).age_state})
    else:
        s = doc["doc"]
        out.append({"id": s["_id"], "device": devices.entry(s, "ses_other", now)["device"]})
print(json.dumps(out))
'''
FIXTURES = [
    {"kind": "account", "doc": {"_id": "acc_T10P4V0", "age_state": "AGE_DECLARED", "primary_identity": "x"}},
    {"kind": "account", "doc": {"_id": "acc_T10P4V1", "age_state": "AGE_DECLARED", "security_state": "ACTIVE",
                                "security_version": 0, "identities_version": 0, "schema_v": 1}},
    {"kind": "account", "doc": {"_id": "acc_T10P4LK", "age_state": "AGE_DECLARED", "security_state": "LOCKED",
                                "security_version": 3}},
    {"kind": "account", "doc": {"_id": "acc_T10P4UK", "age_state": "TEEN_VERIFIED", "security_state": "SUSPENDED_V2"}},
    {"kind": "session", "doc": {"_id": "ses_T10P4IOS", "device": "ios", "account_id": "acc_T10P4V0"}},
    {"kind": "session", "doc": {"_id": "ses_T10P4UK", "device": "hologram", "account_id": "acc_T10P4V0"}},
]
RESTRICTIVE = {"locked": {False: 0, True: 1}, "age": {"AGE_DECLARED": 0, "AGE_UNCONFIRMED": 1},
               "device": {"ios": 0, "android": 0, "web": 0, "unknown": 1}}


def reads(tree: str, fixtures: list) -> list:
    p = subprocess.run(["/root/.venv/bin/python", "-c", READER], cwd=f"{tree}/backend", input=json.dumps(fixtures),
                       capture_output=True, text=True, timeout=60)
    if p.returncode:
        raise SystemExit(p.stderr[-400:])
    return json.loads(p.stdout.strip().splitlines()[-1])


def compare(old: list, new: list) -> dict:
    same, stricter, looser = [], [], []
    for o, n in zip(old, new):
        for k in o:
            if k == "id":
                continue
            if o[k] == n[k]:
                same.append(f"{o['id']}.{k}")
            elif RESTRICTIVE[k].get(n[k], 1) >= RESTRICTIVE[k].get(o[k], 1):
                stricter.append(f"{o['id']}.{k}: {o[k]} -> {n[k]}")
            else:
                looser.append(f"{o['id']}.{k}: {o[k]} -> {n[k]}")
    return {"same": len(same), "stricter": stricter, "looser": looser}


def openapi_diff(old: dict, new: dict) -> dict:
    breaking = []
    for path, ops in old.get("paths", {}).items():
        for method in ops:
            if method not in new.get("paths", {}).get(path, {}):
                breaking.append(f"removed {method.upper()} {path}")
    os_, ns = old.get("components", {}).get("schemas", {}), new.get("components", {}).get("schemas", {})
    for name, sch in os_.items():
        if name not in ns:
            breaking.append(f"removed schema {name}")
            continue
        for prop, spec in sch.get("properties", {}).items():
            np_ = ns[name].get("properties", {}).get(prop)
            if np_ is None:
                breaking.append(f"removed {name}.{prop}")
            elif {k: spec.get(k) for k in ("type", "$ref", "anyOf", "items")} != {k: np_.get(k) for k in ("type", "$ref", "anyOf", "items")}:
                breaking.append(f"type of {name}.{prop} changed")
        newly = set(ns[name].get("required", [])) - set(sch.get("required", []))
        if newly and not name.endswith("Out"):
            breaking.append(f"{name} newly requires {sorted(newly)}")
    added_paths = sorted(set(new.get("paths", {})) - set(old.get("paths", {})))
    return {"breaking": breaking, "additive": not breaking, "paths_old": len(old.get("paths", {})),
            "paths_new": len(new.get("paths", {})), "added_paths": added_paths,
            "identical": old.get("paths") == new.get("paths") and os_ == ns}


def main(a) -> dict:
    base = {k: urlunsplit(("http", f"localhost:{p}", "", "", "")) for k, p in (("old", a.old_port), ("new", a.new_port))}
    spec = {k: httpx.get(v + "/api/openapi.json", timeout=30).json() for k, v in base.items()}
    res = {"openapi": openapi_diff(spec["old"], spec["new"])}
    res["reads_direct"] = compare(reads(a.old_tree, FIXTURES), reads("/app", FIXTURES))
    c = MongoClient(os.environ["MONGO_URL"])
    db = c[os.environ["DB_NAME"]]
    tmp = tempfile.mkdtemp(prefix="t10dump")
    try:
        db.t10_p4_fixture.insert_many([{**f["doc"], "_fixture_kind": f["kind"]} for f in FIXTURES])
        uri = os.environ["MONGO_URL"]
        dump = subprocess.run(["mongodump", f"--uri={uri}", f"--db={db.name}", "--collection=t10_p4_fixture",
                               f"--out={tmp}"], capture_output=True, text=True, timeout=60)
        rest = subprocess.run(["mongorestore", f"--uri={uri}", f"--nsFrom={db.name}.t10_p4_fixture",
                               f"--nsTo={db.name}.t10_p4_restored", tmp], capture_output=True, text=True, timeout=60)
        restored = [{"kind": d.pop("_fixture_kind"), "doc": d} for d in db.t10_p4_restored.find({}).sort("_id", 1)]
        res["dump"] = {"mongodump_exit": dump.returncode, "mongorestore_exit": rest.returncode,
                       "restored_docs": len(restored)}
        res["reads_restored"] = compare(reads(a.old_tree, restored), reads("/app", restored))
    finally:
        db.t10_p4_fixture.drop()
        db.t10_p4_restored.drop()
        shutil.rmtree(tmp, ignore_errors=True)
        res["cleanup"] = {"collections_dropped": not ({"t10_p4_fixture", "t10_p4_restored"} & set(db.list_collection_names())),
                          "dump_dir_removed": not os.path.exists(tmp)}
    return res


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--old-port", type=int, required=True)
    ap.add_argument("--new-port", type=int, required=True)
    ap.add_argument("--old-tree", required=True)
    ap.add_argument("--out")
    r = main(ap.parse_args())
    text = json.dumps(r, indent=1)
    if ap.parse_args().out:
        open(ap.parse_args().out, "w").write(text)
    print(text)
