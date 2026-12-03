# Tribe 6 — Release engineering pipeline

- **Phase version:** phase-6
- **Overall goal:** One repeatable, evidence-backed way to freeze, package, check, canary, roll back and close **every** later pocket. Also, anyone can see exactly which version is serving.
- **Pocket cards:** `plan/tribe/pockets/tribe-006.md` (CS-199–204).
- **Decisions:** `plan/02-decision-register.md` (D-17, D-26, D-29).
- **Context:** deploys are triggered by the owner on Emergent. Infrastructure canaries do not exist there, so canaries are **flag cohorts** (Tribe 5).

**Pockets, in order, one commit each:**
- **P0 · Carry-over fixes from Tribe 5**
- **P1 · Pocket freeze (CS-199)**
- **P2 · Candidate manifest + serving revision (CS-200, CS-204)**
- **P3 · Old-new compatibility check (CS-201)**
- **P4 · Flag-cohort canary with halt rules (CS-202)**
- **P5 · Disable-and-roll-back rehearsal (CS-203)**
- **P6 · Close-out command and evidence (CS-204)**

## Functional requirements

### P0 · Carry-over
- REQ-1 [always] The system shall treat safety and reporting routes as never flag-guarded, so they stay available during flag-store outages and emergencies (AR DR SF40). Attaching `require_flag` to a key of risk class "safety" fails a unit test.
- REQ-2 [always] The system shall run the probe token test (`modules/platform_probe/tests/test_p0_tokens.py`) under the same harness database lock as the other tests. Ten parallel full-suite runs show zero random read-only failures.
- REQ-3 [event] When the Tribe 5 tester files are reviewed, the system shall either fold them into the committed test suite, updated to REQ-1 (reporting stays on), or delete them. No stray untracked test files remain.

### P1 · Freeze
- REQ-4 [event] When a pocket starts, the freeze command shall write `docs/evidence/tribe/pockets/<ID>/freeze.md`. The file lists owned files, dependencies, shared contracts touched, acceptance checks and the baseline commit.
- REQ-5 [unwanted] If a pocket's commit changes a file not listed in its freeze file, then the release check shall fail and name the file. The only way past it is a recorded ruling.

### P2 · Candidate and serving revision
- REQ-6 [event] When the candidate command runs, the system shall write one canonical manifest `docs/evidence/release/<candidate-id>/manifest.json`. It contains:
  - the source commit
  - SHA-256 of every lockfile (`requirements.txt`, `mobile/yarn.lock`, `frontend/yarn.lock`)
  - the flag registry version and hash
  - the declared-routes hash
  - the schema revision marker
  - the evidence links
  - UTC creation time
- REQ-7 [event] When a client requests `GET /api/v1/release`, the system shall return the serving commit (short), the manifest ID if one is set, and the build time. Nothing else is returned: no paths, hosts or environment values.
- REQ-8 [unwanted] If the serving commit differs from the manifest commit, then the close-out check shall report "drift" and the release stays pending.

### P3 · Old-new compatibility
- REQ-9 [event] When the compatibility check runs, the system shall replay the previous candidate's recorded API contract tests (requests and expected response shapes) against the current backend. Removed fields, changed types, or newly required inputs fail the check.
- REQ-10 [always] The system shall treat unknown enum values and unknown fields as safe in the mobile client. A test feeds the client a response with an extra field and an unknown enum and gets no crash and no wider visibility.

### P4 · Canary
- REQ-11 [event] When an operator opens a canary for a feature, the system shall enable it only for a named cohort through the Tribe 5 flag tool. The cohort is campus, account list or app version. The command records the start time, the cohort and the halt rules.
- REQ-12 [event] When a canary is open, the system shall check the halt rules every minute: 5xx rate, p95 latency and denial-rule violations for the canary cohort against the rest. Hitting any threshold triggers flag-off for the cohort automatically and writes an audit entry.
- REQ-13 [event] When a synthetic fault is injected into a canary test feature, the system shall halt it automatically within 2 minutes.

### P5 · Roll back
- REQ-14 [event] When the rollback rehearsal runs on a dummy pocket, the system shall:
  1. Turn its flag off.
  2. Show guarded routes returning 404 with zero writes.
  3. Revert the dummy pocket's commit with a forward revert commit, never history rewriting.
  4. Show every earlier saved check still passes.
- REQ-15 [always] The system shall never delete a migration or rewrite git history as a rollback step.

### P6 · Close-out
- REQ-16 [event] When the close-out command runs against a target URL, the system shall compare the target with the manifest: `GET /api/v1/release` commit, flags registry version, declared routes, and a negative check (a guarded off feature returns 404). It then records "Released" or "Pending: <reason>".
- REQ-17 [event] When the phase completes, the system shall have run close-out against the preview URL ("Released" for preview), and have prepared, but not run, the production close-out. The production run happens after the owner's next deploy.
- REQ-18 [always] The system shall change only:
  - `backend/modules/platform_release/`
  - `backend/modules/platform_flags/` (P0 safety class only)
  - `backend/modules/platform_probe/tests/` (P0 lock only)
  - `backend/tests/`
  - one `include_router` line in `server.py`
  - `mobile/src/flags/` (P3 unknown-field tests only)
  - `docs/evidence/release/`, `docs/evidence/tribe/phase-006/` and `docs/decisions/`

## Quality requirements
```
Q-1  Tag: Safety.Isolation
     Scale: count of changed files outside REQ-18
     Meter: git diff --name-only against the Tribe 5 final commit
     Must: 0
     Plan: 0
Q-2  Tag: Safety.CanaryHalt
     Scale: seconds from injected fault to automatic cohort flag-off
     Meter: 3 timed rehearsals on preview
     Must: 120 s
     Plan: 60 s
Q-3  Tag: Honesty.Drift
     Scale: % of planted drift cases (wrong commit, changed lockfile, undeclared route) detected by close-out
     Meter: 3 planted cases
     Must: 100%
     Plan: 100%
Q-4  Tag: Reliability.HarnessFlake
     Scale: random read-only failures over 10 parallel full-suite runs
     Meter: test runs
     Must: 0
     Plan: 0
```
