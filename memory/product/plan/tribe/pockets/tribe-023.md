# Tribe 23 — Campus verification I

Source phase(s): **G** · Pockets: **3** · Supplemental prompts: EP-05

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-007 · Find the right campus

`Phase G · Campus verification · Read and view · PB p.42–43 · AR p.136–137` · Status: **Planned**

- **Outcome:** Search a versioned institution directory using localized names and aliases. Distinguish similarly named campuses and physical locations.
- **Build scope:** Map campus_profiles, verification_cases, memberships and authority college_id and account_id to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to verification.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: campus_profiles, verification_cases, memberships. Ownership key: college_id and account_id.
- **Race to handle:** Two branches share an acronym and a college changes its display name.
- **Done when (real path):** Stable campus IDs remain distinct and aliases resolve without transferring current membership.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure review work measured per case and verifier minute with the applicable limit: 350 ms status reads. Evidence asynchronously. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 350 ms status reads. Evidence asynchronously. Measure review work measured per case and verifier minute. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus verification. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned verification.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-008 · Verify college email

`Phase G · Campus verification · Authoritative write · PB p.44–45 · AR p.138–139` · Status: **Planned**

- **Outcome:** Issue a rate-limited one-time challenge for an approved domain and bind it to the requested campus and account.
- **Build scope:** Map campus_profiles, verification_cases, memberships and authority college_id and account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to verification.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: campus_profiles, verification_cases, memberships. Ownership key: college_id and account_id.
- **Race to handle:** The same domain is legitimately used by multiple constituent campuses.
- **Done when (real path):** Domain proof remains insufficient for ambiguous campus assignment until a scoped campus proof completes.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure review work measured per case and verifier minute with the applicable limit: 350 ms status reads. Evidence asynchronously. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 350 ms status reads. Evidence asynchronously. Measure review work measured per case and verifier minute. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus verification. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned verification.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-009 · Review alternate campus proof

`Phase G · Campus verification · Authoritative write · PB p.46–47 · AR p.140–141` · Status: **Planned**

- **Outcome:** Accept approved alternative proof under a short lifetime and separate verifier access. Record a minimal decision.
- **Build scope:** Map campus_profiles, verification_cases, memberships and authority college_id and account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to verification.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: campus_profiles, verification_cases, memberships. Ownership key: college_id and account_id.
- **Race to handle:** A reviewer tries to open unassigned evidence after the claimant cancels.
- **Done when (real path):** Evidence access is denied, decision data remains minimal, and retention tasks reconcile temporary objects.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure review work measured per case and verifier minute with the applicable limit: 350 ms status reads. Evidence asynchronously. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 350 ms status reads. Evidence asynchronously. Measure review work measured per case and verifier minute. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus verification. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned verification.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
