# Tribe 18 P3a · CS-024 close an account: request, grace, cancel (REQ-111/112; D-65). Backend only

## What was built
- **`modules/identity/deletion.py`**, the workflow (identity owns it):
  - **`identity_deletions`:** one document per account (`_id` = account ID), `state` pending or cancelled, with
    `requested_at`, `effective_at` = requested + 14 days, and `rev`.
  - **Request** is idempotent: a pending request is returned unchanged. Otherwise it is an upsert or compare-and-set
    on `rev`, then `devices.end_others`, which ends every OTHER session (reason `signed_out_elsewhere`) and keeps
    this one so the member can cancel.
  - **Cancel** is a compare-and-set on `(state pending, rev, effective_at > clock)`. A stale rev, already
    cancelled, or after `effective_at` all give 409 `deletion_conflict` with the current `state` and `rev`.
  - **Notices:** each change appends its IDs-only event (`identity.deletion_requested` /
    `identity.deletion_cancelled`, entity = account, rev = the deletion rev) to the document's own `pending_events`
    in the same write (the T13 outbox), so a notice is never lost or doubled.
    - Registered in T15 (producer identity, ids_only, 90 days, consumer **security_notice only**). Relay
      `SUBSCRIPTIONS` and `SOURCES` gain `identity_deletions`, plus a matching `direct_access_allowlist` entry and
      migration `identity.0014`.
    - The consumer's bilateral lines are "Your account is set to be deleted. Sign in within two weeks to cancel" (no digits or links, per the T13 notice rule) and
      "Deleting your account was cancelled", in English and Hindi with no final punctuation (D-35).
  - **The `Lifecycle` provider** is installed into `policy.providers.REAL.lifecycle`. An account with a pending
    deletion is **closing**.
- **`modules/identity/deletion_routes.py`**, `/api/v1/account/deletion`:
  - Behind `identity.erasure`: registry v15, audience test, so off in production; an audited environment rule sets
    it on in preview.
  - Signed in only, with T11 idempotency (`identity.deletion_code`, `identity.deletion_request`,
    `identity.deletion_cancel`), T12 problems and the protected budget.

  | Route | What it does |
  |---|---|
  | `POST /code` | The **purpose-bound erasure code**: scope `erasure:<account>`, sent to the main email (`template(..., erasure=True)`: "code to delete your account"), with the same caps as sign-in codes. A scoped code lives apart from the sign-in code, so it can never be spent by sign-in. |
  | `POST {code?}` | The proof is that code, or a sign-in under 10 minutes old on this session (the session's `created_at`; a refresh keeps it). Otherwise 403 `erasure_proof_required`. A wrong or spent code is 400. |
  | `GET` | Status: `none`, `pending` with `effective_at`, or `cancelled`. Signing in during grace shows it; nothing on the sign-in path cancels a deletion. |
  | `DELETE ?rev=` | Cancel during grace. It restores visibility. |

- **Policy:**
  - `OwnerFacts.closing` comes from `lifecycle.closing()` in `owner_facts`, and `profile.store.subject` sets the
    Subject state to `closing`. `decide` already denies any state that isn't `active`, so the card, preview and
    avatar (grant and use, re-decided at use) all deny.
  - `filter_candidates` also drops closing authors (`lifecycle.closing_among`).
  - `policy.providers.closing()` makes block and mute *writes* (POST) that target a closing account give the
    canonical 404. Unblock and unmute (DELETE) stay allowed, because removing your own row is harmless.
  - `Providers.lifecycle` defaults to `NoLifecycle`, so fixture worlds without it are unchanged.
- **`email_otp.template`** gains `erasure`; sign-in is otherwise unchanged.

## Tests: `backend/tests/test_t18_p3a_deletion.py` (5 tests, fake store, fake mail sink)
| Test | What it proves |
|---|---|
| Purpose and proof | **Proof required:** once the session is over 10 minutes old (clock injected), no proof gives 403. **The code is purpose-bound:** the erasure mail says "delete your account". The erasure code at `/auth/email/verify` gives **400: it can't sign in**. A sign-in code used as erasure proof gives 400. A wrong code gives 400. **Single use:** the right code gives pending, and reusing it gives 400. |
| Sessions and grace | Two sessions: request from session 1 gives pending, and repeating it returns the same answer. **Session 1 is kept (200) and session 2 is ended (401).** `effective_at − requested_at` is exactly 14 days. A sign-in during grace gives status **still pending**. One request event. |
| Cancel races | A stale rev gives 409. **20 concurrent cancels at the right rev: exactly 1 × 200 and 19 × 409.** Re-request, then a clock jump past `effective_at`, then cancel gives 409. Exactly 1 cancel event and 2 request events. |
| Closing matrix | Control before: card 200, grant 201, media 200, own preview has fields, the feed has A's items, block and mute 200. **During closing: 0 allows** over the card, avatar grant, avatar media through a grant made before closing, own preview, `filter_candidates`, the block write and the mute write. The card 404 is byte-identical to an unknown handle's, `/me` still gives 200, and **cancel restores the card (200)**. |
| Notices | Both lines are bilateral and follow the copy rule. |

The P1 test helpers (`run`, `campus_world`) now mount the deletion router and carry the real lifecycle provider.

## Contract
- Exactly 4 operations are added: `POST`, `GET` and `DELETE /api/v1/account/deletion`, and
  `POST /api/v1/account/deletion/code`.
- `routes_digest` is now `sha256:a0b2ff38…4e28` (P2: `…4316`).
- The mobile `api-use.json` is unchanged, because the app doesn't call these routes yet. P3c adds them to
  `unchecked` with the Expo screens.
- Pins updated: e1 digest and route lists, ledger 31 (+1 migration), the known flags, the registry version 15, and
  the T15 consumer expectation for the two notice-only types.

## Real sink codes used: 0
I made no live deletion request: on preview it would send the two real notices through the shared sink, so I saved
the 2-code budget for P3c's Expo proof. The live API answers `404` on an anonymous GET while the flag is evaluated
without an account; it is on for test-cohort accounts.

## Checks
- **Full suite:** `python -m pytest -q -p no:cacheprovider` from `backend/`, with nobody writing under `backend/`:
  **`909 passed, 6 skipped, 291 warnings in 918.90s`**, exit 0.
- **The first full run is discarded:** `908 passed, 1 failed`.
  - The failure was the T13 notice rule (`test_every_notice_ends_with_the_support_line_and_has_no_link`), which
    allows no digits in a notice. My request line said "14 days".
  - It now says "Sign in within two weeks to cancel", and the targeted tests are green.
- **Gates:** contract check `[]` (`ok: true`), events gate `[]`, policy gate `[]`.
- **Harness `--profile read-only`:** exit 0, hygiene clean (`run_20261205t075056z_17891a.json`).
- **Preview:**
  - every `paused` false, `scopes` `{}`, no alarm;
  - the storage breaker `closed`, not forced;
  - no unfinished migration (`identity.0014` completed);
  - `identity.erasure` on in preview by an audited change.
