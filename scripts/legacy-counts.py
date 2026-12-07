"""P001 (REQ-1004, JRN-1004): read-only legacy Mongo counts. It prints counts and digests only, never IDs, emails or values.

Run it from /app/backend so its .env is read:
    cd /app/backend && python /app/scripts/legacy-counts.py

- real_accounts: documents in identity_accounts
- tombstones: profile_records whose _id is not a live account (the erasure tombstones)
- real_docs_sha256: a digest of the real accounts' identity_accounts and identity_identities documents, sorted. If it is
  equal before and after, zero real-account documents changed.
It makes no writes: it uses find, count_documents and estimated_document_count only.
"""
import hashlib
import json
import os

from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv(".env")
db = MongoClient(os.environ["MONGO_URL"], serverSelectionTimeoutMS=5000)[os.environ["DB_NAME"]]
acc_ids = sorted(a["_id"] for a in db.identity_accounts.find({}, {"_id": 1}))
docs = [db.identity_accounts.find_one({"_id": i}) for i in acc_ids]
docs += sorted(db.identity_identities.find({}), key=lambda x: str(x["_id"]))
digest = hashlib.sha256(json.dumps(docs, sort_keys=True, default=str).encode()).hexdigest()
out = {
    "real_accounts": len(acc_ids),
    "identities": db.identity_identities.count_documents({}),
    "tombstones": db.profile_records.count_documents({"_id": {"$nin": acc_ids}}),
    "profile_records_total": db.profile_records.estimated_document_count(),
    "real_docs_sha256": digest[:16],
    "collections_nonempty": sum(1 for n in db.list_collection_names() if db[n].estimated_document_count()),
}
print(json.dumps(out, sort_keys=True))
