# Tribe 7 — Integration seams and provider registry

- **Phase version:** phase-7
- **Overall goal:** Every outside service enters through one narrow, swappable door:
  - registered with its data and scopes
  - webhooks verified and deduplicated
  - credentials rotatable without downtime
  - calls bounded by deadlines with safe fallbacks
  - each vendor removable without breaking unrelated parts
- **Pocket cards:** `plan/tribe/pockets/tribe-007.md` (CS-229–234).
- **Decisions:** D-15 (managed email and push), D-27 (owner S3), D-18 (AItools separate).

**Pockets, in order, one commit each:**
- **P1** · CS-229 provider registry
- **P2** · CS-230 verified webhooks
- **P3** · CS-231 credential rotation
- **P4** · CS-233 deadlines and fallback
- **P5** · CS-234 vendor exit
- **P6** · CS-232 AItools link (flag-off)

## Functional requirements
- REQ-1 [always] The system shall keep one canonical provider registry in `backend/modules/integrations/registry.py`. Each provider entry records:
  - key and purpose
  - data classes sent and received
  - required scopes (minimum)
  - region
  - account owner
  - status (active, planned, blocked)
  - kill-switch flag key
  - deletion/custody notes
- REQ-2 [always] The registry shall list these providers:

  | Provider | Status |
  |---|---|
  | `emergent.email` | planned |
  | `emergent.push` | planned |
  | `google.signin` | planned |
  | `aws.s3` | blocked: needs owner account |
  | `video` | planned |
  | `live` | planned |
  | `google.drive` | planned, `drive.file` only |
  | `aitools.link` | planned |

  A test provider `test.webhook` is listed for tests only.
- REQ-3 [unwanted] If a provider entry requests a scope outside its declared minimum, or has no kill-switch flag, then startup shall refuse and a unit test shall fail.
- REQ-4 [event] When a provider webhook arrives at `/api/v1/integrations/webhooks/{provider}`, the system shall check, in this order:
  1. the provider's signature
  2. a timestamp within ±5 minutes
  3. the event ID
  4. a mapping to an internal event through the Tribe 3 single-document outbox pattern
- REQ-5 [unwanted] If a webhook has a bad signature, a stale timestamp, an unknown provider, or the provider's flag is off, then the system shall return 401 or 404 and change nothing.
- REQ-6 [event] When the same webhook event ID arrives twice, or out of order, the system shall apply it once. It never moves a record's state backwards.
- REQ-7 [event] When a provider credential is rotated, the system shall accept both the current and the next credential during an overlap window. When the overlap ends, the old one is refused.
- REQ-8 [unwanted] If one credential is invalid at startup, then the system shall start normally. It marks that provider degraded, keeps its flag off for new work, and does not crash.
- REQ-9 [always] The system shall make every outbound provider call through one client wrapper. The wrapper enforces:
  - a per-call deadline
  - an aggregate per-request budget
  - retry only for retryable classes, with jittered backoff
  - a circuit breaker
  - single-flight, so many identical refreshes make one upstream call
- REQ-10 [unwanted] If a provider stalls past its deadline, then the system shall return its declared safe fallback within the budget and record the timeout. No thread or event-loop blocking.
- REQ-11 [event] When a vendor is disabled with its kill switch, the system shall stop all new calls to it. Existing user-facing references to it show a neutral "unavailable" state. Unrelated features and tabs keep working.
- REQ-12 [event] When a provider is exited, the system shall produce a custody report listing stored references, credentials to revoke and data to delete. Credential values never appear in it.
- REQ-13 [event] When the `aitools.link` flag is on and a destination URL is configured in the registry, the system shall show one "Tools" row on the Profile screen. It opens the destination in the system browser and carries no account, token or file.
- REQ-14 [unwanted] If the AItools link flag is off, no URL is configured, or the destination is unreachable, then the system shall hide the row, or show "Tools are unavailable right now" without breaking Profile.
- REQ-15 [always] The system shall build all guarded routes with the measuring route class from Tribe 6, write freeze files at `docs/evidence/tribe/pockets/<ID>/freeze.md`, and change only:
  - `backend/modules/integrations/`
  - `backend/modules/platform_flags/registry.py` (new keys only)
  - `backend/tests/`
  - one `include_router` line in `server.py`
  - `mobile/src/features/aitools-link/` plus one row-insertion line in the Profile screen
  - `docs/`

## Quality requirements
```
Q-1  Tag: Safety.Isolation
     Scale: count of changed files outside REQ-15
     Meter: git diff --name-only against the Tribe 6 final commit
     Must: 0
     Plan: 0
Q-2  Tag: Reliability.Webhook
     Scale: count of double-applied or backwards state changes over 500 replayed, duplicated and reordered webhooks
     Meter: synthetic test.webhook run
     Must: 0
     Plan: 0
Q-3  Tag: Reliability.Fallback
     Scale: p99 milliseconds to the safe fallback when the provider stalls
     Meter: 200 calls against a stalled fake provider
     Must: deadline + 100 ms
     Plan: deadline + 20 ms
Q-4  Tag: Efficiency.SingleFlight
     Scale: upstream calls for 100 simultaneous identical refreshes
     Meter: counter on the fake provider
     Must: 1
     Plan: 1
```
