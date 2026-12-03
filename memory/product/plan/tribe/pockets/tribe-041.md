# Tribe 41 — Search and directories I

Source phase(s): **U** · Pockets: **3** · Supplemental prompts: EP-35

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-055 · Query a college or tribe

`Phase U · Search and directories · Read and view · PB p.139–140 · AR p.233–234` · Status: **Planned**

- **Outcome:** Normalize explicitly supported local scripts, search versioned aliases, and handle exact campus identity separately.
- **Build scope:** Map search_aliases, index_outbox, index_checkpoints and authority document_id plus scope to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to search.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: search_aliases, index_outbox, index_checkpoints. Ownership key: document_id plus scope.
- **Race to handle:** An alias matches several colleges and the visitor cannot access one directory entry.
- **Done when (real path):** The response preserves stable allowed distinctions and hides protected metadata.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure bounded query terms, hit count and time per shard with the applicable limit: p95 450 ms searchable lists at announced load. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 450 ms searchable lists at announced load. Measure bounded query terms, hit count and time per shard. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for search and directories. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned search.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-056 · Search posts and pages

`Phase U · Search and directories · Read and view · PB p.141–142 · AR p.235–236` · Status: **Planned**

- **Outcome:** Filter retrieved candidates by current eligibility and visibility before output and snippets.
- **Build scope:** Map search_aliases, index_outbox, index_checkpoints and authority document_id plus scope to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to search.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: search_aliases, index_outbox, index_checkpoints. Ownership key: document_id plus scope.
- **Race to handle:** The external index lags a deletion, block or updated audience.
- **Done when (real path):** Hydration or eligible search filters block the item even when the stale index still contains it.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure bounded query terms, hit count and time per shard with the applicable limit: p95 450 ms searchable lists at announced load. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 450 ms searchable lists at announced load. Measure bounded query terms, hit count and time per shard. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for search and directories. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned search.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-057 · Serve an autocomplete menu

`Phase U · Search and directories · Read and view · PB p.143–144 · AR p.237–238` · Status: **Planned**

- **Outcome:** Search bounded safe labels with prefix and rate limits. Apply policies to suggestion content.
- **Build scope:** Map search_aliases, index_outbox, index_checkpoints and authority document_id plus scope to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to search.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: search_aliases, index_outbox, index_checkpoints. Ownership key: document_id plus scope.
- **Race to handle:** Repeated partial prefixes can infer existence of hidden accounts or confessions.
- **Done when (real path):** Suppressed content does not appear in strings, ordering or counts beyond defined visibility.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure bounded query terms, hit count and time per shard with the applicable limit: p95 450 ms searchable lists at announced load. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 450 ms searchable lists at announced load. Measure bounded query terms, hit count and time per shard. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for search and directories. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned search.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
