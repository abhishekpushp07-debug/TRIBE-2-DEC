"""T21 P0 (D-99 ruling 2): delete the test-address accounts on preview with the audited rule. IDs/counts only.
usage: python e1_tests/t21_p0_purge.py [--apply]"""
import json
import os
import sys

sys.path.insert(0, "/app/backend")
os.chdir("/app/backend")
from e1_tests import devhelp  # noqa: E402
from tests.harness.account_guard import TEST_ADDRESS, _db, is_test_address  # noqa: E402

COLLS = ["identity_accounts", "identity_sessions", "identity_identities", "identity_deletions", "profile_records",
         "storage_assets", "identity_audit"]


def counts():
    c, d = _db()
    try:
        names = set(d.list_collection_names())
        missing = [n for n in COLLS if n not in names]
        accs = list(d.identity_accounts.find({}, {"email": 1}))
        test = [a["_id"] for a in accs if is_test_address(a.get("email"))]
        other = sorted(a["_id"] for a in accs if not is_test_address(a.get("email")))
        tomb = {p["_id"] for p in d.profile_records.find({}, {"_id": 1})} - {a["_id"] for a in accs}
        with_del = d.identity_deletions.count_documents({"_id": {"$in": sorted(tomb)}})
        return {"collections_queried": [n for n in COLLS if n in names], "missing": missing,
                "accounts": len(accs), "test_address": len(test), "not_test": len(other), "not_test_ids": other,
                "sessions_of_test": d.identity_sessions.count_documents({"account_id": {"$in": test}}),
                "identities_of_test": d.identity_identities.count_documents({"account_id": {"$in": test}}),
                "assets_of_test": d.storage_assets.count_documents({"owner": {"$in": test}}),
                "profile_records_of_test": d.profile_records.count_documents({"_id": {"$in": test}}),
                "profile_records_without_account": len(tomb), "of_which_with_deletion_record": with_del,
                "audit_purge_rows": d.identity_audit.count_documents({"action": "test_hygiene:purge"})}, test
    finally:
        c.close()


before, ids = counts()
dry = devhelp.purge_test_accounts(ids, operator="E1", reason="T21 P0 test-address purge (D-99 ruling 2), dry run",
                                  dry_run=True)
res = None
if "--apply" in sys.argv:
    res = devhelp.purge_test_accounts(ids, operator="E1", reason="T21 P0 test-address purge (D-99 ruling 2)")
after, _ = counts()
print(json.dumps({"rule": TEST_ADDRESS.pattern, "before": before, "dry_run": dry, "applied": res, "after": after},
                 indent=1))
