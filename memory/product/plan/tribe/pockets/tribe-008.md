# Tribe 8 — Accounts and sessions I

Source phase(s): **D** · Pockets: **3** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-001 · Create an account

`Phase D · Accounts and sessions · Authoritative write · PB p.30–31 · AR p.124–125` · Status: **Planned**

- **Outcome:** Bind the provider subject to one account after verification. Return a fresh opaque session only after the account transaction commits.
- **Build scope:** Map accounts, sessions and authority account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to account.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: accounts, sessions. Ownership key: account_id.
- **Race to handle:** Two devices submit the same provider callback after an API timeout.
- **Done when (real path):** Exactly one account and one callback effect exist. Every valid returned session belongs to that account.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure 2 durable rows per rotation before audit with the applicable limit: 300 ms metadata and authorization. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms metadata and authorization. Measure 2 durable rows per rotation before audit. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for accounts and sessions. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned account.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-002 · Rotate a refresh token

`Phase D · Accounts and sessions · Authoritative write · PB p.32–33 · AR p.126–127` · Status: **Planned**

- **Outcome:** Exchange one unexpired refresh token for one replacement in its session family. Store only a token digest in the account domain.
- **Build scope:** Map accounts, sessions and authority account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to account.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: accounts, sessions. Ownership key: account_id.
- **Race to handle:** Two refreshes overlap and the first response is lost.
- **Done when (real path):** A bounded retry policy yields a coherent session family and never refreshes a revoked token.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure 2 durable rows per rotation before audit with the applicable limit: 300 ms metadata and authorization. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms metadata and authorization. Measure 2 durable rows per rotation before audit. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for accounts and sessions. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned account.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-003 · Revoke a device session

`Phase D · Accounts and sessions · Authoritative write · PB p.34–35 · AR p.128–129` · Status: **Planned**

- **Outcome:** End a selected device session and revoke new authenticated requests and subscriptions under the policy epoch.
- **Build scope:** Map accounts, sessions and authority account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to account.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: accounts, sessions. Ownership key: account_id.
- **Race to handle:** A WebSocket reconnect and logout cross while the gateway has an old authorization decision.
- **Done when (real path):** The device receives no protected events after the defined revocation boundary and other devices keep access.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure 2 durable rows per rotation before audit with the applicable limit: 300 ms metadata and authorization. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms metadata and authorization. Measure 2 durable rows per rotation before audit. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for accounts and sessions. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned account.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
