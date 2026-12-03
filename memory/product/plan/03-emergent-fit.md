# 03 · Building the books' architecture on Emergent

The books were written without seeing our repository (AR p.6). The playbook says: *keep functioning stack pieces, and record any disagreement with the book as a short decision record anchored in the real project* (PB p.4, 7). This file is that mapping. Tribe 1 (baseline) and Tribe 3 (runtime probe) must confirm or correct every row marked **Probe**.

## 1. What exists today (observed, December 2026)

- **Mobile:** `/app/mobile` is a starter Expo template.
  - Versions: Expo 58.0.17, expo-router 58.0.25, React 19.3.0, React Native 0.88.0, Reanimated 4.7.1, TanStack Query 5.102.8.
  - Contents: 3 route files and 7 source files.
- **Web:** `/app/frontend` is a starter React 19 + react-router 7 + Tailwind template (50 files).
- **Backend:** `/app/backend/server.py` is a starter FastAPI app (127 lines). The platform default database is MongoDB.
- **Git history (Tribe 1, observed):** baseline commit `e1070db` on `main`, with 4 commits including 2 platform "Auto-generated changes" commits. Tribe 1 evidence is commit `79e1e4d`.
- **Web count (Tribe 1, observed):** 60 tracked files, 52 under `src/`.
- **Mobile count (Tribe 1, observed):** 1 screen (`index.tsx`), plus `_layout.tsx` and `+html.tsx`.
- **Database (Tribe 1, observed):** preview database is MongoDB 7.0.48 **standalone (no replica set)**, so multi-document transactions are unavailable in preview. This is a key input to D-01. Tribe 3 must check the *deployed* database topology.
- **Storage (Tribe 1, observed):** an unused S3-style client (`TIGRIS_*` variables) is already configured. Tribe 3 checks whether it is Emergent Object Storage.
- **Libraries (Tribe 1, observed):** `requirements.txt` already contains JWT and bcrypt.
- **API docs (Tribe 1, observed):** `/api/openapi.json` returns 404. FastAPI serves the schema at `/openapi.json`, which is not reachable publicly.
- **Baseline failures (kept as recorded):**
  - mobile `tsc` (3 errors in `src/theme.ts`)
  - `expo-doctor` (19 packages behind the SDK)
  - no backend or web tests
  - flake8 and mypy findings
  - Details: `docs/evidence/tribe/phase-001/commands.md`.
- **No Tribe feature code exists yet.** Tribe 1 recorded "Greenfield: prior app contracts absent" (PB p.7).

## 2. Book component → Emergent mapping

| Book component (AR p.29–30) | On Emergent | Status |
|---|---|---|
| Mobile + web clients | Expo app built first by `mobile_dev`. React web port later by `e1_web_frontend_dev` against the same backend | Confirmed (owner chose mobile first, then web) |
| Edge, WAF, TLS, rate budgets | Emergent ingress + app-level per-actor/campus budgets (CS-159) | Probe at Tribe 3 |
| Core API as a modular monolith | FastAPI in `/app/backend`, one module per domain (§4). All routes under `/api/v1/…` (Emergent requires the `/api` prefix). OpenAPI at `/api/openapi.json` | Confirmed pattern |
| Managed PostgreSQL | **Decision D-01.** Option A is Emergent MongoDB with the rule mapping in §3. Option B is owner-managed PostgreSQL | Probe at Tribe 3 |
| Durable jobs + transactional outbox | **Decided (D-01, D-26):** the outbox event is embedded in the changed document. Async lease-fenced workers run inside the backend process. Timed work is also triggered by a platform scheduled job calling a token-protected endpoint, because idle apps scale to zero on lower tiers | Proven in preview (Tribe 3, decision 0005) |
| Object storage, quarantine, CDN | **Decided (D-27):** user content goes in the owner's AWS S3 bucket in `ap-south-1`, with presigned short-lived grants, real deletion and lifecycle rules. All private reads go through the `platform_storage` grant check. Emergent Object Store has no delete and no presigned URLs (support, 2026-12-03), so it holds public non-personal assets only. Never Base64 in the database | Tribe 16, owner account |
| Isolated transcode workers | Video provider in the owner's account (D-12). No user video bytes through API containers (AR p.30) | Owner account |
| Realtime gateway | First version: FastAPI WebSocket, used only as a hint. Correctness always comes from cursor catch-up `GET …?after_seq` (AR p.40–41, 69). If ingress has no WebSocket support, use foreground polling with the same contract | Probe |
| Push | Emergent-managed push, content-neutral templates | D-15 |
| Email (college email verification) | Emergent-managed email (Resend) | D-15 |
| Search | Bounded, authorized, lexical search inside the main database (text index or full-text search), plus transliteration normalization. A dedicated engine only after measured misses (AR p.44) | Tribe 41 |
| Cache | None at first. Any later cache is disposable and never grants access (DR S35) | Tribe 32 |
| Live | Managed live provider in the owner's account (D-13) | Owner account |
| Google Drive | Owner's Google Cloud project, Picker, `drive.file` scope only (D-14) | Owner account |
| IaC, staging, canary, restore drills | The preview pod is for building and synthetic proof. Staging-grade drills need an approved environment (D-17). Anything not proven there is labelled *Modeled* or *Blocked*, never *Passed* | D-17 |
| Load tests (1M / 10M) | Never in the preview pod. Envelopes are *Modeled* until run on an approved target (PB p.16–17) | Tribe 92 |

