# Tribe 69 — Adult dating lane II (closed flag)

Source phase(s): **O** · Pockets: **3** · Supplemental prompts: EP-25

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-106 · Allow the woman to send the first message

`Phase O · Opt-in adult dating · Authoritative write · PB p.243–244 · AR p.337–338` · Status: **Planned**

- **Outcome:** Atomically validate eligible current pair, recipient protocol and initiating actor before creating the first text and conversation state.
- **Build scope:** Map dating_profiles, age_eligibility, interests, intro_conversations and authority account_pair_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to dating.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: dating_profiles, age_eligibility, interests, intro_conversations. Ownership key: account_pair_id.
- **Race to handle:** A man uses the general messages route or an old client to try sending before the permitted first message.
- **Done when (real path):** Both paths deny unauthorized initiation, and no alternate attachment or notification creates a hidden bypass.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure narrow query window and entirely separate sensitive data with the applicable limit: p95 500 ms authorized list. New sends strongly checked. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 500 ms authorized list. New sends strongly checked. Measure narrow query window and entirely separate sensitive data. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for opt-in adult dating. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned dating.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-107 · Decline, expire or unmatch

`Phase O · Opt-in adult dating · Authoritative write · PB p.245–246 · AR p.339–340` · Status: **Planned**

- **Outcome:** End an intro conservatively, revoke new messages and decide retention and report eligibility independent of discoverability.
- **Build scope:** Map dating_profiles, age_eligibility, interests, intro_conversations and authority account_pair_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to dating.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: dating_profiles, age_eligibility, interests, intro_conversations. Ownership key: account_pair_id.
- **Race to handle:** A first message and decline occur at the same instant across two APIs.
- **Done when (real path):** The authoritative transition yields one coherent state, no unauthorized reveal, and user-visible outcomes follow consent.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure narrow query window and entirely separate sensitive data with the applicable limit: p95 500 ms authorized list. New sends strongly checked. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 500 ms authorized list. New sends strongly checked. Measure narrow query window and entirely separate sensitive data. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for opt-in adult dating. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned dating.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-108 · Remove dating data and escalate abuse

`Phase O · Opt-in adult dating · Restriction and lifecycle · PB p.247–248 · AR p.341–342` · Status: **Planned**

- **Outcome:** Use a separate account-controlled exit, freeze legally authorized evidence and prevent future recommendation of the profile.
- **Build scope:** Map dating_profiles, age_eligibility, interests, intro_conversations and authority account_pair_id to the actual codebase. Persist the governing state or deletion watermark first. Revoke fresh access at the service boundary and queue authorized invalidation and reconstruction. Audit exceptional decisions and restrict case evidence. Add to dating.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: dating_profiles, age_eligibility, interests, intro_conversations. Ownership key: account_pair_id.
- **Race to handle:** An old recommendation feed snapshot and outbox callback arrive after opt-out.
- **Done when (real path):** The profile is absent from new requests, user can still report through permitted workflow, and evidence isolation persists.
- **Proof under load:** Run delayed event, stale token, CDN or projection access, and recovery after restriction. Separate fresh denial from completion of downstream removal. Measure narrow query window and entirely separate sensitive data with the applicable limit: p95 500 ms authorized list. New sends strongly checked. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 500 ms authorized list. New sends strongly checked. Measure narrow query window and entirely separate sensitive data. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for opt-in adult dating. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned dating.* event family when applicable. Preserve neighboring feed, data and auth callers. Prove restoration or undo only where policy and retention authorize it. A release rollback cannot automatically reopen a restricted item. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
