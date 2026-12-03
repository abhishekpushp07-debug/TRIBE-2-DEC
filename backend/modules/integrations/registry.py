"""The one canonical provider registry (Tribe 7 P1, CS-229, REQ-1..REQ-3).

Every outside service enters through an entry here. Each entry records:
- its purpose;
- the data classes it sends and receives;
- its requested scopes, and the declared minimum they must stay within;
- region and account owner;
- status;
- its kill-switch flag (a Tribe 5 flag key; flag on = the provider may be used);
- custody notes for exit.

The module validates itself on import. A scope outside the declared minimum, a missing or unknown kill-switch flag, a
duplicate key or an unknown status refuses startup.

  python -m modules.integrations.registry      # JSON listing (JRN-1)
"""
from __future__ import annotations

import json
import sys
from dataclasses import asdict, dataclass, field

from modules.platform_flags.registry import BY_KEY as FLAGS

STATUSES = ("active", "planned", "blocked")


class ProviderRegistryError(RuntimeError):
    pass


@dataclass(frozen=True)
class Provider:
    key: str
    purpose: str
    data_sent: tuple[str, ...]
    data_received: tuple[str, ...]
    scopes: tuple[str, ...]          # what the integration requests
    min_scopes: tuple[str, ...]      # the declared minimum: `scopes` must stay within it
    region: str
    owner: str                       # whose account holds the credential
    status: str
    kill_switch: str                 # Tribe 5 flag key
    custody: str                     # what to revoke and delete on exit
    status_note: str = ""
    webhook: bool = False            # accepts verified webhooks at /api/v1/integrations/webhooks/{key}
    credential_env: tuple[str, ...] = ()   # env var NAMES only, never values
    stored_refs: tuple[str, ...] = ()       # collections that hold references to this provider
    settings: dict = field(default_factory=dict)
    test_only: bool = False


PROVIDERS: tuple[Provider, ...] = (
    Provider("emergent.email", "Transactional email (managed Resend, D-15)", ("email address", "message body"),
             ("delivery status",), (), (), "Emergent-managed", "Emergent", "active", "integrations.emergent_email",
             "No key held by Tribe; stop sends, delete queued messages"),
    Provider("emergent.push", "Push notifications with neutral content (D-15)", ("device token", "neutral text"),
             ("delivery receipt",), (), (), "Emergent-managed", "Emergent", "planned", "integrations.emergent_push",
             "Delete stored device tokens; unregister"),
    Provider("google.signin", "Sign in with Google (Emergent-managed Google Auth, D-02)", ("one-time session id",),
             ("Google subject", "verified email"), ("openid", "email"), ("openid", "email", "profile"), "Emergent-managed",
             "Emergent", "active", "integrations.google_signin",
             "Stop the server exchange; unlink stored Google subjects"),
    Provider("aws.s3", "User content storage in the owner's bucket (D-27)", ("user files",), ("object metadata",),
             ("s3:PutObject", "s3:GetObject", "s3:DeleteObject"), ("s3:PutObject", "s3:GetObject", "s3:DeleteObject"),
             "owner-chosen region", "Owner (AWS)", "blocked", "integrations.aws_s3",
             "Revoke the IAM key; delete or transfer objects per retention", status_note="needs owner account"),
    Provider("video", "Short video processing", ("video files",), ("renditions", "status"), (), (), "TBD", "Owner",
             "planned", "integrations.video", "Delete uploaded videos and renditions; revoke the key"),
    Provider("live", "Live sessions", ("session metadata",), ("room tokens", "status"), (), (), "TBD", "Owner",
             "planned", "integrations.live", "Close rooms; revoke the key; delete recordings"),
    Provider("google.drive", "Attach a user-picked Drive file", ("file pick request",), ("the picked file",),
             ("https://www.googleapis.com/auth/drive.file",), ("https://www.googleapis.com/auth/drive.file",),
             "Google global", "Owner (Google Cloud)", "planned", "integrations.google_drive",
             "Revoke the OAuth grant; delete cached file copies", status_note="drive.file only"),
    Provider("aitools.link", "A plain link out to AItools, a separate project (D-18)", (), (), (), (), "n/a",
             "Owner", "planned", "aitools.link", "Nothing stored; remove the link",
             settings={"destination_url": ""}),  # empty until the owner sets the AItools address
    Provider("test.webhook", "Fake provider for webhook, rotation, deadline and exit proofs (tests only)",
             ("synthetic records",), ("synthetic events",), ("events:write",), ("events:write",), "in-pod", "Tribe tests",
             "planned", "integrations.test_webhook", "Delete integ_records for test.webhook; revoke the test secret",
             webhook=True, credential_env=("INTEG_TEST_WEBHOOK_SECRET", "INTEG_TEST_WEBHOOK_SECRET_NEXT",
                                           "INTEG_TEST_WEBHOOK_OVERLAP_UNTIL"),
             stored_refs=("integ_records",), test_only=True),
)


def validate(entries: tuple[Provider, ...], flags=FLAGS) -> None:
    for p in entries:
        bad = [f for f in ("data_sent", "data_received", "scopes", "min_scopes", "credential_env", "stored_refs")
               if not isinstance(getattr(p, f), tuple)]
        if bad:
            raise ProviderRegistryError(f"{p.key}: {bad} must be tuples (a missing trailing comma?)")
    keys = [p.key for p in entries]
    dup = sorted({k for k in keys if keys.count(k) > 1})
    if dup:
        raise ProviderRegistryError(f"duplicate providers: {dup}")
    for p in entries:
        if p.status not in STATUSES:
            raise ProviderRegistryError(f"{p.key}: unknown status {p.status!r}")
        extra = sorted(set(p.scopes) - set(p.min_scopes))
        if extra:
            raise ProviderRegistryError(f"{p.key}: scopes outside the declared minimum: {extra}")
        if not p.kill_switch or p.kill_switch not in flags:
            raise ProviderRegistryError(f"{p.key}: no kill-switch flag (or not in the flag registry)")
        if p.status == "blocked" and not p.status_note:
            raise ProviderRegistryError(f"{p.key}: a blocked provider says why")


validate(PROVIDERS)
BY_KEY: dict[str, Provider] = {p.key: p for p in PROVIDERS}


def listing() -> list[dict]:
    out = []
    for p in PROVIDERS:
        d = asdict(p)
        d["status"] = f"{p.status}: {p.status_note}" if p.status_note else p.status
        out.append(d)
    return out


if __name__ == "__main__":
    json.dump(listing(), sys.stdout, indent=1)
    print()
