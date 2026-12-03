# Tribe 65 — Campus opportunities

Source phase(s): **B** · Pockets: **6** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-127 · Submit a campus opportunity

`Phase B · Campus marketplace and opportunities · Authoritative write · PB p.286–287 · AR p.380–381` · Status: **Planned**

- **Outcome:** Create a private internship, scholarship or community listing with source, reviewer status and explicit eligibility.
- **Build scope:** Map listings, applications, employer_checks, closure_log and authority college_id plus listing_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to opportunity.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: listings, applications, employer_checks, closure_log. Ownership key: college_id plus listing_id.
- **Race to handle:** A low-trust account links a posted vacancy to a misleading external destination.
- **Done when (real path):** The item remains held, links are rendered only after policy and documentary review.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure bounded contacts and review throughput, optional later wave with the applicable limit: p95 applicable listing 450 ms. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 applicable listing 450 ms. Measure bounded contacts and review throughput, optional later wave. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus marketplace and opportunities. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned opportunity.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-128 · Approve verified listing

`Phase B · Campus marketplace and opportunities · Authoritative write · PB p.288–289 · AR p.382–383` · Status: **Planned**

- **Outcome:** Record one revision decision with reason and a deadline, verify school/employer provenance where claimed.
- **Build scope:** Map listings, applications, employer_checks, closure_log and authority college_id plus listing_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to opportunity.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: listings, applications, employer_checks, closure_log. Ownership key: college_id plus listing_id.
- **Race to handle:** A listing edit changes required payments after approval.
- **Done when (real path):** The new revision needs a new review, and the exact old allowed card follows publication policy.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure bounded contacts and review throughput, optional later wave with the applicable limit: p95 applicable listing 450 ms. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 applicable listing 450 ms. Measure bounded contacts and review throughput, optional later wave. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus marketplace and opportunities. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned opportunity.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-129 · Filter active opportunity listings

`Phase B · Campus marketplace and opportunities · Read and view · PB p.290–291 · AR p.384–385` · Status: **Planned**

- **Outcome:** Apply audience and date filters, distinguish expired listings and retain candidate privacy.
- **Build scope:** Map listings, applications, employer_checks, closure_log and authority college_id plus listing_id to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to opportunity.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: listings, applications, employer_checks, closure_log. Ownership key: college_id plus listing_id.
- **Race to handle:** A campus-only job appears in a shared index while searchable from another school.
- **Done when (real path):** Index results cannot reveal an existence signal beyond approved public fields.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure bounded contacts and review throughput, optional later wave with the applicable limit: p95 applicable listing 450 ms. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 applicable listing 450 ms. Measure bounded contacts and review throughput, optional later wave. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus marketplace and opportunities. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned opportunity.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-130 · Express private interest in an opportunity

`Phase B · Campus marketplace and opportunities · Authoritative write · PB p.292–293 · AR p.386–387` · Status: **Planned**

- **Outcome:** Store minimum mandated fields under a visible data destination and use secure consent for transfer if ever required.
- **Build scope:** Map listings, applications, employer_checks, closure_log and authority college_id plus listing_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to opportunity.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: listings, applications, employer_checks, closure_log. Ownership key: college_id plus listing_id.
- **Race to handle:** A club admin attempts to access applicants outside their assigned event.
- **Done when (real path):** Role and purpose deny data access despite knowing the listing ID.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure bounded contacts and review throughput, optional later wave with the applicable limit: p95 applicable listing 450 ms. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 applicable listing 450 ms. Measure bounded contacts and review throughput, optional later wave. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus marketplace and opportunities. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned opportunity.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-131 · Close expired or misleading listings

`Phase B · Campus marketplace and opportunities · Restriction and lifecycle · PB p.294–295 · AR p.388–389` · Status: **Planned**

- **Outcome:** Suppress advertisement and new contact actions. Preserve legitimate evidence and status for affected applicants.
- **Build scope:** Map listings, applications, employer_checks, closure_log and authority college_id plus listing_id to the actual codebase. Persist the governing state or deletion watermark first. Revoke fresh access at the service boundary and queue authorized invalidation and reconstruction. Audit exceptional decisions and restrict case evidence. Add to opportunity.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: listings, applications, employer_checks, closure_log. Ownership key: college_id plus listing_id.
- **Race to handle:** A scheduler arrives after moderation reopens a corrected version.
- **Done when (real path):** Old expiry cannot close or publish the wrong revision, and records show why.
- **Proof under load:** Run delayed event, stale token, CDN or projection access, and recovery after restriction. Separate fresh denial from completion of downstream removal. Measure bounded contacts and review throughput, optional later wave with the applicable limit: p95 applicable listing 450 ms. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 applicable listing 450 ms. Measure bounded contacts and review throughput, optional later wave. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus marketplace and opportunities. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned opportunity.* event family when applicable. Preserve neighboring feed, data and auth callers. Prove restoration or undo only where policy and retention authorize it. A release rollback cannot automatically reopen a restricted item. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-132 · Export aggregate opportunity outcomes

`Phase B · Campus marketplace and opportunities · Read and view · PB p.296–297 · AR p.390–391` · Status: **Planned**

- **Outcome:** Expose totals at appropriate granularity while protecting individual fields and retention boundaries.
- **Build scope:** Map listings, applications, employer_checks, closure_log and authority college_id plus listing_id to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to opportunity.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: listings, applications, employer_checks, closure_log. Ownership key: college_id plus listing_id.
- **Race to handle:** A narrowly filtered report contains one successful applicant.
- **Done when (real path):** Cohort suppression applies to output, log details and derived charts.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure bounded contacts and review throughput, optional later wave with the applicable limit: p95 applicable listing 450 ms. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 applicable listing 450 ms. Measure bounded contacts and review throughput, optional later wave. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus marketplace and opportunities. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned opportunity.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
