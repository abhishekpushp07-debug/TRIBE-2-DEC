"""The one canonical feature registry (Tribe 5 P1, golden rule 8). Keys are lowercase `lane.feature`.

Every roadmap lane is off by default; the five shell tabs are on (they hold only empty states). The registry spells
out what each surface is, so a post, a public page, a confession and protected dating are never confused (AR p.12).
The module validates itself on import: a duplicate key, an unknown prerequisite, a cycle, a malformed key or a lane
that defaults on refuses startup (REQ-6).
"""
from __future__ import annotations

import hashlib
import json
import re
from dataclasses import asdict, dataclass, field

RISK_CLASSES = ("standard", "protected", "adult", "safety", "ops")
# "ops": endpoint fences (Tribe 12 CS-162). Their own class, so a risk-class emergency-off of product lanes never
# lifts a fence; `emergency-off --key fence.<target>_<mode>` (or --risk ops) lifts one at once.
# "safety": safety and reporting are never flag-guarded (AR DR SF40, Tribe 6 REQ-1). They stay reachable during
# flag-store outages and every emergency; require_flag refuses a safety-class key.
AUDIENCES = ("shell", "campus", "tribe", "cross_campus", "public", "anonymous_campus", "matched_pairs", "safety", "test", "fence")
PLATFORMS = ("mobile", "web")
KEY = re.compile(r"^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$")
MIGRATION_ID = re.compile(r"^[a-z][a-z0-9_]*\.\d{4}_[a-z][a-z0-9_]*$")  # platform_schema.spec.ID
MIN_APP_VERSION = "1.0.0"  # clients below this get every non-shell feature off (REQ-10)


class RegistryError(RuntimeError):
    pass


@dataclass(frozen=True)
class Feature:
    key: str
    description: str
    owner: str
    risk: str
    audience: str
    platforms: tuple[str, ...] = PLATFORMS
    prerequisites: tuple[str, ...] = ()
    default: bool = False
    emergency_exempt: bool = False  # safety and reporting stay up during emergency off (REQ-14)
    min_app_version: str | None = None
    notes: dict = field(default_factory=dict)
    # Tribe 10 REQ-6: ledger IDs that must be `completed` in an environment before this can be turned on there
    requires_migrations: tuple[str, ...] = ()


def _f(key, description, owner, risk="standard", audience="campus", **kw) -> Feature:
    return Feature(key=key, description=description, owner=owner, risk=risk, audience=audience, **kw)


