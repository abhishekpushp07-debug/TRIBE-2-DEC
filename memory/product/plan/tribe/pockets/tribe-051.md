# Tribe 51 — Campus confessions I

Source phase(s): **M** · Pockets: **3** · Supplemental prompts: EP-19

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-097 · Save a private confession draft

`Phase M · Segmented confessions · Authoritative write · PB p.225–226 · AR p.319–320` · Status: **Planned**

- **Outcome:** Keep draft audience and public alias mode separate from the internal accountable author and never preview across viewers.
- **Build scope:** Map confession_topics, posts, identity_seals, review_cases and authority confession_id plus campus scope to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to confession.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: confession_topics, posts, identity_seals, review_cases. Ownership key: confession_id plus campus scope.
- **Race to handle:** An Android update restores old drafts on a shared device after account change.
- **Done when (real path):** Local isolation preserves ownership and no draft becomes publicly visible or attached to a wrong account.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure metadata-only authorized projections, bounded author access with the applicable limit: p95 feed 400 ms. Review by priority not traffic. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 feed 400 ms. Review by priority not traffic. Measure metadata-only authorized projections, bounded author access. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for segmented confessions. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned confession.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-098 · Submit text for moderated confession

`Phase M · Segmented confessions · Authoritative write · PB p.227–228 · AR p.321–322` · Status: **Planned**

- **Outcome:** Accept bounded text, a topic and an eligible cohort. Screen identifying allegations and risky content using controlled review.
- **Build scope:** Map confession_topics, posts, identity_seals, review_cases and authority confession_id plus campus scope to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to confession.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: confession_topics, posts, identity_seals, review_cases. Ownership key: confession_id plus campus scope.
- **Race to handle:** A post references a private individual through an obvious local identifier.
- **Done when (real path):** The reviewer can restrict the post without exposing author identity or searchable unapproved text.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure metadata-only authorized projections, bounded author access with the applicable limit: p95 feed 400 ms. Review by priority not traffic. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 feed 400 ms. Review by priority not traffic. Measure metadata-only authorized projections, bounded author access. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for segmented confessions. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned confession.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-099 · Read a segmented confession zone

`Phase M · Segmented confessions · Read and view · PB p.229–230 · AR p.323–324` · Status: **Planned**

- **Outcome:** Serve authorized campus or tribe topics with safe alias fields and no hidden author hints across search, notifications or deep links.
- **Build scope:** Map confession_topics, posts, identity_seals, review_cases and authority confession_id plus campus scope to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to confession.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: confession_topics, posts, identity_seals, review_cases. Ownership key: confession_id plus campus scope.
- **Race to handle:** A rare topic in a small campus could infer a person via timestamps and exact counts.
- **Done when (real path):** Visibility and aggregation rules limit identifying features before output, and cross-scope reads are denied.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure metadata-only authorized projections, bounded author access with the applicable limit: p95 feed 400 ms. Review by priority not traffic. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 feed 400 ms. Review by priority not traffic. Measure metadata-only authorized projections, bounded author access. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for segmented confessions. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned confession.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
