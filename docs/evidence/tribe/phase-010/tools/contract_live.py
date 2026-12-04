"""JRN-11 live (Tribe 10 P5): the contraction gate on a synthetic deprecated field in a preview test collection.

  cd /app/backend && /etc/supervisor/emergent-env-exec /root/.venv/bin/python \
      ../docs/evidence/tribe/phase-010/tools/contract_live.py --old-port 8002 --out FILE

- Synthetic only: the collection `t10_synth_contract` (300 documents, 200 carrying `t10_legacy_note`). The
  collection, its archive records and its ledger record are removed at the end.
- **Four refusals, each expected `blocked` with its proof named:** no approval; no archive (retention 0); one runtime
  read during the window; code still referencing the field. The code case uses an extra scan root holding one file
  that names the field.
- **Then all three proofs:** archive first, then the field is removed.
- **Approval:** a temporary git repository holds the committed approval for this synthetic ID. The same convention
  is used for real approvals under `docs/approvals/`.
- **Rollback:** the T9-C1 binary keeps serving the same database (one request per second for 5 s), and the field
  stays gone. `run` and `resume` refuse, and `restore` without its own approval refuses.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlunsplit

sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv  # noqa: E402

load_dotenv("/app/backend/.env")
import httpx  # noqa: E402
from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402

from modules.platform_schema import contract as ct  # noqa: E402
from modules.platform_schema import ledger, runner  # noqa: E402
from modules.platform_schema.spec import Migration  # noqa: E402

FIELD, COLL = "t10_legacy_note", "t10_synth_contract"
M = Migration(id="platform_schema.9300_contract_synthetic_note", kind="contract", collection=COLL,
              description="remove the synthetic deprecated note", removes=(FIELD,), retention_days=30)


def approve(repo: Path, suffix: str = "") -> None:
    a = repo / "docs" / "approvals"
    a.mkdir(parents=True, exist_ok=True)
    (a / f"{M.id}{suffix}.md").write_text(f"# Approval: {M.id}{suffix}\nSynthetic proof (Tribe 10 P5).\n")
    subprocess.run(["git", "-C", str(repo), "add", "-A"], check=True)
    subprocess.run(["git", "-C", str(repo), "-c", "user.email=" + "@".join(("e1", "example.com")), "-c", "user.name=e1", "commit", "-qm", "approve"], check=True)


async def main(a) -> dict:
    client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=4)
    d = client[os.environ["DB_NAME"]]
    repo, code = Path(tempfile.mkdtemp(prefix="t10appr")), Path(tempfile.mkdtemp(prefix="t10code"))
    subprocess.run(["git", "init", "-q", str(repo)], check=True)
    roots = (*ct.CODE_ROOTS, code)  # the real code plus one extra root for the "still referenced" case
    res: dict = {"tries": []}
    try:
        await d[COLL].drop()
        await d[COLL].insert_many([{"_id": f"syn_{i:04d}", "kept": i, **({FIELD: f"note {i}"} if i % 3 else {})} for i in range(300)])
        await d[ledger.COLL].delete_one({"_id": M.id})
        await ledger.sync(d, (M,))
        r = await ct.contract(d, M, 2.0, roots, repo)
        res["tries"].append({"case": "no approval", **r})
        approve(repo)
        r = await ct.contract(d, Migration(**{**M.__dict__, "retention_days": 0}), 2.0, roots, repo)
        res["tries"].append({"case": "no archive", **r})

        async def one_read():
            await asyncio.sleep(0.5)
            await d[COLL].find_one({FIELD: {"$exists": True}})
        r, _ = await asyncio.gather(ct.contract(d, M, 2.0, roots, repo), one_read())
        res["tries"].append({"case": "one runtime read in the window", **r})
        (code / "still_reads.py").write_text(f"def show(doc):\n    return doc.get('{FIELD}')\n")
        r = await ct.contract(d, M, 2.0, roots, repo)
        res["tries"].append({"case": "code still references it", **r})
        res["field_docs_while_blocked"] = await d[COLL].count_documents({FIELD: {"$exists": True}})
        (code / "still_reads.py").unlink()
        r = await ct.contract(d, M, 5.0, roots, repo)
        res["tries"].append({"case": "all three proofs", **r})
        rec = await ledger.get(d, M.id)
        res["record"] = {"state": rec["state"], "attempt": rec["attempt"], "contracted": rec["notes"].get("contracted"),
                         "archived": rec["notes"].get("archived"), "removed": rec["notes"].get("removed"),
                         "runtime": rec["notes"]["proofs"]["runtime"], "approval": rec["notes"]["proofs"]["approval"]["ok"],
                         "retain_until": str(rec["notes"].get("retain_until"))}
        res["archive_records"] = await d[ct.ARCHIVE].count_documents({"migration": M.id})
        base = urlunsplit(("http", f"localhost:{a.old_port}", "", "", ""))
        async with httpx.AsyncClient(base_url=base, timeout=10) as c:  # a release rollback: the T9-C1 binary serves on
            codes = []
            for _ in range(5):
                codes.append((await c.get("/api/v1/release")).status_code)
                await asyncio.sleep(1)
        res["rollback"] = {"old_binary_requests": codes, "field_docs_after": await d[COLL].count_documents({FIELD: {"$exists": True}}),
                           "contract_again": await ct.contract(d, M, 0.5, roots, repo),
                           "run": await runner.run_one(d, M), "resume": await runner.resume(d, M),
                           "restore_without_approval": await ct.restore(d, M, repo)}
        res["kept_field_untouched"] = await d[COLL].count_documents({"kept": {"$exists": True}})
    finally:
        await d[COLL].drop()
        await d[ct.ARCHIVE].delete_many({"migration": M.id})
        await d[ledger.COLL].delete_one({"_id": M.id})
        res["cleanup"] = {"collection_dropped": COLL not in await d.list_collection_names(),
                          "archive_records_left": await d[ct.ARCHIVE].count_documents({"migration": M.id}),
                          "ledger_record_deleted": await ledger.get(d, M.id) is None,
                          "profiling": (await d.command({"profile": -1}))["was"]}
        client.close()
    return res


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--old-port", type=int, required=True)
    ap.add_argument("--out")
    args = ap.parse_args()
    out = asyncio.run(main(args))
    text = json.dumps(out, indent=1, default=str)
    if args.out:
        open(args.out, "w").write(text)
    print(text)