## 3. If D-01 = MongoDB: rule-by-rule mapping

Every PostgreSQL guarantee the books rely on needs an equal Mongo guarantee, **proved by a test**, before the pocket that needs it counts as Completed.

| Book rule (PostgreSQL) | Where it's used | Mongo equivalent | Proof required |
|---|---|---|---|
| Transaction = write + outbox row commit together (PL13) | Every write pocket | **Decided (D-01):** a single-document atomic write with the outbox event embedded in the changed document (`pending_events`), moved on by a fenced relay worker. Multi-document transactions are used only where Tribe 3 proves them in deploy | Tribe 3: kill the relay mid-move → no lost and no duplicate event. Tribe 13: crash between write and relay → event still delivered once |
| `UNIQUE` / composite keys | Edges, RSVP, idempotency, messages | Unique compound indexes | Duplicate-insert race test |
| Partial unique index (one current home college) | CS-010, CS-012 | Unique index with `partialFilterExpression` | Two concurrent approvals → one winner |
| `CHECK` constraints, foreign keys | Scope kinds, audience refs | Schema validators (`$jsonSchema`) + service-layer guards + an integrity census job | Invalid-shape write rejected |
| `SELECT … FOR UPDATE` (RSVP capacity, room seq) | CS-123, CS-110 | Conditional `findOneAndUpdate` with a counter and an `$expr` guard inside a transaction | 50 parallel RSVPs for 10 seats → exactly 10 |
| `FOR UPDATE SKIP LOCKED` leases | Workers, scheduler | `findOneAndUpdate({state:'ready', lease_until<now}) → set lease_token, lease_until` | Two workers never process the same event |
| Row-level security (defence-in-depth only) | High-risk records | Not available. Use per-module repositories that require an actor context + separate database users where the platform allows | Negative tests per module (Tribe 74, 87) |
| Keyset pagination `(published_at, id)` | Feeds, lists | Compound index + range query on `(published_at, _id)` | Tie and insert-during-paging test |
| Full-text search (tsvector, pg_trgm) | Search | Text index + normalized transliteration field; search engine only if measured | Hindi/English/Hinglish fixture test |
| Expand → backfill → contract migrations | CS-151–156 | Versioned document `schema_v` + resumable backfill jobs + dual-read adapters | Pause mid-backfill, resume, compare counts |
| Point-in-time restore | CS-187–192 | Depends on the platform's managed backups | Tribe 91 (needs D-17) |

## 4. Module map: the isolation boundaries

Each module owns its folder, its records and its flag. **No module writes another module's records.** It calls that module's published function or listens to its events instead (AR p.59).

- **Backend:** `backend/modules/<module>/` containing `router.py`, `service.py`, `repo.py`, `contracts.py`, `tests/`.
- **Mobile:** `mobile/src/features/<module>/`.
- **Shared contracts** are built in the phase listed below. Only a *shared-contract pocket* may change them later, and it must give a stated reason, list impacts and run a full regression.

