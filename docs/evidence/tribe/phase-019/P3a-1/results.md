# Tribe 19 · P3a-1: staff grants, claims, queues and the audited case read (CS-135; REQ-138-REQ-141, REQ-148; JRN-102-JRN-104; Q-4, Q-5; D-72-D-74)

## Built
- **Grants (`safety/staff.py`, `safety_staff`):** one row per staff account.
  - It holds the role (`moderator` or `lead`), the lanes (a subset of L and S0–S3, stored in severity order) and the
    scope `platform`.
  - `campus` and `tribe` scopes are representable (`SCOPES`) and refused as `scope_unavailable` until Tribe 23.
  - `live_grant` is read on **every** staff request, with no cache, so a revocation applies to the next request.
- **`python -m modules.safety.ops staff grant|revoke|list`:** the only way to change a grant.
  - Every accepted call writes one IDs-only `identity_audit` row (`safety_ops:staff_grant`, `_revoke`, `_list`).
  - It refuses with exit 2, and writes no audit row, for: an address in the operator or reason, a reason under 8
    characters, an unknown role, lane or account, or a campus or tribe scope.
- **Routes (`safety/staff_routes.py`, `/api/v1/safety/*`):**
  - `GET staff/me`
  - `GET queues` (the P2 `cases.queues`)
  - `POST claims` (claim next)
  - `POST claims/{case_id}/renew`
  - `DELETE claims/{case_id}`
  - `GET cases/{case_id}`

  Two gates run before the body is read:
  - `require_flag("safety.console")`;
  - `require_staff`, which raises `FlagOff` for a signed-out caller or a member without a grant.

  Every refusal is `problem_404(path)`, the canonical 404, and that includes someone else's claim and an unknown
  case. The routes use the `safety` budget class.
