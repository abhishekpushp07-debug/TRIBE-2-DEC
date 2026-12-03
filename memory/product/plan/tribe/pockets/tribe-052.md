# Tribe 52 — Campus confessions II

Source phase(s): **M** · Pockets: **3** · Supplemental prompts: EP-20

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-100 · Reply without unmasking identities

`Phase M · Segmented confessions · Authoritative write · PB p.231–232 · AR p.325–326` · Status: **Planned**

- **Outcome:** Apply same-zone privacy, block, moderation and per-thread identity display rules for text replies.
- **Build scope:** Map confession_topics, posts, identity_seals, review_cases and authority confession_id plus campus scope to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to confession.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: confession_topics, posts, identity_seals, review_cases. Ownership key: confession_id plus campus scope.
- **Race to handle:** A reply or mention attempts to route notification fields with the hidden author name.
- **Done when (real path):** No alias to account linkage appears in public UI, link previews or notification payloads.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure metadata-only authorized projections, bounded author access with the applicable limit: p95 feed 400 ms. Review by priority not traffic. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 feed 400 ms. Review by priority not traffic. Measure metadata-only authorized projections, bounded author access. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for segmented confessions. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned confession.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-101 · Handle an urgent confession report

`Phase M · Segmented confessions · Authoritative write · PB p.233–234 · AR p.327–328` · Status: **Planned**

- **Outcome:** Route high-priority threats through authorized human safety workflow with scoped evidence and escalation timestamps.
- **Build scope:** Map confession_topics, posts, identity_seals, review_cases and authority confession_id plus campus scope to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to confession.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: confession_topics, posts, identity_seals, review_cases. Ownership key: confession_id plus campus scope.
- **Race to handle:** A victim is blocked from seeing the content but submits a direct permalink report.
- **Done when (real path):** They can report safely without gaining content access. Designated reviewers obtain only required evidence.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure metadata-only authorized projections, bounded author access with the applicable limit: p95 feed 400 ms. Review by priority not traffic. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 feed 400 ms. Review by priority not traffic. Measure metadata-only authorized projections, bounded author access. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for segmented confessions. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned confession.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-102 · Seal or release exceptional author evidence

`Phase M · Segmented confessions · Restriction and lifecycle · PB p.235–236 · AR p.329–330` · Status: **Planned**

- **Outcome:** Restrict identity linkage to narrowly approved audit and support reasons with dual control where required.
- **Build scope:** Map confession_topics, posts, identity_seals, review_cases and authority confession_id plus campus scope to the actual codebase. Persist the governing state or deletion watermark first. Revoke fresh access at the service boundary and queue authorized invalidation and reconstruction. Audit exceptional decisions and restrict case evidence. Add to confession.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: confession_topics, posts, identity_seals, review_cases. Ownership key: confession_id plus campus scope.
- **Race to handle:** A campus operator seeks a hidden author for a routine interpersonal dispute.
- **Done when (real path):** Institution or tribe privileges yield no author identity, and exceptional legal/safety access is separately governed and logged.
- **Proof under load:** Run delayed event, stale token, CDN or projection access, and recovery after restriction. Separate fresh denial from completion of downstream removal. Measure metadata-only authorized projections, bounded author access with the applicable limit: p95 feed 400 ms. Review by priority not traffic. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 feed 400 ms. Review by priority not traffic. Measure metadata-only authorized projections, bounded author access. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for segmented confessions. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned confession.* event family when applicable. Preserve neighboring feed, data and auth callers. Prove restoration or undo only where policy and retention authorize it. A release rollback cannot automatically reopen a restricted item. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