ENTRIES: tuple[Feature, ...] = (
    # Shell tabs (Tribe 4): on, UI only.
    _f("shell.home", "Home tab: the campus feed shell", "Tribe 4", audience="shell", default=True),
    _f("shell.colleges", "Colleges tab: verified college directory shell", "Tribe 4", audience="shell", default=True),
    _f("shell.tribes", "Tribes tab: the 12 cross-college Tribes shell", "Tribe 4", audience="shell", default=True),
    _f("shell.connections", "Connections tab shell", "Tribe 4", audience="shell", default=True),
    _f("shell.create", "Create action: the sheet of post types", "Tribe 4", audience="shell", default=True),
    # Safety: never switched off by emergency off.
    _f("safety.reporting", "Report a person or content; always reachable, never flag-guarded", "Tribe 19",
       risk="safety", audience="safety", default=True, emergency_exempt=True),
    # Roadmap lanes: all off.
    _f("posts.campus_post", "A post: text by a verified student, visible to their own campus only", "Tribe 13"),
    _f("pages.public_page", "A public page: an organisation's page (college, club) readable without signing in",
       "Tribe 15", audience="public"),
    _f("events.campus_event", "An event with a stamped date and place, campus audience", "Tribe 21",
       prerequisites=("posts.campus_post",)),
    _f("files.campus_files", "Notes and documents shared on campus", "Tribe 16"),
    _f("search.campus_search", "Search people, clubs and posts on your campus", "Tribe 24"),
    _f("notifications.inbox", "Notifications and requests in the Inbox", "Tribe 23"),
    _f("chat.direct", "One-to-one messages between connected students", "Tribe 26", risk="protected"),
    _f("confessions.anonymous", "A confession: anonymous to other students, campus audience, moderated before it shows",
       "Tribe 33", risk="protected", audience="anonymous_campus", prerequisites=("safety.reporting",)),
    _f("photos.campus_photo", "Photo posts with stripped metadata", "Tribe 54", prerequisites=("files.campus_files",)),
    _f("video.campus_video", "Short videos", "Tribe 56", prerequisites=("files.campus_files",)),
    _f("live.campus_live", "Live sessions", "Tribe 60", risk="protected"),
    _f("games.campus_games", "Small games between students", "Tribe 62"),
    _f("drive.campus_drive", "Shared drive for clubs", "Tribe 64", prerequisites=("files.campus_files",)),
    _f("opportunities.board", "Internships and opportunities board", "Tribe 66", audience="cross_campus"),
    _f("dating.protected", "Protected dating: 18+, opt-in, mutual match only, never shown on profiles or feeds",
       "Tribe 70", risk="adult", audience="matched_pairs", prerequisites=("safety.reporting",)),
    _f("aitools.link", "A link out to AItools", "Tribe 68", audience="public"),
    # Sign-in methods (Tribe 8). On in preview through environment rules; off by default everywhere else.
    _f("identity.email_otp", "Sign in with an email one-time code", "Tribe 8", audience="public"),
    _f("identity.google", "Sign in with Google", "Tribe 8", audience="public"),
    # Accounts and sessions II (Tribe 9). On in preview through environment rules; off by default everywhere else.
    _f("identity.devices", "See, rename and end my signed-in devices", "Tribe 9", audience="public"),
    _f("identity.backup_email", "Add a backup email to my account", "Tribe 9", audience="public"),
    # Provider kill switches (Tribe 7): flag on = the provider may be used. All off until each provider's tribe.
    _f("integrations.emergent_email", "Kill switch: Emergent-managed email", "Tribe 23"),
    _f("integrations.emergent_push", "Kill switch: Emergent-managed push", "Tribe 44"),
    _f("integrations.google_signin", "Kill switch: Sign in with Google", "Tribe 8"),
    _f("integrations.aws_s3", "Kill switch: owner S3 user-content storage", "Tribe 16"),
    _f("integrations.video", "Kill switch: video provider", "Tribe 56"),
    _f("integrations.live", "Kill switch: live provider", "Tribe 60"),
    _f("integrations.google_drive", "Kill switch: Google Drive (drive.file)", "Tribe 64"),
    _f("integrations.test_webhook", "Kill switch: fake provider for the integration proofs", "Tribe 7", audience="test"),
    # Test features for the flag proofs (Tribe 5); never product.
    _f("platform.flag_probe", "Test feature behind the guarded test route", "Tribe 5", audience="test"),
    _f("platform.flag_probe_child", "Test feature that depends on platform.flag_probe", "Tribe 5", audience="test",
       prerequisites=("platform.flag_probe",)),
    # Schema runner (Tribe 10, REQ-23): runs migrations at app start under a lease. On in preview through an
    # environment rule; off in production until the release approval. Server-only, no client surface.
    _f("platform.schema_runner", "Run schema migrations at app start, under a lease", "Tribe 10", audience="test",
       notes={"surface": "server-only"}),
    # Events relay (Tribe 13, CS-163, D-44): moves pending events into events_outbox in the backend process, under
    # a lease. On in preview through an environment rule; off in production until approval. Server-only.
    _f("platform.events_workers", "Run the events relay in the backend, under a lease", "Tribe 13", audience="test",
       requires_migrations=("identity.0013_index_accounts_pending_events",), notes={"surface": "server-only"}),
    # Read-model projection (Tribe 15 P5, CS-221): the security_state consumer and its projection. On in preview
    # through an environment rule; off in production. Server-only.
    _f("platform.contracts_projection", "Feed the security_state read-model projection", "Tribe 15", audience="test",
       notes={"surface": "server-only"}),
    # Storage uploads (Tribe 16 P1, CS-175, D-56): reserve + upload routes under /api/v1/storage. On in preview
    # through an environment rule; off in production. No UI until Tribe 17.
    _f("platform.storage_uploads", "Reserve and send uploads (avatar first) through the storage routes", "Tribe 16",
       audience="test"),
    # Storage reads (Tribe 16 P2, CS-176): read grants, media reads and owner revoke. On in preview, off in production.
    _f("platform.storage_reads", "Read grants, media reads and revoke through the storage routes", "Tribe 16",
       audience="test"),
    # Profiles (Tribe 17 P1, CS-019): GET/PATCH /api/v1/profile/me (and the P2 card). On in preview, off in production.
    _f("profile.cards", "Profile: own profile, per-field audiences and the student card", "Tribe 17", audience="test"),
    _f("relationships.blocks", "Block a member: bilateral, initiator-only unblock, my blocked list", "Tribe 18",
       audience="test"),
    _f("identity.erasure", "Close and erase an account: request, 14-day grace, cancel (P3a); the erase runner (P3b)",
       "Tribe 18", audience="test"),
    _f("relationships.mutes", "Mute a member: viewer-only, 8h/7d/30d/until removed, read-time expiry", "Tribe 18",
       audience="test"),
    # Triage (Tribe 19 P2, CS-134, D-72): the safety_triage consumer and its relay subscription. On in preview
    # through an environment rule; off in production. Server-only.
    _f("safety.triage", "Triage reports into cases by severity and SLA (the safety_triage consumer)", "Tribe 19",
       audience="test", notes={"surface": "server-only"}),
    # The staff console API (Tribe 19 P3a-1, CS-135, REQ-148): grants, claims, queues, the audited case read. On in
    # preview through an environment rule; off in production. Server-only.
    _f("safety.console", "Safety staff routes: queues, claims and the audited case read", "Tribe 19",
       audience="test", notes={"surface": "server-only"}),
    # Revocation fanout (Tribe 21 P3, CS-141, D-98): the revocation_fanout consumer and its relay subscription. On
    # in preview through an environment rule; off in production. Server-only.
    _f("trust.revocation_fanout", "Fan revocations out to derived stores (the revocation_fanout consumer)", "Tribe 21",
       audience="test", notes={"surface": "server-only"}),
    # Endpoint fences (Tribe 12, CS-162): on = fenced. Set only with a reason and an expiry (platform_api.fence).
    *(_f(f"fence.{t}_{mode}", f"Fence: {what} {'disabled (503)' if mode == 'disabled' else 'throttled'}", "Tribe 12",
         risk="ops", audience="fence", notes={"surface": "server-only"})
      for t, what in (("me", "Profile (GET /auth/me)"), ("devices_list", "the Devices list (GET /auth/devices)"),
                      ("devices", "every Devices route")) for mode in ("disabled", "throttle")),
)


