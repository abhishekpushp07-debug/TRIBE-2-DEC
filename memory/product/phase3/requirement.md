# Tribe 3 — Runtime and provider capability proof

- **Phase version:** phase-3
- **Overall goal:** Find out with harmless probes what the Emergent runtime really supports, and prove the D-01 design (MongoDB with single-document atomic writes plus an embedded outbox). Everything later is designed on facts, not assumptions.
- **References:**
  - Details: `plan/tribe/10-roadmap-build-001-070.md#tribe-3`
  - Mapping: `plan/03-emergent-fit.md` §2–3
  - Decisions: `plan/02-decision-register.md` (D-01, D-15, D-17, D-22)
  - Unknowns U-01–U-21: `docs/evidence/tribe/phase-001/unknowns.md`
- **Source:** PB p.9, EP-PROMPTS-03.

**Pockets, in order, one commit each.** All code lives in `backend/modules/platform_probe/` and can be removed without side effects.
- **P0 · Probe framework:** probes registered as harness checks.
- **P1 · Database probes**
- **P2 · D-01 design proof:** embedded outbox + relay.
- **P3 · Process and network probes:** worker, scheduler, WebSocket.
- **P4 · Storage probes**
- **P5 · Provider and platform facts**
- **P6 · Capability matrix + decision records**

## Functional requirements
- REQ-1 [always] The system shall keep every baseline route, every Tribe 2 harness check and every application file outside `backend/modules/platform_probe/`, `backend/tests/harness/` (probe registration only), `docs/evidence/` and `docs/decisions/` unchanged.
- REQ-2 [always] The system shall run every database probe only against a throwaway database named `tribe_probe_*` and delete it afterwards.
- REQ-3 [always] The system shall run every storage probe only under a throwaway key prefix `tribe-probe/<run-id>/` and delete every object it created.
- REQ-4 [event] When the database probes run, the system shall record the server version, topology (standalone or replica set) and whether a multi-document transaction commits and rolls back. Each is labelled Observed, Blocked or Unknown.
- REQ-5 [event] When the database probes run, the system shall prove with 50 concurrent inserts that a unique compound index admits exactly 1 duplicate key, and that a partial unique index admits exactly 1 "current" document per owner.
- REQ-6 [event] When the database probes run, the system shall prove that 50 concurrent conditional `$inc` updates against a capacity of 10 succeed exactly 10 times.
- REQ-7 [event] When the D-01 design proof runs, the system shall write a state change and its embedded `pending_events` entry in one single-document update. A relay then moves the event to an outbox collection.
- REQ-8 [unwanted] If the relay is killed between copying an event and clearing it, then the system shall, after restart, deliver that event to the outbox exactly once, deduplicated by a unique event ID.
- REQ-9 [unwanted] If two relays run at the same time, then the system shall let only the holder of the current lease fence token move events. A stale relay's write is rejected.
- REQ-10 [event] When the process probes run, the system shall record whether a separate long-running worker process can run alongside the API in the preview pod and survive an API restart.
- REQ-11 [event] When the process probes run, the system shall record whether a scheduled job fires on time within a 5-second tolerance over 3 intervals.
- REQ-12 [event] When the network probe runs, the system shall record whether a WebSocket at `/api/v1/probe/ws` connects through the public preview URL. It also records whether a message makes a round trip and whether the server notices a client disconnect.
- REQ-13 [unwanted] If a WebSocket cannot connect through the public URL, then the system shall record "Blocked" and name the fallback "foreground polling with `after_seq` cursor".
- REQ-14 [event] When the storage probes run, the system shall check that an object can be written privately, that an unauthenticated read is denied, and that a time-limited read grant works before expiry and is denied after it.
- REQ-15 [event] When the storage probes run, the system shall check that a deleted object can no longer be read through a grant issued before the deletion, and record how long denial takes.
- REQ-16 [event] When the provider probe runs, the system shall record which managed integrations exist by *name only* (email, push, object storage, Google sign-in), using the platform's secret names list and never values.
- REQ-17 [event] When the provider probe runs, the system shall record the OAuth callback URL shape for the preview domain, and the storage and database region where the platform exposes it.
- REQ-18 [unwanted] If a fact can only be proved in the deployed environment or by a human (deployed database topology, GitHub export, real-device push), then the system shall record it as "Unknown: needs deploy or human check" with the exact check to run. It is never recorded as Observed.
- REQ-19 [event] When the phase completes, the system shall write `docs/evidence/tribe/phase-003/capability-matrix.md` with one row per unknown U-01 to U-21. Each row holds the status, the evidence link and the chosen fallback for anything Blocked.
- REQ-20 [event] When the phase completes, the system shall add one decision record per Blocked capability's fallback in `docs/decisions/`, plus a record confirming or re-opening D-01 with the probe evidence.
- REQ-21 [event] When the probes are registered, the system shall run them as harness checks with profile `synthetic-write`. Profile `read-only` still passes with zero database writes.

### Production safety (added after the owner deployed to production on 2026-12-03)
- REQ-22 [always] The system shall make every probe HTTP route, **except `GET /api/v1/probe/facts` (REQ-23)**, return 404 unless the request carries a single-use probe token. The harness run mints the token in its throwaway database, valid for at most 5 minutes. Deployed copies of the probe code are therefore inert.
- REQ-23 [event] When a client requests `GET /api/v1/probe/facts`, the system shall return, without a token, only `{"db_topology": "standalone" | "replica_set" | "sharded", "transactions": true | false}`. The response is sent with `Cache-Control: no-store` and is limited to 10 requests per minute per client. It carries no version numbers, host names, database names or other fields, so the deployed answer for D-01 can be read after the next deploy. Other methods get 404.
- REQ-24 [always] The system shall mount every probe route with `include_in_schema=False`. Each one is declared in the harness `ADDED_PATHS` list with a comment citing its decision record, so the Tribe 2 baseline checks keep passing.
- REQ-25 [event] When the provider probe runs, the system shall record production facts that are observable through public URLs only, without credentials, in `capability-matrix.md` as new unknown U-22. The production hosts are `tribe-campus.emergent.host` and `billpe.ai`. Facts to record: production `/api/openapi.json` returned 404 on 2026-12-03 while `/api/v1/export/` returned 200, and whether `/api/v1/probe/facts` responds there after the next deploy. (interpreted)

## Quality requirements
```
Q-1  Tag: Safety.Isolation
     Scale: count of changed files outside the REQ-1 boundary
     Meter: git diff --name-only against 3a5f23f
     Must: 0
     Plan: 0
Q-2  Tag: Safety.Cleanup
     Scale: count of probe databases or storage objects left after a run
     Meter: list databases and the probe prefix after 3 runs
     Must: 0
     Plan: 0
Q-3  Tag: Correctness.Invariants
     Scale: count of invariant violations in REQ-5, 6, 8, 9 over 20 repetitions each
     Meter: probe output
     Must: 0
     Plan: 0
Q-4  Tag: Honesty.Labels
     Scale: % of capability rows labelled Observed, Blocked or Unknown with an evidence link
     Meter: review of capability-matrix.md
     Must: 100%
     Plan: 100%
Q-5  Tag: Performance.OutboxRelay
     Scale: p95 milliseconds from state write to event visible in the outbox
     Meter: 200 synthetic writes in preview
     Must: 2000 ms (estimate)
     Plan: 250 ms (estimate)
```
