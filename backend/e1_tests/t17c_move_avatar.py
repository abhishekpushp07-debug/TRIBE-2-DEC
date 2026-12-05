"""T17-C fixture helper: move the tscheck JRN-74 served avatar (no provider write) from its tscheck owner to another
tscheck account, so JRN-77 can run without spending storage writes. Touches only tscheck rows."""
import sys

sys.path.insert(0, "/app/backend/e1_tests")
sys.path.insert(0, "/app/backend")
import t17  # noqa: E402

AID = "ast_01M9247FMX0X279YRSANPCDXS9"


def main(email_in: str):
    d = t17.sdb()
    new_owner = d.identity_identities.find_one({"email": email_in})["account_id"]
    a = d.storage_assets.find_one({"_id": AID})
    old = a["owner"]
    src = d.profile_records.find_one({"_id": old}) or d.profile_records.find_one({"fields.avatar.value": AID})
    email = (d.identity_identities.find_one({"account_id": new_owner}) or {}).get("email", "")
    assert email.startswith("delivered+t17c"), "only tscheck accounts"
    fields = dict(src["fields"])
    if old != new_owner:
        d.profile_records.update_one({"_id": old}, {"$set": {"fields.avatar.value": None}, "$inc": {"profile_rev": 1}})
    import secrets
    d.profile_records.update_one({"_id": new_owner}, {"$set": {"fields": fields, "profile_rev": 1, "policy_epoch": 1,
                                 "updated_at": src["updated_at"], "created_at": src["created_at"]},
                                 "$setOnInsert": {"handle": "pf_" + secrets.token_hex(10)}}, upsert=True)
    d.storage_assets.update_one({"_id": AID}, {"$set": {"owner": new_owner}})
    print("moved", AID, old, "->", new_owner)


if __name__ == "__main__":
    main(sys.argv[1])
