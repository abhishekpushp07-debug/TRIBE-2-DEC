# T21 P2: publication entitlement (CS-140, REQ-194, REQ-195) and the D-100 carries

Labels: **[M]** measured, **[I]** inferred, **[G]** guessed. Numbers come from `measure.json` (written by
`tests/test_t21_p2_entitlement.py`).

## Built
- **`trust.entitlement(actor, action, audience, expected_rev)`:** the one publication gate. It checks:
  - that the action key is registered;
  - the revision (an integer of 0 or more);
  - identity state through `policy.providers.owner_facts` (erased, then closing);
  - each intended audience through `policy.may_set`;
  - blocks, for actions registered with a counterparty;
  - moderation state through `providers.moderation.hidden`;
  - restrictions through `trust.check`.
- **Fails closed:** any exception is `{"allow": false, "reason": "error"}`.
- **Fixed reasons (`trust.REASONS`, 11):** `action_unknown`, `revision_missing`, `identity_closing`, `identity_erased`, `audience_unavailable`, `public_ineligible`, `public_no_assent`, `blocked`, `moderation_hidden`, `restricted`, `error`.
- **Registry:** `trust.register(action, capability, blocks=…)`. It now holds `profile.audience` (`profile.edit`) and `profile.avatar.publish` (`profile.avatar`). Posts, comments and chat register the same way.
- **Wiring:**
  - **`PATCH /profile/me` with an audience change:** goes through the gate. A deny returns `403 publication_not_allowed` with `reason` (and `capability`/`until` when restricted), and nothing changes.
  - **Scope reasons:** they keep the store's existing answers (`422 profile_audience_unavailable`, `403 profile_public_ineligible`), so existing clients see no change [deviation, below].
  - **A PATCH without audience fields (an old client):** each field keeps its own audience, never wider. P1's `restricted` check is unchanged there.
  - **`POST /profile/me/avatar`:** goes through the gate.
- **AST policy gate:** `[]`. The route builds its intended scopes without an audience-named branch.

## JRN-133 [M]
- **Old-client PATCH** (value only): 200. The audience stays `owner`, the same as before.
  - Positive control: a new client's widening to `campus` gives 200 and `campus`.
- **Restricted member widening to campus:** `403 publication_not_allowed`, reason `restricted`, `capability: profile.edit`, `until` present. The profile (rev, value, audience) is unchanged.
- **Hidden member publishing an avatar:** `403 publication_not_allowed`, reason `moderation_hidden`. The profile, including the existing avatar, is unchanged.
- **Closing member** (a pending deletion row inserted as a test fixture [M]): widening and avatar publish both give `403 publication_not_allowed`, reason `identity_closing`. The profile is unchanged.
  - Positive control: once the row is removed, the same member's widening gives 200.

## Cold, warm, page boundary [M]
- **Setup:** 5 accounts (ok, restricted on `profile.edit`, hidden, closing, boundary) × 2 actions.
  - The boundary account has 150 restriction rows for another capability ahead of the one that matters (the 151st), which crosses Mongo's first cursor batch of 101.
- **Results:**

| Phase | Probes | Wrong allows | Wrong denies |
|---|---|---|---|
| Cold (the first call in a fresh event loop) | 10 | 0 | 0 |
| Warm (50 rounds) | 500 | 0 | 0 |
| Page boundary | 10 | 0 | 0 |

- **"Cold" caveat:** creating the members had already touched the providers once, so it is cold for entitlement only [I].
- **Fail-closed probes:**
  - an unknown action (`post.create`) gives `action_unknown`;
  - a missing revision gives `revision_missing`;
  - a malformed audience gives `error`.
- **Oracle bug the probe caught:** my first oracle expected the account restricted only on `profile.edit` to be denied `profile.avatar.publish` as well. The gate allowed it, which is correct, so I fixed the oracle.

## Q-5 [M]
- Over 200 warm audience PATCHes, `entitlement` (which includes `trust.check`) added p95 **2.122 ms** (median 1.874 ms). The limit is 20 ms.

## D-100 carries [M]
1. **Rolling 24 h window:**
   - Signals are now one row per kind and account, keeping the hit times of the last 24 h (capped at 100). The count is the window size.
   - **Across UTC midnight:** 15 blocks at 23:00–23:14 on 12-06 and 10 at 00:30–00:39 on 12-07 give 1 row, count 25 and 1 S2 case. The old per-day rows would have been 15 and 10, so no case.
   - **Control:** 20 blocks, then 5 more 25 h later, give 1 row, count 5 and 0 cases.
   - JRN-132 still passes (the row's fields now include `hits`).
2. **Signals end to end:**
   - **Report limit:** the reporter already had 20 reports this hour (fixture rows on the real `safety_reports` collection). Three real `POST` reports give `[429, 429, 429]`, then 1 `report_limit` row (count 3), 1 open S2 case, 0 restrictions, and `check` gives `None`.
   - **Rejected uploads:** five `application/x-msdownload` upload attempts give `[415 type_not_allowed] ×5`, then 1 `upload_rejected` row (count 5), 1 open S2 case, 0 restrictions, and `check` gives `None`.
   - **Control:** a valid upload gives 201.
   - **Collections queried:** `safety_cases`, `safety_reports`, `trust_abuse_signals`, `trust_restrictions`.
3. **This pocket's one full suite run:** 1025 passed, 6 skipped, 0 failed (20:50). It includes P1's Q-1 positive controls with the `by.account` field and the purge of trust rows; the session guard used it and swept 57.

## Gates and preview [M]
- **Gates:** contract `[]` (OpenAPI unchanged), events `ok []`, policy `[]`, schema plan `[]`. Harness exit 0, hygiene clean (631 files).
- **Preview queries:**
  - **Collections queried:** `identity_accounts`, `identity_sessions`, `safety_staff`, `safety_cases`, `safety_hidden`, `trust_restrictions`, `trust_abuse_signals`, `storage_holds`, `events_dlq`, `identity_deletions`. `trust_restriction_heads` is absent.
  - 1 account, 0 test-address accounts.
  - Staff 0, cases 0, hidden 0, restrictions 0, holds 0, open DLQ 0.
  - All 9 workers unpaused, scopes `{}`, breaker closed and not forced.
- **Leftover signals:** after the suite, 4 `trust_abuse_signals` rows (3 blocks, 1 upload) belonged to accounts already deleted by the live checks' own `devhelp.delete_accounts` (no case). I deleted them, and `delete_accounts` now removes an account's trust rows too, as the guard's purge already did.

## Deviations
- **Scope denials keep the existing codes:** they are not remapped to `publication_not_allowed`, so old clients and the existing tests see no change. The portable 403 covers the new reasons (identity, moderation, restriction, revision, action, error).
- **Revision check:** the gate checks that the revision is well formed only. A stale revision is still the store's existing `409` CAS conflict, so allowed calls behave as before.
- **No counterparty yet:** no current action has one, so the block check is registered but not exercised [I].
- **Closing fixture:** the closing state in the tests is a fixture row, not the deletion flow.
