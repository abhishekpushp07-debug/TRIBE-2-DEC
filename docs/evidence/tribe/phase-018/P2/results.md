# Tribe 18 P2 · CS-023 Mute (REQ-107..110, JRN-84..86)

## Backend
- **`relationships_mutes`** has one document per (viewer, target, scope). `_id` is an opaque `mut_` ID derived
  from the three.
  - Fields: `viewer`, `target`, `scope`, `until` (absolute, or null for until removed), `at` and `rev`.
  - Durations: `8h`, `7d`, `30d`, `until_removed`.
  - Re-muting replaces the old mute, with a compare-and-set on `rev`. The first mute is an upsert, and a racing
    duplicate key retries.
  - Scope `topic` is representable (`SCOPES`) and refused with 422 `mute_scope_unavailable`.
  - Migrations: `relationships.0003` indexes `(viewer, _id)` for the list; `0004` indexes `until` (sparse) for the
    sweeper. Both are completed in preview.
- **Routes** (`modules/relationships/mute_routes.py`) are behind `relationships.mutes`: registry v14, audience test,
  off in production, set on in preview by an audited CLI change. They use T11 idempotency (`relationships.mute`,
  `relationships.unmute`), T12 problems and the protected budget.
  - `POST /api/v1/mutes {handle, duration, scope?}` → `{handle, muted: true, until}`. Muting yourself is 422
    `mute_self`; an unknown handle is the canonical 404; an unknown duration is a 422 validation error.
  - `DELETE /api/v1/mutes/{handle}`: no active mute, an expired mute and an unknown handle all give the canonical 404.
  - `GET /api/v1/mutes` lists only my active mutes, with `until` and `seconds_left` (null means until removed),
    using the T11 signed cursor.
- **Viewer-only (REQ-107): my documented choice is to emit no event.**
  - No event type is registered with a viewer-only scope, so none is emitted and the T15 registry is unchanged.
  - The target's `policy_epoch` is not bumped, and the target is never notified.
  - The target's card of the viewer is byte-identical and keeps the same ETag.
- **Expiry at read time (REQ-108):**
  - A mute holds while `until` is null or `until > clock()`. `clock` can be injected.
  - No job re-applies a mute. The optional `sweep_expired` (not scheduled in this phase) removes only documents
    still expired at the `rev` it read (`sweep_one`), so it is idempotent and never touches a newer re-mute.
- **`policy.filter_candidates(viewer_id, items, author=…)` (REQ-109)** is in `modules/policy/filter.py` and exported
  from `policy`.
  - It is the final filter of a list page. It drops items whose author is blocked either way with the viewer, or
    muted by the viewer now.
  - The facts come from the relationship provider's new `hidden(viewer, authors)`: one query on blocks and one on
    mutes per page, never per item.
- **The card marker:** the viewer's own card answer carries `muted: {until}`, through `providers.mute_for`, and it
  enters the viewer's ETag class only.

## Contract
- The route table changes by exactly the 3 mute routes. `routes_digest` is now `sha256:8f9b1a47…4316` (P1: `…3624`).
- **One more change, needed for REQ-109's marker, for your ruling:** the card response gains the optional
  `muted.until`. It's an additive response field, so the contract check against N-1 = T17-C1 gives 0 findings.
- In the mobile `api-use.json`, the 3 mute routes go in `unchecked`, checked against the T18 snapshot: 0 findings.

