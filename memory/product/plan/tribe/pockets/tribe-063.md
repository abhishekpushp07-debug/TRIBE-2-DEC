# Tribe 63 — Google Drive I: connect, pick, import

Source phase(s): **T** · Pockets: **3** · Supplemental prompts: EP-33

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-085 · Connect personal Google Drive

`Phase T · Resource drive and file import · Authoritative write · PB p.200–201 · AR p.294–295` · Status: **Planned**

- **Outcome:** Prove state/PKCE or selected approved OAuth flow, ask narrow per-file scope and store consent separately from product login.
- **Build scope:** Map drive_connections, source_refs, import_intents, asset_snapshots and authority account_id plus selected object to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to drive.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: drive_connections, source_refs, import_intents, asset_snapshots. Ownership key: account_id plus selected object.
- **Race to handle:** The user signs into the social platform and Picker as distinct Google accounts.
- **Done when (real path):** The UI distinguishes identities, no cross-account grant is assumed and basic login keeps functioning if linking fails.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure file import bytes, source rate limit and revoke backlog with the applicable limit: metadata p95 400 ms outside provider wait. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: metadata p95 400 ms outside provider wait. Measure file import bytes, source rate limit and revoke backlog. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for resource drive and file import. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned drive.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-086 · Pick a specific Drive file

`Phase T · Resource drive and file import · Read and view · PB p.202–203 · AR p.296–297` · Status: **Planned**

- **Outcome:** Display selected permitted file metadata and disclose whether use is a link or an authorized imported snapshot.
- **Build scope:** Map drive_connections, source_refs, import_intents, asset_snapshots and authority account_id plus selected object to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to drive.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: drive_connections, source_refs, import_intents, asset_snapshots. Ownership key: account_id plus selected object.
- **Race to handle:** The user selects a Google native document with different export capabilities.
- **Done when (real path):** The connection does not reveal siblings or silently infer export rights. Choose a supported explicit representation or decline.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure file import bytes, source rate limit and revoke backlog with the applicable limit: metadata p95 400 ms outside provider wait. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: metadata p95 400 ms outside provider wait. Measure file import bytes, source rate limit and revoke backlog. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for resource drive and file import. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned drive.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-087 · Import a selected file privately

`Phase T · Resource drive and file import · Authoritative write · PB p.204–205 · AR p.298–299` · Status: **Planned**

- **Outcome:** Fetch within bounded size and revision checks using a background provider adapter, quarantine bytes and create private provenance.
- **Build scope:** Map drive_connections, source_refs, import_intents, asset_snapshots and authority account_id plus selected object to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to drive.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: drive_connections, source_refs, import_intents, asset_snapshots. Ownership key: account_id plus selected object.
- **Race to handle:** The provider returns a retryable quota error while the user disconnects.
- **Done when (real path):** The pending attempt stops under connection revision, retains no reusable token and clears partial bytes.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure file import bytes, source rate limit and revoke backlog with the applicable limit: metadata p95 400 ms outside provider wait. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: metadata p95 400 ms outside provider wait. Measure file import bytes, source rate limit and revoke backlog. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for resource drive and file import. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned drive.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
