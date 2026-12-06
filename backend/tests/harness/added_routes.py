"""The one canonical list of routes added since the Tribe 1 baseline (e1070db).

Each route is declared exactly once, with its methods, whether it appears in the OpenAPI schema, and the decision or
pocket that added it. The harness fails when a route exists that is neither baseline nor declared, when a declared
route is missing, or when a route's schema presence differs from its declaration (Tribe 5 P0, REQ-1/REQ-2).

Rule from Tribe 5 on: product APIs ARE in the schema (in_schema=True); owner utilities and probes are not.
"""
from dataclasses import dataclass

ALL = frozenset({"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"})  # catch-all routers (fail-closed 404)


@dataclass(frozen=True)
class Added:
    path: str
    methods: frozenset[str]
    in_schema: bool
    ref: str


ADDED_ROUTES: tuple[Added, ...] = (
    Added("/api/openapi.json", frozenset({"GET"}), False, "Tribe 2 P0 · docs/decisions/0002"),
    Added("/api/docs", frozenset({"GET"}), False, "Tribe 2 P0 · docs/decisions/0002"),
    Added("/api/v1/export/", ALL, False, "Utility U-01 · docs/decisions/0003"),
    Added("/api/v1/export/files/{name}", ALL, False, "Utility U-01 · docs/decisions/0003"),
    Added("/api/v1/export", ALL, False, "Utility U-01d · docs/decisions/0003a"),
    Added("/api/v1/probe/facts", ALL, False, "Tribe 3 · docs/decisions/0004"),
    Added("/api/v1/probe/ping", ALL, False, "Tribe 3 · docs/decisions/0004"),
    Added("/api/v1/probe/ws", frozenset({"WS"}), False, "Tribe 3 P3 · docs/decisions/0004"),
    Added("/api/v1/flags", frozenset({"GET"}), True, "Tribe 5 P2 · docs/decisions/0007"),
    Added("/api/v1/flags/test/guarded", frozenset({"GET", "POST"}), False, "Tribe 5 P2 guard proof · docs/decisions/0007"),
    Added("/api/v1/flags/test/child", frozenset({"GET"}), False, "Tribe 5 P2 guard proof · docs/decisions/0007"),
    Added("/api/v1/release", frozenset({"GET"}), True, "Tribe 6 P2 · docs/decisions/0008"),
    Added("/api/v1/release/test/canary", frozenset({"GET"}), False, "Tribe 6 P4 canary test route · docs/decisions/0008"),
    Added("/api/v1/integrations/webhooks/test.webhook", frozenset({"POST"}), False, "Tribe 7 P2 · docs/decisions/0009"),
    Added("/api/v1/integrations/webhooks/{provider}", frozenset({"GET", "POST", "PUT", "PATCH", "DELETE"}), False,
          "Tribe 7 P2 unknown provider -> 404 · docs/decisions/0009"),
    Added("/api/v1/integrations/aitools-link", frozenset({"GET"}), False, "Tribe 7 P6 AItools link (D-18) · docs/decisions/0009"),
    Added("/api/v1/integrations/refs/{provider}/{ref_id}", frozenset({"GET"}), False,
          "Tribe 7 P5 neutral references · docs/decisions/0009"),
    Added("/api/v1/auth/email/request", frozenset({"POST"}), True, "Tribe 8 P2 email code · docs/decisions/0010"),
    Added("/api/v1/auth/email/verify", frozenset({"POST"}), True, "Tribe 8 P2 email code · docs/decisions/0010"),
    Added("/api/v1/auth/google/exchange", frozenset({"POST"}), True, "Tribe 8 P3 Google sign-in · docs/decisions/0010"),
    Added("/api/v1/auth/session", frozenset({"POST"}), True, "Tribe 8 P4 sessions (CS-001) · docs/decisions/0010"),
    Added("/api/v1/auth/refresh", frozenset({"POST"}), True, "Tribe 8 P4 refresh rotation (CS-002) · docs/decisions/0010"),
    Added("/api/v1/auth/me", frozenset({"GET"}), True, "Tribe 8 P4 actor context · docs/decisions/0010"),
    Added("/api/v1/auth/signout", frozenset({"POST"}), True, "Tribe 8 P5 sign-out (CS-003) · docs/decisions/0010"),
    Added("/api/v1/auth/live", frozenset({"WS"}), False, "Tribe 8 P5 signed-in realtime connection (CS-003) · docs/decisions/0010"),
    Added("/api/v1/auth/devices", frozenset({"GET"}), True, "Tribe 9 P1 devices (CS-004) · phase9 REQ-3..12"),
    Added("/api/v1/auth/devices/{session_id}", frozenset({"PATCH", "DELETE"}), True, "Tribe 9 P1 devices (CS-004) · phase9 REQ-6..11"),
    Added("/api/v1/auth/devices/signout-others", frozenset({"POST"}), True, "Tribe 9 P1 devices (CS-004) · phase9 REQ-10"),
    Added("/api/v1/auth/methods", frozenset({"GET"}), True, "Tribe 9 P3 sign-in methods (CS-005) · phase9 REQ-19..24"),
    Added("/api/v1/auth/methods/email/request", frozenset({"POST"}), True, "Tribe 9 P3 backup email (CS-005) · phase9 REQ-19"),
    Added("/api/v1/auth/methods/email/verify", frozenset({"POST"}), True, "Tribe 9 P3 backup email (CS-005) · phase9 REQ-20/21"),
    Added("/api/v1/auth/methods/{method_id}", frozenset({"DELETE"}), True, "Tribe 9 P3 remove a method (CS-005) · phase9 REQ-24"),
    Added("/api/v1/storage/uploads", frozenset({"POST"}), True, "Tribe 16 P1 reserve an upload (CS-175) · phase16 REQ-65"),
    Added("/api/v1/storage/uploads/{upload_id}", frozenset({"PUT"}), True, "Tribe 16 P1 send the bytes (CS-175) · phase16 REQ-66/67/68"),
    Added("/api/v1/storage/assets/{asset_id}/read-grant", frozenset({"POST"}), True, "Tribe 16 P2 read grant (CS-176) · phase16 REQ-70"),
    Added("/api/v1/storage/assets/{asset_id}/revoke", frozenset({"POST"}), True, "Tribe 16 P2 owner revoke (CS-176) · phase16 REQ-72"),
    Added("/api/v1/storage/media/{asset_id}", frozenset({"GET"}), True, "Tribe 16 P2 media read (CS-176) · phase16 REQ-71"),
    Added("/api/v1/profile/me", frozenset({"GET", "PATCH"}), True, "Tribe 17 P1 own profile and field audiences (CS-019) · phase17 REQ-86/87"),
    Added("/api/v1/profile/me/avatar", frozenset({"POST", "DELETE"}), True, "Tribe 17 P3 avatar set and remove (CS-021) · phase17 REQ-96/97"),
    Added("/api/v1/profile/me/preview", frozenset({"GET"}), True, "Tribe 17 P2 preview my card (CS-020) · phase17 REQ-94"),
    Added("/api/v1/blocks", frozenset({"GET", "POST"}), True, "Tribe 18 P1 block and my blocked list (CS-022) · phase18 REQ-101/105"),
    Added("/api/v1/blocks/{handle}", frozenset({"DELETE"}), True, "Tribe 18 P1 unblock, initiator only (CS-022) · phase18 REQ-101"),
    Added("/api/v1/mutes", frozenset({"GET", "POST"}), True, "Tribe 18 P2 mute and my muted list (CS-023) · phase18 REQ-107/110"),
    Added("/api/v1/mutes/{handle}", frozenset({"DELETE"}), True, "Tribe 18 P2 unmute (CS-023) · phase18 REQ-107"),
    Added("/api/v1/account/deletion", frozenset({"GET", "POST", "DELETE"}), True, "Tribe 18 P3a close my account: request, status, cancel (CS-024) · phase18 REQ-111/112"),
    Added("/api/v1/account/deletion/code", frozenset({"POST"}), True, "Tribe 18 P3a the purpose-bound erasure code (CS-024) · phase18 REQ-111"),
    Added("/api/v1/reports", frozenset({"POST"}), True, "Tribe 19 P1a accept a safety report (CS-133) · phase19 REQ-119-125"),
    Added("/api/v1/reports/mine", frozenset({"GET"}), True, "Tribe 19 P1a my reports (CS-133) · phase19 REQ-126"),
    Added("/api/v1/safety/staff/me", frozenset({"GET"}), True, "Tribe 19 P3a-1 staff grant (CS-135) · phase19 REQ-138"),
    Added("/api/v1/safety/queues", frozenset({"GET"}), True, "Tribe 19 P3a-1 queue view (CS-135) · phase19 REQ-136"),
    Added("/api/v1/safety/claims", frozenset({"POST"}), True, "Tribe 19 P3a-1 claim next (CS-135) · phase19 REQ-140"),
    Added("/api/v1/safety/claims/{case_id}/renew", frozenset({"POST"}), True, "Tribe 19 P3a-1 renew (CS-135) · phase19 REQ-140"),
    Added("/api/v1/safety/claims/{case_id}", frozenset({"DELETE"}), True, "Tribe 19 P3a-1 release (CS-135) · phase19 REQ-140"),
    Added("/api/v1/safety/cases/{case_id}", frozenset({"GET"}), True, "Tribe 19 P3a-1 case read (CS-135) · phase19 REQ-141"),
    Added("/api/v1/safety/cases/{case_id}/actions", frozenset({"POST"}), True, "Tribe 19 P3a-2 moderation action (CS-135) · phase19 REQ-142"),
    Added("/api/v1/safety/cases/{case_id}/evidence", frozenset({"POST"}), True, "Tribe 20 P1 purpose-coded evidence read (CS-136) · phase20 REQ-162"),
    Added("/api/v1/safety/notices/mine", frozenset({"GET"}), True, "Tribe 20 P2a2-1 my notices (CS-137) · phase20 REQ-166"),
    Added("/api/v1/safety/appeals", frozenset({"POST"}), True, "Tribe 20 P2a2-1 appeal a decision (CS-137) · phase20 REQ-167-169"),
    Added("/api/v1/safety/appeals/{case_id}", frozenset({"GET"}), True, "Tribe 20 P2a2-2 appeal case read (CS-137) · phase20 REQ-170/175"),
    Added("/api/v1/safety/appeals/{case_id}/decisions", frozenset({"POST"}), True, "Tribe 20 P2a2-2 uphold or reverse (CS-137) · phase20 REQ-171/172"),
    Added("/api/v1/safety/restrictions/{restriction_id}/lift", frozenset({"POST"}), True, "Tribe 21 P1 a lead lifts a restriction (CS-139) · phase21 REQ-190"),
    Added("/api/v1/profiles/{handle}/card", frozenset({"GET"}), True, "Tribe 17 P2 student card (CS-020) · phase17 REQ-90/91"),
    Added("/api/v1/flags/test/safety", frozenset({"GET"}), False, "Tribe 5 P3; never flag-guarded since Tribe 6 P0 · docs/decisions/0007"),
)


def declared_pairs() -> set[tuple[str, str]]:
    return {(a.path, m) for a in ADDED_ROUTES for m in a.methods}


def duplicates() -> list[str]:
    seen, dup = set(), []
    for a in ADDED_ROUTES:
        if a.path in seen:
            dup.append(a.path)
        seen.add(a.path)
    return dup
