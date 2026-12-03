# Tribe 28 — Posts I: drafts, publish, edit

Source phase(s): **I** · Pockets: **3** · Supplemental prompts: EP-09, EP-10

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-037 · Save draft posts

`Phase I · Post composition and visibility · Authoritative write · PB p.103–104 · AR p.197–198` · Status: **Planned**

- **Outcome:** Save a private revision with selected account, media intent and audience preview under explicit offline policy.
- **Build scope:** Map posts, post_revisions, audience_refs, attachment_refs and authority post_id in author home cell to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to post.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: posts, post_revisions, audience_refs, attachment_refs. Ownership key: post_id in author home cell.
- **Race to handle:** Offline edits from two clients arrive out of order after reconnect.
- **Done when (real path):** The revision strategy preserves user text and never publishes a conflicting local draft without consent.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure bounded text and attachment fanout per post with the applicable limit: 500 ms metadata accept. Processing separate. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 500 ms metadata accept. Processing separate. Measure bounded text and attachment fanout per post. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for post composition and visibility. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned post.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-038 · Publish a mixed post

`Phase I · Post composition and visibility · Authoritative write · PB p.105–106 · AR p.199–200` · Status: **Planned**

- **Outcome:** Submit text and confirmed media references. Commit visibility, immutable publication ID and outbox only once.
- **Build scope:** Map posts, post_revisions, audience_refs, attachment_refs and authority post_id in author home cell to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to post.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: posts, post_revisions, audience_refs, attachment_refs. Ownership key: post_id in author home cell.
- **Race to handle:** Metadata succeeds but CDN asset validation is still pending.
- **Done when (real path):** The post remains pending or text-without-media under explicit semantics and no unverified original is delivered.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure bounded text and attachment fanout per post with the applicable limit: 500 ms metadata accept. Processing separate. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 500 ms metadata accept. Processing separate. Measure bounded text and attachment fanout per post. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for post composition and visibility. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned post.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-039 · Edit post caption and audience

`Phase I · Post composition and visibility · Authoritative write · PB p.107–108 · AR p.201–202` · Status: **Planned**

- **Outcome:** Apply optimistic concurrency and define audience narrowing separately from revision rollback.
- **Build scope:** Map posts, post_revisions, audience_refs, attachment_refs and authority post_id in author home cell to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to post.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: posts, post_revisions, audience_refs, attachment_refs. Ownership key: post_id in author home cell.
- **Race to handle:** A stale device tries to restore a broad audience after the owner restricted a post.
- **Done when (real path):** Version validation rejects the stale update and visible publication never widens unexpectedly.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure bounded text and attachment fanout per post with the applicable limit: 500 ms metadata accept. Processing separate. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 500 ms metadata accept. Processing separate. Measure bounded text and attachment fanout per post. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for post composition and visibility. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned post.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
