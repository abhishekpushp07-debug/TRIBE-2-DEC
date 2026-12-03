# Tribe 24 — Campus verification II

Source phase(s): **G** · Pockets: **3** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-010 · Approve campus membership

`Phase G · Campus verification · Authoritative write · PB p.48–49 · AR p.142–143` · Status: **Planned**

- **Outcome:** Create one verified active membership with provenance and a term-aware expires_at. Allow only the designated scope to approve.
- **Build scope:** Map campus_profiles, verification_cases, memberships and authority college_id and account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to verification.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: campus_profiles, verification_cases, memberships. Ownership key: college_id and account_id.
- **Race to handle:** Concurrent admissions for a claimed home campus run alongside an expired previous membership.
- **Done when (real path):** Exactly the intended home membership is active. Expiry and provenance remain queryable.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure review work measured per case and verifier minute with the applicable limit: 350 ms status reads. Evidence asynchronously. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 350 ms status reads. Evidence asynchronously. Measure review work measured per case and verifier minute. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus verification. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned verification.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-011 · Renew graduating or returning membership

`Phase G · Campus verification · Authoritative write · PB p.50–51 · AR p.144–145` · Status: **Planned**

- **Outcome:** Refresh or transition student, alumni and faculty status using a reviewed effective date and entitlement rules.
- **Build scope:** Map campus_profiles, verification_cases, memberships and authority college_id and account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to verification.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: campus_profiles, verification_cases, memberships. Ownership key: college_id and account_id.
- **Race to handle:** A student renews while the old term expiry job is running.
- **Done when (real path):** The newer verified term prevails and restrictive surfaces reflect the actual current eligibility.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure review work measured per case and verifier minute with the applicable limit: 350 ms status reads. Evidence asynchronously. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 350 ms status reads. Evidence asynchronously. Measure review work measured per case and verifier minute. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus verification. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned verification.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-012 · Correct a wrong college assignment

`Phase G · Campus verification · Restriction and lifecycle · PB p.52–53 · AR p.146–147` · Status: **Planned**

- **Outcome:** Move an account's verified home membership through an auditable, reversible workflow with explicit privacy effects.
- **Build scope:** Map campus_profiles, verification_cases, memberships and authority college_id and account_id to the actual codebase. Persist the governing state or deletion watermark first. Revoke fresh access at the service boundary and queue authorized invalidation and reconstruction. Audit exceptional decisions and restrict case evidence. Add to verification.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: campus_profiles, verification_cases, memberships. Ownership key: college_id and account_id.
- **Race to handle:** A correction crosses a confession draft, resource-review assignment and pending game invite.
- **Done when (real path):** Old audience access stops, new membership starts once valid, and drafts never silently gain wider visibility.
- **Proof under load:** Run delayed event, stale token, CDN or projection access, and recovery after restriction. Separate fresh denial from completion of downstream removal. Measure review work measured per case and verifier minute with the applicable limit: 350 ms status reads. Evidence asynchronously. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 350 ms status reads. Evidence asynchronously. Measure review work measured per case and verifier minute. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus verification. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned verification.* event family when applicable. Preserve neighboring feed, data and auth callers. Prove restoration or undo only where policy and retention authorize it. A release rollback cannot automatically reopen a restricted item. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
