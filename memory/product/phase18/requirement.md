# Tribe 18 — Profiles and privacy II

- **Phase version:** phase-18
- **Overall goal:**
  - **Block** works in both directions on every surface that exists, and fails closed for anything queued.
  - **Mute** is a private, viewer-only choice with a scope and a duration, and expiring it is idempotent.
  - **Close and erase an account** is a staged, audited workflow. Its tombstones dominate replays and restores.
- **Pocket cards:** `plan/tribe/pockets/tribe-018.md`:
  - CS-022 · Block
  - CS-023 · Mute
  - CS-024 · Close and erase
- **Owns:**
  - `backend/modules/policy/`, where the relationship provider becomes real
  - a new `backend/modules/relationships/`
  - the account-erasure workflow, in `identity`, which keeps ownership of accounts
- **Starts from:** T17-C1 (`786709a`, served at `c64974e`).
- **Decisions:** D-59 to D-62 and D-63 (the Tribe 18 choices).
- **Surfaces that exist today:**
  - profile card and preview
  - avatar read grants and media
  - `/me`
  - exports
  - the security notices and security_state projection
  - replay

  Feeds, chat, notifications and dating do not exist yet. They get a durable `policy.relationship_changed` event and the shared policy helpers to use when they are built.

**Pockets, one commit each:**
- **P1** · CS-022 · Block (backend plus Expo)
- **P2** · CS-023 · Mute (backend plus Expo)
- **P3** · CS-024 · Close and erase account (backend plus Expo)
- **Then 18w:** a web mirror.

## Functional requirements

### P1 · Block (CS-022)
- REQ-101 [event] When a member blocks another member by handle, the system shall store one bilateral block, keyed by the unordered pair, with the initiator recorded.
  - It bumps the policy epoch for both profiles.
  - It emits `policy.relationship_changed` with IDs only.
  - Blocking is idempotent.
  - Only the initiator can unblock.
- REQ-102 [always] The system shall have the real relationship provider return `blocked` for both directions. Every policy decision then denies: the card, the preview, avatar grants and media.
  - The answer is the existing canonical unavailable or 404, so the blocked person cannot tell they are blocked.
- REQ-103 [unwanted] If a read grant, cached card or queued effect was created before the block, then the system shall refuse it at its next use.
  - The race: an outstanding avatar grant, a stale ETag and a queued event, all racing the block.
- REQ-104 [always] The system shall leave the ability to report the other person intact. This is the hook for moderation, which is not built yet.
  - Block never deletes the other person's data. Unblock restores policy normally.
- REQ-105 [event] When a member opens their own blocked list (`GET /api/v1/blocks`, cursor paginated), the system shall show only the handles they blocked. It never shows who blocked them.
- REQ-106 [event] When a member taps Block on another member's card in Expo, the system shall confirm first. Settings → Blocked accounts then lists the people blocked, with Unblock.

### P2 · Mute (CS-023)
- REQ-107 [event] When a member mutes a person, the system shall store a viewer-only mute with a duration of 8 h, 7 d, 30 d or until removed (interpreted).
  - The scope is `person`. A `topic` scope is representable, but this phase refuses it with 422 `mute_scope_unavailable`.
  - The target is never notified, and nothing changes in what the target sees.
- REQ-108 [always] The system shall evaluate expiry at read time from `until`, so no job can re-apply a mute. Re-muting replaces the old mute.
- REQ-109 [always] The system shall provide `policy.filter_candidates(viewer, items)` and use it for the final filtering of any list response, including a page fetched with an old cursor.
  - It is proven on a fixture feed, and the card answers with the muted marker for the viewer only.
- REQ-110 [event] When a member mutes or unmutes someone from their card in Expo, the system shall offer the duration options. Settings → Muted accounts lists the mutes with the time left and Unmute.

### P3 · Close and erase (CS-024)
- REQ-111 [event] When a member requests account deletion, the system shall require a fresh email code or a sign-in within the last 10 minutes.
  - The request starts a 14-day grace period. During it, sessions on other devices are ended and the profile is hidden.
  - The member can cancel during the grace period by signing in and confirming.
- REQ-112 [event] When the grace period ends, the system shall run a staged, resumable erase:
  - end all sessions and refresh tokens, and remove sign-in identities and backup emails;
  - set a T14 erasure restriction watermark;
  - dispose storage assets immediately (T16 P6 with reason `erasure`);
  - tombstone the profile and retire its handle for ever;
  - mark the projection restricted;
  - record each stage in an audit case.
- REQ-113 [always] The system shall keep a minimal, IDs-only `identity_erasures` register (an erasure tombstone). Policy, replay, the consumers and the profile reads check it. Data that predates erasure then never resurfaces, even from a delayed event or a restored backup.
- REQ-114 [always] The system shall let the case evidence tell apart what was purged, what was retained as restricted (security audit rows, ids only, kept for a period) and what was kept under a legal hold.
- REQ-115 [event] When a member opens Settings → Delete account in Expo, the system shall explain what happens and ask for confirmation by email code. It then shows the grace period and a way to cancel. This also satisfies the app stores' in-app deletion rule.

### Boundaries
- REQ-116 [always] The system shall change only:
  - `policy/`, `relationships/` and the identity erasure workflow, plus its routes behind the flags `relationships.blocks`, `relationships.mutes` and `identity.erasure`, which are on in preview and off in production;
  - registries, contracts and migrations;
  - `mobile/src/features/relationships/`, `mobile/src/features/account/` and the Settings and card entry points;
  - `backend/tests/` and `docs/`.
- REQ-117 [always] The system shall leave existing sign-in and session behaviour unchanged, except the documented erasure effects.

## Quality requirements
```
Q-1  Tag: Privacy.BlockMatrix
     Scale: allows across both directions × every existing surface after a block
     Meter: generated matrix
     Must: 0
     Plan: 0
Q-2  Tag: Privacy.BlockRace
     Scale: bytes or fields served through a pre-block grant, ETag or queued item
     Meter: 200 races
     Must: 0
     Plan: 0
Q-3  Tag: Privacy.BlockOracle
     Scale: byte differences between blocked and unavailable answers
     Meter: all surfaces
     Must: 0
     Plan: 0
Q-4  Tag: Correctness.MuteExpiry
     Scale: mutes re-applied or left active past until
     Meter: 200 expiries including repeated runs
     Must: 0
     Plan: 0
Q-5  Tag: Privacy.ErasureResurrection
     Scale: pre-erasure fields or bytes served after erase, via replay, a delayed event or a restored document
     Meter: replay, inject and restore drills
     Must: 0
     Plan: 0
Q-6  Tag: Correctness.EraseResume
     Scale: stages lost or repeated with a side effect after kill -9 at each stage
     Meter: every stage
     Must: 0
     Plan: 0
Q-7  Tag: Speed.PolicyWithRelationships
     Scale: p95 µs for policy.decide with real providers
     Meter: 10k calls
     Must: 500
     Plan: 100
```