## Tests: `backend/tests/test_t18_p2_mutes.py` (5 tests, fake store)
| Test | What it proves |
|---|---|
| JRN-84 | **Feed and old cursor:** a fixture feed's page 2, fetched with a cursor captured before the mute, has B's items, and `filter_candidates(A, …)` drops all of them. **B is unaffected:** B's filter returns the page unchanged; B's card of A is byte-identical with the same ETag; B's epoch is unchanged; 0 events in the outbox; no `pending_events`; B's own mute list is empty. **A's side:** A's card of B has `muted.until`, and A's list shows `seconds_left` of about 8 h. |
| Rules | `topic` gives 422 `mute_scope_unavailable`; `2h` gives 422; self gives 422 `mute_self`; unknown gives 404. `until_removed` has `until` null, and a re-mute is rev 2 on one document. The list pages with the cursor and shows the time left (null, 30 d, 8 h). Unmute works; a second unmute gives a 404 byte-identical to an unknown handle. |
| Flag | Flag off: all 3 routes give 404. |
| JRN-85, Q-4 | 200 mutes of 8 h on an injected clock. **Before expiry:** at until − 1 s all 200 are active. **After expiry:** 5 forward jumps, one of them back again but still past `until`, with every evaluation done twice (`muted` and `hidden`): **0 active past `until`**. **Re-mute against the sweeper:** half are re-muted after expiry, then the sweeper runs on its stale reads. It removes exactly the 100 still-expired ones, and a second run removes 0 (idempotent). **0 re-applied:** all 100 re-mutes survive at rev +1. |
| Cost | `filter_candidates` on a 50-item page from 25 authors (1 blocked, 1 muted), with real providers, over 300 calls: p50 **0.88 ms**, p95 **1.12 ms** in-process (2 lookups per page). |

Updated pins: e1 digest and route lists (+3 mute routes), ledger count 30 (+2 migrations), the known-flags set, and
the registry version 14. The P1 test runner also mounts the mute router.

## Expo: JRN-86 (real Expo web screenshots in `screens/`)
- **On `/u/[handle]`, More** shows Block, plus Mute, or Unmute when I have this person muted (from the card's
  `muted` marker, or the action just taken).
  - Mute opens a sheet with 8 hours, 7 days, 30 days, Until I unmute and Cancel.
  - The sheet says "They won't be told, and nothing changes for them".
- **Settings → Muted accounts** is a second row on Profile under Blocked accounts, each row shown while its flag is
  on. The list shows the time left ("7 days left", "8 hours left", "Until you unmute"), with Unmute, plus loading,
  empty, error, retry and "Show more".
- **Wiring:** the T11 client is reused, query keys carry the account, and sign-out clears the cache.
- **Copy:** 19 new strings in English and Hindi with no final punctuation. P1's "Coming soon" placeholder is
  removed.
- **Mobile checks:** tests 56/56, `tsc` clean, `eslint` 0 errors.

| File | Shows |
|---|---|
| `jrn86-1-mute-sheet.jpeg` | More → Mute → the duration sheet |
| `jrn86-2-muted.jpeg` | Muted for 7 days |
| `jrn86-3-more-shows-unmute.jpeg` | More now offers Unmute |
| `jrn86-4-profile-rows.jpeg` | Profile → Blocked accounts and Muted accounts |
| `jrn86-5-muted-list-time-left.jpeg` | The list: "7 days left" and Unmute |
| `jrn86-6-unmuted-empty.jpeg` | After Unmute: the empty state |

- These are signed in through the real email-code screens and opened by deep link. There is no mocked response in
  P2.
- As in P1, another member's real card is "unavailable" in preview, because no campus providers exist yet. That's
  why the card area shows that state, and why the marker isn't shown on screen; the backend tests prove it.

## Checks
- **Q-4:** 200 expiries, 2,000 evaluations: **0 active past `until`, 0 re-applied**. 100 re-mutes kept (rev +1),
  100 swept, 0 swept on the second run.
- **Full suite:** `python -m pytest -q -p no:cacheprovider` from `backend/`, with nobody writing under `backend/`:
  **`904 passed, 6 skipped, 289 warnings in 917.97s`**, exit 0, first run.
- **Gates:** contract check `[]` (`ok: true`), events gate `[]`, policy gate `[]`.
- **Web `client-build`:** 4 of 4.
- **Harness `--profile read-only`:** exit 0, hygiene clean.
- **Preview:**
  - every `paused` false, `scopes` `{}`, no alarm;
  - the storage breaker `closed`, not forced;
  - no unfinished migration;
  - `relationships.mutes` on in preview (audited).
