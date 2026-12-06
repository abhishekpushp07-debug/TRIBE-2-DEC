# Tribe 29 — Posts II: permalink, archive, delete

Source phase(s): **I** · Pockets: **2** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-040 · Load a post permalink

`Phase I · Post composition and visibility · Read and view · PB p.109–110 · AR p.203–204` · Status: **Planned**

- **Outcome:** Resolve a permalink with audience-aware authorization on every new metadata or asset grant request.
- **Build scope:** Map posts, post_revisions, audience_refs, attachment_refs and authority post_id in author home cell to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to post.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: posts, post_revisions, audience_refs, attachment_refs. Ownership key: post_id in author home cell.
- **Race to handle:** A link to a campus-only post is forwarded to an unaffiliated account.
- **Done when (real path):** The unaffiliated visitor never receives details, preview images or evidence of protected membership.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure bounded text and attachment fanout per post with the applicable limit: 500 ms metadata accept. Processing separate. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 500 ms metadata accept. Processing separate. Measure bounded text and attachment fanout per post. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for post composition and visibility. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned post.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-041 · Archive or delete a post

`Phase I · Post composition and visibility · Authoritative write · PB p.111–112 · AR p.205–206` · Status: **Planned**

- **Outcome:** Set an explicit tombstone or archive state and issue scoped cleanup for prior derivatives and indexes.
- **Build scope:** Map posts, post_revisions, audience_refs, attachment_refs and authority post_id in author home cell to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to post.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: posts, post_revisions, audience_refs, attachment_refs. Ownership key: post_id in author home cell.
- **Race to handle:** A late ranking candidate resurrects the post immediately after deletion.
- **Done when (real path):** Canonical state denies hydration and an older index delivery cannot overwrite deletion.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure bounded text and attachment fanout per post with the applicable limit: 500 ms metadata accept. Processing separate. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 500 ms metadata accept. Processing separate. Measure bounded text and attachment fanout per post. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for post composition and visibility. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned post.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
