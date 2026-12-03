# Tribe 68 — Adult dating lane I (closed flag)

Source phase(s): **O** · Pockets: **3** · Supplemental prompts: EP-23, EP-24

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-103 · Enable a private adult dating profile

`Phase O · Opt-in adult dating · Authoritative write · PB p.237–238 · AR p.331–332` · Status: **Planned**

- **Outcome:** Confirm verified 18+ eligibility and opt-in separately from general features, with limited audience and clear exit.
- **Build scope:** Map dating_profiles, age_eligibility, interests, intro_conversations and authority account_pair_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to dating.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: dating_profiles, age_eligibility, interests, intro_conversations. Ownership key: account_pair_id.
- **Race to handle:** A previously eligible proof becomes contested and a cached profile stays discoverable.
- **Done when (real path):** Dating goes inactive pending proof, general profile is unaffected and no precise proximity or raw proof leaks.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure narrow query window and entirely separate sensitive data with the applicable limit: p95 500 ms authorized list. New sends strongly checked. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 500 ms authorized list. New sends strongly checked. Measure narrow query window and entirely separate sensitive data. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for opt-in adult dating. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned dating.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-104 · Discover eligible dating candidates

`Phase O · Opt-in adult dating · Read and view · PB p.239–240 · AR p.333–334` · Status: **Planned**

- **Outcome:** Apply separate opt-in, boundaries, age, policy preferences and block checks before projection.
- **Build scope:** Map dating_profiles, age_eligibility, interests, intro_conversations and authority account_pair_id to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to dating.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: dating_profiles, age_eligibility, interests, intro_conversations. Ownership key: account_pair_id.
- **Race to handle:** A user manipulates query filters repeatedly to infer a withdrawn profile.
- **Done when (real path):** No output fields disclose inactive membership and sensitive query logging remains minimized.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure narrow query window and entirely separate sensitive data with the applicable limit: p95 500 ms authorized list. New sends strongly checked. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 500 ms authorized list. New sends strongly checked. Measure narrow query window and entirely separate sensitive data. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for opt-in adult dating. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned dating.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-105 · Express interest without sending text

`Phase O · Opt-in adult dating · Authoritative write · PB p.241–242 · AR p.335–336` · Status: **Planned**

- **Outcome:** For the defined male to female flow, create an idempotent interest signal with no disguised text or implicit chat permission.
- **Build scope:** Map dating_profiles, age_eligibility, interests, intro_conversations and authority account_pair_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to dating.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: dating_profiles, age_eligibility, interests, intro_conversations. Ownership key: account_pair_id.
- **Race to handle:** A participant retries interest after they are unblocked or after it expires.
- **Done when (real path):** Only a currently eligible permitted signal exists, with old history and declinations private under policy.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure narrow query window and entirely separate sensitive data with the applicable limit: p95 500 ms authorized list. New sends strongly checked. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 500 ms authorized list. New sends strongly checked. Measure narrow query window and entirely separate sensitive data. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for opt-in adult dating. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned dating.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
