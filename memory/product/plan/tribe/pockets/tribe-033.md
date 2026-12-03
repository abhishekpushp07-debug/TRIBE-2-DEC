# Tribe 33 — Comments and voting I

Source phase(s): **K** · Pockets: **3** · Supplemental prompts: EP-13

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-043 · Add top-level comments

`Phase K · Comments and voting · Authoritative write · PB p.115–116 · AR p.209–210` · Status: **Planned**

- **Outcome:** Write one bounded comment against a visible post with actor eligibility and stable route status.
- **Build scope:** Map comments, comment_revisions, votes, counters and authority post_id plus comment_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to discussion.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: comments, comment_revisions, votes, counters. Ownership key: post_id plus comment_id.
- **Race to handle:** A deleted post and an offline comment replay become concurrent.
- **Done when (real path):** The comment is denied after the delete boundary and no hidden notification stays dispatchable.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure bounded depth, cursor and per-viewer vote batch with the applicable limit: 400 ms first page. Confirmed votes p95 400 ms. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 400 ms first page. Confirmed votes p95 400 ms. Measure bounded depth, cursor and per-viewer vote batch. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for comments and voting. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned discussion.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-044 · Reply to a comment

`Phase K · Comments and voting · Authoritative write · PB p.117–118 · AR p.211–212` · Status: **Planned**

- **Outcome:** Check parent and post audience before committing a bounded reply with a stable path and depth policy.
- **Build scope:** Map comments, comment_revisions, votes, counters and authority post_id plus comment_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to discussion.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: comments, comment_revisions, votes, counters. Ownership key: post_id plus comment_id.
- **Race to handle:** The parent has been removed but a moderator retains a restricted case copy.
- **Done when (real path):** The app follows the public placeholder policy while withholding moderation evidence.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure bounded depth, cursor and per-viewer vote batch with the applicable limit: 400 ms first page. Confirmed votes p95 400 ms. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 400 ms first page. Confirmed votes p95 400 ms. Measure bounded depth, cursor and per-viewer vote batch. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for comments and voting. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned discussion.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-045 · Load a thread by order

`Phase K · Comments and voting · Read and view · PB p.119–120 · AR p.213–214` · Status: **Planned**

- **Outcome:** Page comments by a stable ranking snapshot or explicit chronological policy with cursor limits.
- **Build scope:** Map comments, comment_revisions, votes, counters and authority post_id plus comment_id to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to discussion.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: comments, comment_revisions, votes, counters. Ownership key: post_id plus comment_id.
- **Race to handle:** New votes reorder a thread between page requests on weak mobile data.
- **Done when (real path):** No duplicate IDs appear within the declared session window and the user can request a refreshed order.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure bounded depth, cursor and per-viewer vote batch with the applicable limit: 400 ms first page. Confirmed votes p95 400 ms. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 400 ms first page. Confirmed votes p95 400 ms. Measure bounded depth, cursor and per-viewer vote batch. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for comments and voting. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned discussion.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
