# Tribe 2 — Evidence harness, synthetic fixtures and decision ledger

- **Phase version:** phase-2
- **Overall goal:** Build a test harness that proves things honestly *before* any feature exists, plus reproducible synthetic test data and a written decision log. Also expose the API description at `/api/openapi.json` so independent testers can read the API.
- **Details:** `plan/tribe/10-roadmap-build-001-070.md#tribe-2`. Method: `plan/04-pocket-method.md`. Baseline: `docs/evidence/tribe/phase-001/`.
- **Source:** PB p.21–22 (verification harness A/C/Z), PB p.18 (actor matrix), PB p.23–24 (test kinds, fixture naming).

**Pockets, in order:** one commit each.
- **P0 · OpenAPI path:** a shared-contract pocket in `backend/server.py`, additive only.
- **P1 · Harness runner**
- **P2 · Synthetic fixture generator**
- **P3 · Evidence hygiene scan + ledger row writer**
- **P4 · Decision ledger**

## Functional requirements

### P0 · OpenAPI path
- REQ-1 [event] When a client requests `GET /api/openapi.json`, the system shall return HTTP 200 with the backend's OpenAPI JSON document.
- REQ-2 [always] The system shall keep every existing backend route responding exactly as at baseline `e1070db`, other than the added OpenAPI path.
- REQ-3 [always] The system shall change only the OpenAPI/docs configuration lines in `backend/server.py` in pocket P0.

### P1 · Harness runner
- REQ-4 [event] When the owner runs the single documented harness command with profile `read-only`, the system shall run every registered check without writing to any database.
- REQ-5 [event] When the owner runs the harness with profile `synthetic-write`, the system shall write only to a throwaway database whose name starts with `tribe_harness_`.
- REQ-6 [event] When a `synthetic-write` run finishes, the system shall delete the throwaway database it created.
- REQ-7 [event] When a harness run finishes, the system shall write a machine-readable result file under `docs/evidence/tribe/runs/`. The file holds the run ID, UTC start and end times, the commit hash, the profile, and each check's name, status and duration.
- REQ-8 [always] The system shall report each check with exactly one of these statuses: passed, test failure, expected denial, missing access, unknown behaviour.
- REQ-9 [event] When the harness runs its built-in control check, which contains one deliberately wrong assertion, the system shall report that control check as "test failure" and report the self-test as passed.
- REQ-10 [unwanted] If the control check is ever reported as passed, then the system shall fail the whole run with the message "harness self-test failed: control not detected".
- REQ-11 [unwanted] If a check is skipped or not executed, then the system shall report it as "missing access" or "unknown behaviour", never as passed.
- REQ-12 [event] When the harness run finishes, the system shall exit with code 0 only if no check reports test failure or unknown behaviour, apart from the control check.

### P2 · Synthetic fixture generator
- REQ-13 [event] When the fixture generator runs with a seed, the system shall produce three campuses: `CAMPUS_A`, `CAMPUS_B`, and one similar-name trap campus whose display name differs from `CAMPUS_A`'s by one word.
- REQ-14 [event] When the fixture generator runs, the system shall produce exactly 12 Tribe fixtures with stable IDs `TRIBE_01` to `TRIBE_12`.
- REQ-15 [event] When the fixture generator runs, the system shall produce one synthetic actor for each of the 13 roles in the PB p.18 actor matrix. Each actor is labelled with its role.
- REQ-16 [always] The system shall name every fixture value with content-neutral markers, for example `CAMPUS_B_PRIVATE_001`, and never with real names, emails, phone numbers or ID numbers.
- REQ-17 [event] When the generator runs twice with the same seed, the system shall produce byte-identical output with the same SHA-256 fixture hash.
- REQ-18 [event] When the generator runs with a different seed, the system shall produce a different fixture hash.
- REQ-19 [event] When the generator runs, the system shall record the fixture version and SHA-256 hash in the run's result file.

### P3 · Evidence hygiene and ledger rows
- REQ-20 [event] When a harness run finishes, the system shall scan all new evidence output for secret values, tokens, signed URLs, email addresses and phone numbers.
- REQ-21 [unwanted] If the scan finds any match, then the system shall fail the run with the message "evidence contains a secret or personal data" and name the file and line without printing the value.
- REQ-22 [event] When the hygiene scan's own self-test runs against planted fake values, the system shall detect every planted value.
- REQ-23 [event] When the owner runs the ledger row command with a pocket ID, the system shall create `docs/evidence/tribe/pockets/<ID>/ledger.md` containing every field listed in `plan/04-pocket-method.md` §5, with unknown fields marked "Pending".

### P4 · Decision ledger
- REQ-24 [event] When the phase completes, the system shall contain `docs/decisions/README.md`, describing the decision record format and how a decision is superseded without deleting it.
- REQ-25 [event] When the phase completes, the system shall contain decision records `0001` (evidence harness design) and `0002` (OpenAPI served at `/api/openapi.json`), each with context, decision, consequences, date and status.
- REQ-26 [always] The system shall keep every Tribe 2 file inside `backend/tests/harness/`, `backend/modules/platform_evidence/`, `docs/evidence/`, `docs/decisions/` and the P0 lines of `backend/server.py`.

## Quality requirements
```
Q-1  Tag: Safety.Isolation
     Scale: count of changed files outside the REQ-26 boundary
     Meter: git diff --stat against 79e1e4d, 1 run
     Must: 0
     Plan: 0
Q-2  Tag: Honesty.ControlDetection
     Scale: % of harness runs in which the deliberate control failure is detected
     Meter: 10 consecutive harness runs
     Must: 100%
     Plan: 100%
Q-3  Tag: Reproducibility.Fixtures
     Scale: count of differing fixture hashes across repeated runs with one seed
     Meter: 5 runs with seed 42
     Must: 0
     Plan: 0
Q-4  Tag: Privacy.EvidenceHygiene
     Scale: count of secret or personal-data values in docs/evidence/
     Meter: hygiene scan, every run
     Must: 0
     Plan: 0
Q-5  Tag: Performance.HarnessSpeed
     Scale: seconds for a full read-only harness run on the preview pod
     Meter: wall clock, median of 5 runs
     Must: 60 seconds (estimate)
     Plan: 15 seconds (estimate)
Q-6  Tag: Lightness.Dependencies
     Scale: count of newly added dependencies without a written reason
     Meter: diff of requirements.txt and package.json
     Must: 0
     Plan: 0
```