def validate(entries: tuple[Feature, ...]) -> None:
    keys = [e.key for e in entries]
    dup = sorted({k for k in keys if keys.count(k) > 1})
    if dup:
        raise RegistryError(f"duplicate registry keys: {dup}")
    known = set(keys)
    for e in entries:
        if not KEY.match(e.key):
            raise RegistryError(f"key {e.key!r} is not lowercase lane.feature")
        if e.risk not in RISK_CLASSES or e.audience not in AUDIENCES or not set(e.platforms) <= set(PLATFORMS):
            raise RegistryError(f"{e.key}: unknown risk, audience or platform")
        missing = [p for p in e.prerequisites if p not in known]
        if missing:
            raise RegistryError(f"{e.key}: unknown prerequisites {missing}")
        if e.default and e.audience not in ("shell", "safety"):
            raise RegistryError(f"{e.key}: roadmap lanes must default off")
        bad = [m for m in e.requires_migrations if not MIGRATION_ID.match(m)]
        if bad:
            raise RegistryError(f"{e.key}: requires_migrations {bad} are not <module>.<NNNN>_<slug> IDs")
        if (e.risk == "safety") != (e.audience == "safety") or (e.risk == "safety" and not (e.default and e.emergency_exempt)):
            raise RegistryError(f"{e.key}: the safety class is exactly the always-on, emergency-exempt safety audience")
    by_key = {e.key: e for e in entries}

    def visit(k, path):
        if k in path:
            raise RegistryError(f"prerequisite cycle: {' -> '.join(path + (k,))}")
        for p in by_key[k].prerequisites:
            visit(p, path + (k,))

    for k in by_key:
        visit(k, ())


validate(ENTRIES)
BY_KEY: dict[str, Feature] = {e.key: e for e in ENTRIES}
REGISTRY_VERSION = 17  # 17: safety.console (Tribe 19 P3a-1); 16: safety.triage (Tribe 19 P2); 15: identity.erasure (Tribe 18 P3a); 14: relationships.mutes (Tribe 18 P2); 13: relationships.blocks (Tribe 18 P1); 12: profile.cards (Tribe 17 P1); 11: platform.storage_reads (Tribe 16 P2); 10: platform.storage_uploads (Tribe 16); 9: platform.contracts_projection (Tribe 15); 8: platform.events_workers (Tribe 13); 7: endpoint fences, risk ops (Tribe 12); 6: platform.schema_runner + requires_migrations (Tribe 10); 5: identity.devices, identity.backup_email (Tribe 9); 2: safety risk class (Tribe 6 P0); 3: provider kill switches (Tribe 7 P1)
REGISTRY_DIGEST = hashlib.sha256(
    json.dumps([asdict(e) for e in ENTRIES], sort_keys=True, separators=(",", ":")).encode()).hexdigest()[:16]