| Module | Owns (records, flags) | Built in | Shared contract? |
|---|---|---|---|
| `platform_evidence` | Harness, fixtures, ledger | Tribe 1–2 | Yes |
| `platform_probe` | Capability matrix | Tribe 3 | — |
| `design` + `shell` (mobile) | Design tokens, five-tab registry, Create sheet | Tribe 4 | **Yes** |
| `platform_flags` | Feature registry, flags, kill switches | Tribe 5 | **Yes** |
| `platform_release` | Candidate manifest, canary, rollback | Tribe 6 | Yes |
| `integrations` | Provider registry, webhooks, credential rotation | Tribe 7 | Yes |
| `identity` | Accounts, sessions, devices | Tribe 8–9 | **Yes** (actor context) |
| `platform_schema` | Migrations, backfills | Tribe 10 | Yes |
| `platform_api` | Idempotency, cursors, budgets, client versions, errors | Tribe 11–12 | **Yes** |
| `platform_events` | Outbox, deliveries, leases, dead letters | Tribe 13–14 | **Yes** |
| `platform_contracts` | Event schemas, exports | Tribe 15 | Yes |
| `platform_storage` | Upload intents, grants, lifecycle | Tribe 16 | **Yes** |
| `policy` | Audience decisions, blocks, mutes, profile audience | Tribe 17–18 | **Yes** (one audience policy, DR S01) |
| `safety` | Reports, cases, actions, appeals, restrictions | Tribe 19–21 | Yes |
| `privacy` | Export, erasure, privacy history | Tribe 22 | Yes |
| `campus` | Institutions, campuses, memberships, proofs | Tribe 23–24 | **Yes** |
| `tribes` | 12 Tribes, assignments, exceptions | Tribe 25–26 | **Yes** |
| `content` | Posts, drafts, revisions | Tribe 28–29 | — |
| `feed` | Candidates, cursors, preferences | Tribe 30–31 | — |
| `obs` | Cache families, tracing, health | Tribe 32 | Yes |
| `discussion` | Comments, votes, aggregates | Tribe 33–34 | — |
| `pages` | Pages, page roles | Tribe 35–36 | — |
| `events` | Clubs, events, RSVPs, attendance | Tribe 37–38 | — |
| `library` | Tribe resource submissions, revisions, decisions | Tribe 39–40 | — |
| `search` | Search projections | Tribe 41–42 | — |
| `notify` | Inbox, preferences, push tokens | Tribe 43–44 | Yes |
| `analytics` | Experiments, exposure, consent | Tribe 45 | — |
| `graph` | Follows, requests | Tribe 47–48 | — |
| `chat` | Conversations, messages, receipts | Tribe 49–50 | — |
| `confessions` | Confession drafts, queue, aliases, sealed authorship | Tribe 51–52 | — |
| `media_photo` | Photo assets, derivatives | Tribe 54–55 | — |
| `media_video` | Video assets, renditions, captions | Tribe 56–57 | — |
| `live` | Live events, grants, stops, replays | Tribe 58–59 | — |
| `games` | Matches, moves, leaderboards | Tribe 60–61 | — |
| `drive` | Drive consents, selections, imports | Tribe 63–64 | — |
| `opportunities` | Listings, interests | Tribe 65 | — |
| `client` (mobile) | Low-data shell, draft keeping, a11y settings, perf signals | Tribe 66 | — |
| `dating` | Dating profiles, age eligibility, interests, intro conversations | Tribe 68–69 | — |

## 5. Environments and evidence levels

| Level (PB p.22) | On Emergent | Can prove |
|---|---|---|
| Source | Repository files | Code paths only |
| Local | Preview pod (backend + Expo web preview) | Real routes with synthetic fixtures, denial tests, UI journeys |
| Staging | Owner-approved environment (D-17) | Restore drills, load runs, failover, worker isolation |
| Production read-only | Deployed app, approved observation | Serving revision, smoke checks |
| Production canary | Approved cohort and window | Scoped real outcome |

**Device note:**
- Expo preview runs in a browser. Native-only behaviour (secure storage, push, camera, background) needs a real-device check, which is a human step.
- The tester proves the browser path. The owner confirms device behaviour with a short checklist.

## 6. Evidence locations (in the repository)

- `docs/evidence/tribe/phase-<NNN>/` holds the phase ledger, run records and redacted proof.
- `docs/evidence/tribe/pockets/<CS-id>/` holds the per-pocket ledger row and proof.
- `docs/decisions/` holds decision records (ADR style) whenever the build differs from the books.
- Never store real personal data, tokens, signed URLs or private file contents in evidence (PB p.23–24).