- **Claims:**
  - Claim next is one `find_one_and_update` per lane, in severity order (S0, L, S1, S2, S3 ∩ the claimant's lanes).
    It sorts on `due_at`, and its filter matches only a case with no live claim (`claim` null or `claim.until ≤ now`).
  - The pipeline update increments `claim_seq`, which is the fence, and sets `claim {by, fence, until = now + 15 min}`.
  - Renew and release are compare-and-sets on `claim.by` with a live `until`.
  - An expired claim needs no write: the next claim treats it as free.
- **Case read:** only the live claimant gets it. It returns:
  - severity, state, `rev`, `due_at`, the report count and `first_received_at`;
  - categories with counts, and the due time of each report;
  - the notes (category, note and received time only);
  - `subject.fields`, from `profile.store.staff_view` (decided by `policy.staff_visible`).

  The avatar comes with a **staff-bound T16 read grant** from `reads.issue`. `profile.avatar.avatar_rule` allows it
  only while the staff account holds a live grant **and** a live claim on an open case about that member, and the
  member shares the avatar beyond Owner. After release, a new grant gets a 404.

  It never returns a reporter's account ID, handle or email, or an Owner-only field: the case's `reporters` list and
  the reports' `reporter` are never projected. Every read inserts one IDs-only row in `safety_access`
  (`_id`, `staff`, `case_id`, `at`).
- **D-74 amendment:** each case now keeps `first_received_at` (`$min` on attach), and `queues` takes the oldest age
  from it, falling back to `created_at` for a case without it.
- **Flag `safety.console`:**
  - It is standard risk, audience test and server-only, and `REGISTRY_VERSION` goes 16 → 17.
  - It is on in preview through the audited CLI (operator `E1-T19-P3a-1`) and off in production, which has no rule.
- **Migration `safety.0006`** is the `safety_access` index (case_id, at). The ledger goes 37 → 38, and the two new
  collections are declared in `COLLECTIONS`.
- **Contracts:**
  - `/api/openapi.json` has the 6 routes, and `docs/contracts/openapi.json` was refreshed with `contract snapshot`.
  - The routes digest is now `sha256:89b22060…e50a`.
  - `added_routes` and the digest pins were updated.
  - The 6 routes are in mobile `api-use.json` `unchecked`, with a one-line adjustment to the mobile test.
- **`/app/memory/test_credentials.md`:** has the exact grant (moderator or lead) and revoke commands. No standing
  preview moderator is kept.

## The policy change (shared contract)
- **Reason:** REQ-141. A reviewer must judge what a member shows to others, never what the member kept to
  themselves. That is an audience decision, so it lives in `policy`.
- **Change:** a new pure helper, `policy.staff_visible(FieldAudience) -> bool`, which is `level(scope) >
  Level.OWNER`. It is exported from `modules.policy`. `decide`, `may_set`, `is_public` and the lattice are
  unchanged.
- **Impact list (every caller):**
  1. `profile/store.py` `staff_view`: the fields in the case read.
  2. `profile/avatar.py` `avatar_rule`: the staff-bound read-grant path. It runs only after `policy.decide`
     refuses, and needs a live claim through `safety.staff.claims_subject`.

  Member-facing reads (cards, My profile, the avatar for members) do not call it.
- **Regression run of the policy tests:**
  - `test_t17_p1_policy_profile`, `test_t17_p2_card`, `test_t17_p3_avatar`, `test_t17_r3_first_write`,
    `test_t18_p1_blocks`, `test_t18_p2_mutes`, and e1 `t17_jrn68_matrix`, `t17_jrn69_70_card` and
    `t17_jrn74_77_avatar`: **72 passed**.
  - A new pure test covers the helper: Owner gives false, Recipients, Campus, Tribe and Public give true.
  - The policy (AST) gate gives `[]`.

## Measured (`measure.json`)
- **Q-5 / JRN-103:** 5,000 S3 and 3 S0 cases were queued and the moderator claimed four times, in 3 runs.
  - In every run the first three claims were the S0 cases in `due_at` order (+5 m, +20 m, +40 m), and the fourth
    was S3.
  - **S0 first: 100% (Must 100%).** Claim time: 3.17, 3.37 and 3.08 ms per claim (final run).
- **Claim race:** 200 rounds of two staff calling claim next on one open case at once gave **0 double claims**, with
  200 claims won.
  - Renew, release and read by the other staff member are all 404.
  - After a release the case comes back to the queue.
  - After expiry (+16 m) the next claim takes the case with a higher fence, and a renew with the old claim is 404.
- **JRN-102:** for a signed-out caller and a non-staff member, all 6 routes answered `404` with the **same bytes**
  as `problem_404(path)`, the same `content-type` and the same `cache-control`.
  - Grant gives 200 on `staff/me` and `queues`. After revoke, the **next** call is that same 404.
  - With the flag off, even staff get the same 404.
  - Grant and revoke each left one audit row, with no address.
- **JRN-104 / Q-4:** two reporters reported B (harassment, then intimate_imagery, each with a note), triage ran, and
  a moderator claimed and read the case.
  - The read showed S0, `{harassment: 1, intimate_imagery: 1}`, both notes, 2 due entries and rev 2.
  - B's shared `display_name` and avatar (with a read grant) were present. B's Owner-only `headline` was absent.
  - The avatar fetch with the staff grant was 200. After release, the case read and a new grant were both 404.
  - One `safety_access` row was written, with keys `_id`, `staff`, `case_id` and `at`.
  - Q-4: 8 needles (both reporters' account IDs, handles, full emails and email local parts) were scanned across
    every staff response, every `moderation.report_received` event and every app log line at INFO from report to
    release. **Found: 0 (Must 0).**

## Tests
`backend/tests/test_t19_p3a1_staff.py` has 7 tests, each on one loop and one client.

Pins updated:
- the routes digest and route list (e1 `t13_jrn10`, `t16_jrn64`) and `added_routes`;
- the ledger, now 38;
- `REGISTRY_VERSION`, now 17;
- the preview-on flag set, now with `safety.console`;
- `test_t16_p5_breaker` `ALLOWED`: `safety/staff.py` may import storage, to issue the grant, with no provider call;
- `test_safety_class`: the check is now on the safety **class** rather than the `safety.` name prefix, because
  `safety.console` is a standard-risk key (see the deviations in the report).

## Tester and follow-ups
The tester (`test_reports/iteration_19.json`, backend only, no email codes) passed everything, on the live preview
and in the file. It raised two minor points, both fixed and covered by tests:
- the case read and renew now need the case to be `open`, so a case closed in P3a-2 is not readable;
- the grant CLI now refuses an erased account (`account_unavailable`, exit 2, no audit row).

## Checks on the final tree (all measured)
- **Full suite:** **952 passed, 6 skipped** (945 + 7).
  - An earlier full run had one failure: the harness `db.writes_confined` check inside `test_full_read_only_run`.
    It passed alone (8/8) and in the next full run. It is inferred to be a concurrent live-preview write from
    another test during the harness window, which I did not reproduce.
- **Contract check:** findings `[]`. **Events gate:** `True []`. **Policy gate:** `[]`.
- **Read-only harness:** exit 0, hygiene clean (563 files).
- **Preview:**
  - workers unpaused, scopes `{}`;
  - outbox open 0 for `security_notice` and for `safety_triage`;
  - DLQ open: none;
  - storage breaker closed and auto;
  - `ops safety staff list` gives `[]`: no standing moderator.
- **Live smoke on preview** (measured), with synthetic devhelp accounts and no email codes:
  - non-staff got 404;
  - grant, report, then triage gave an S1 case; claim and read gave 200 without the reporter's ID;
  - release gave 204, and after revoke the next request was 404;
  - all of it was removed afterwards (accounts, report, case, version, access row).
