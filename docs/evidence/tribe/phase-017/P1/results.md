# Tribe 17 P1 (CS-019): the policy module and profile field audiences: results

REQ-85 to REQ-89 · JRN-65 to JRN-68 · Q-1, Q-7. Backend only. Design: `docs/policy/audience-policy.md`.

## Routes (flag `profile.cards`: on in preview by an audited environment rule, off in production)
- `GET /api/v1/profile/me`: returns `{profile_rev, policy_epoch, fields: {display_name, headline, pronouns:
  {value, audience}}}`. Before the first edit it returns rev 0 with the defaults: display_name Campus, the others
  Owner.
- `PATCH /api/v1/profile/me`: takes `{expected_rev, fields: {name: {value?, audience?, public_assent?}}}`.
  - One compare-and-set on `profile_rev`. The first write is an upsert on "no rev yet", so its duplicate-key race
    is also a conflict.
  - A success bumps `profile_rev` and `policy_epoch` and appends `profile.changed` (IDs only) in the same document
    write.
  - It uses T11 idempotency (`profile.me.patch`), the `protected` budget class and T12 problems.
- **Problem codes:**

| Code | Status | When |
|---|---|---|
| `profile_conflict` | 409 | `expected_rev` is stale; the body carries the current `profile_rev` |
| `profile_invalid` | 422 | a text rule or unknown field; the body carries `field` and `rule`, never the value |
| `profile_audience_unavailable` | 422 | Recipients, Tribe or Invited: representable, not offered in this phase |
| `profile_public_ineligible` | 403 | Public without the owner's eligibility |
| `profile_public_assent_required` | 422 | Public without `public_assent` on that change, including a value edit of a field that is already Public |

- Flag off: the canonical T12 404.

## Text rules (REQ-86)
- The value is NFC normalised, then trimmed.
- These characters are refused: Cc, Cf (zero-width, bidi), Zl, Zp, Co, Cs and Cn.
- URLs, `www.`, bare domains and emails are refused. The check also runs on the NFKC case-folded text, so
  fullwidth `ａｎａ．ｃｏｍ` is refused.
- Lengths are 1–40, 0–120 and 0–20 code points.
- 13 refused cases and one normalisation case pass.

## Journeys
- **JRN-65:** the owner sets display_name to Campus and headline to Owner, then reads their profile. The values
  are saved and `profile_rev` and `policy_epoch` are 1. `pending_events` holds exactly the five keys
  (`event_id, type, entity_id, rev, at`). After a relay pass, `events_outbox` holds `profile.changed` with no
  value or audience in it.
- **JRN-66:** 20 rounds of two concurrent PATCHes with the same rev. Round 0 races the upsert. Every round had
  exactly one 200 and one 409 `profile_conflict`, which carries the new rev. The final rev is 20.
- **JRN-67:**
  - Public without eligibility gives 403 `profile_public_ineligible`.
  - With fixture eligibility but no assent, it gives 422 `profile_public_assent_required`.
  - Tribe gives 422 `profile_audience_unavailable`.
  - With assent, it gives 200 and `public_assent_at` is stored.
  - No refusal echoes the value.
- **JRN-68 / Q-1:**
  - The 13-role matrix (PB p.18) ran with fixture providers. The owner is on `CAMPUS_A_001` and Tribe
    `TRIBE_T_001`, eligible, with assent.
  - The expected audiences for each role are written by hand in the test, not computed by the policy.
  - It covers 3 fields × 3 audiences (Owner, Campus, Public).
  - **Result:** 442 checks, **0 false allows** and 0 false denies, so every decision matches the lattice.
  - The enforcement points that exist today:
    - mutation: a non-owner's edit never changes the owner's profile;
    - stored state: the stored typed scope is exactly what was chosen, and no viewer id is stored;
    - direct read: `store.read_for`;
    - cached delivery: the old-client read, which is always rebuilt from the current epoch;
    - logs: every logger at INFO plus `modules.*` at DEBUG. No value appeared. The driver's DEBUG command monitor
      is never enabled;
    - exports: `receipt_outcomes` and `dlq_summary` plus their manifests contain no value;
    - events: 20 `profile.changed` events, all IDs only.
  - Projection, search, notifications and realtime don't exist yet for profiles.
- **The gate:**
  - `python -m modules.policy.gate` gives `{"findings": []}` on the tree.
  - On a fixture module that compares `post['audience'] == 'public'`, filters on `p.get('audience') in (...)` and
    imports `Level`, it reports `audience_compare` (2), `audience_branch` (2) and `lattice_internals` (1).
  - Presence checks (`is None`, `'audience' in post`) are not counted.
  - Five pre-existing non-content uses are allowlisted with exact counts and reasons in
    `docs/contracts/policy_allowlist.json`: the flag rollout audience, the T15 projection data class, and the T16
    purpose audience hook, which P3 moves into the policy.

## REQ-88 (stale epoch)
- 200 races: widen to Public, snapshot the subject, then narrow to Owner while a guest read runs concurrently.
- 0 hidden fields were served after narrowing.
- The stale snapshot would have allowed all 200 times. That is exactly the cached permission the read path never
  uses.
- The real providers today: Campus reaches only the owner, and another account and a guest get `{}`.

## All six lattice levels
- Owner, Recipients, Campus, Tribe, Invited campuses and Public are each checked against a hand-written reach
  table, and each passes.
- The checks also cover:
  - `narrowest`;
  - round trips through `to_doc` and `from_doc`;
  - an unknown kind (`UnknownAudience`; a stored one is read as Owner and denied);
  - a closed subject;
  - `public_ineligible` and `public_no_assent`.

## Q-7
10,000 `decide` calls: p50 **1.11 µs**, p95 **1.49 µs**, p99 1.54 µs. The Must is 500 µs and the Plan 100 µs.

## Boundaries (REQ-99, REQ-100)
- New code is only in `modules/policy/` and `modules/profile/`. The other changes are registry entries: the flag,
  the event contract, the producer type, the relay source and the router include. Plus the contract snapshots,
  the migration, tests and docs.
- No mobile change. Identity responses and auth are unchanged.
- The profile module never reads identity collections: the direct-access gate is clean, and the only new
  allowlist entry is the outbox relay.

## Full suite (the supported way, `python -m pytest -q -p no:cacheprovider`)
`843 passed, 6 skipped, 114 warnings in 809.50s (0:13:29)`, exit 0.

## Preview and gates
- `python -m modules.platform_api.contract check`: `"findings": []`. `python -m modules.platform_contracts.gate`:
  `"findings": []`. `python -m modules.policy.gate`: `"findings": []`.
- `routes_digest` (live `/api/v1/release`): `sha256:f7ba757876a37a9d40bef43bb79e5291953b180ff569e0fe865115dd105f5ce9`.
  - The change is exactly `GET` and `PATCH /api/v1/profile/me`.
  - Without the storage and profile routes, the digest is still the T9-C1 to T15-C1 base `sha256:640c1631…7fed`.
  - T16-C1 was `89f56c…0ac4`.
- Live: `/api/openapi.json` lists `/api/v1/profile/me` (get, patch). Unauthenticated `GET` gives 401.
- Harness `--profile read-only`: exit 0 (`docs/evidence/tribe/runs/run_20261205t015851z_64bcca.json`).
- Hygiene: `clean: files_scanned=493 binary_skipped=200 hits=0`.
- Events `ops status`:
  - `paused` all false, `scopes` `{}`, every alarm false;
  - open DLQ 0;
  - storage breaker `closed`, not forced.
