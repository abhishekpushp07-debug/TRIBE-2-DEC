# 0001 · Evidence harness design
- Status: Accepted
- Date: 2026-12-03 (UTC)
- Deciders: builder E1; approved by the owner through root (Tribe 2 brief)
- Pocket / phase: Tribe 2 P1–P3

## Context
- At baseline there were no tests. Backend `pytest` exited 5, web `yarn test` exited 1, and `/app/tests` did not exist (observed, `docs/evidence/tribe/phase-001/commands.md`).
- The method requires honest statuses, where "skipped" is never "passed", and a control check that must fail (reported, `plan/04-pocket-method.md` §5 and PB p.21–22).
- The preview database is a standalone MongoDB 7.0.48 shared with the running app (observed, phase-001 `baseline.md`). A test that writes must never touch the application database.
- Lightness rule: no new dependency without a reason (golden rules).

## Decision
1. **One command, two profiles.** Run `python tests/harness/run.py --profile read-only|synthetic-write` from `backend/`.
   - The runner lives in `backend/tests/harness/` and uses only Python, `httpx`, `pymongo` and `python-dotenv`, all already installed. No new dependency.
2. **Five statuses, exactly:** `passed`, `test failure`, `expected denial`, `missing access`, `unknown behaviour`.
   - A failed assertion is a test failure.
   - A planned refusal is an expected denial.
   - A check the profile does not allow, or a network/credential that is not available, is missing access. It is never passed.
   - Any unexpected exception is unknown behaviour.
3. **Control and self-test.**
   - `control.deliberate_wrong_assertion` asserts `1 + 1 == 3` and must report `test failure`.
   - `selftest.control_detected` passes only if it does.
   - `--self-test-break-control` makes the control pass. The run then exits 2 with "harness self-test failed: control not detected".
4. **Exit codes:**
   - 0: all good.
   - 1: any test failure or unknown behaviour, other than the control.
   - 2: self-test failed.
   - 3: evidence hygiene failed.
5. **Database safety.**
   - *Read-only profile:* never writes. It proves this by comparing MongoDB `top` insert/update/remove counters and the database list before and after.
   - *Synthetic-write profile:* writes only through the `harness_db_name()` guard, which accepts only `tribe_harness_[a-z0-9_]+`.
   - The write run uses one database per run and drops it at the end. The drop is itself a check.
   - Startup hooks (index builds) do not run, because the app is driven in-process through ASGI.
6. **Baseline parity.** The harness loads two copies of the app in-process: the current `backend/server.py`, and the baseline source read from git at commit `e1070db`. It compares:
   - the route tables
   - the OpenAPI document
   - the responses of every baseline route
7. **Run file.**
   - Every run writes `docs/evidence/tribe/runs/<run_id>.json` with:
     - run ID
     - UTC start and end times
     - commit, branch and boundary-dirty count
     - profile
     - each check's name, status, duration and detail
     - the fixture version and SHA-256
     - the hygiene self-test and the hygiene result
     - the exit code
   - Details pass through a redactor, so they hold no values, URLs or database names.
8. **Fixtures.** `backend/modules/platform_evidence/fixtures.py` produces:
   - 3 campuses: `CAMPUS_A`, `CAMPUS_B`, and the trap `CAMPUS_A_TRAP`, whose name differs from A's by one word and which sits in the same Tribe
   - `TRIBE_01` to `TRIBE_12`
   - 13 actors, one per PB p.18 role

   It uses neutral markers only. Its canonical JSON is SHA-256-hashed and fully determined by the seed (`fx-1`).
9. **Hygiene.** On every run, all of `docs/evidence/` and `docs/decisions/` is scanned. A hit names the file, line and kind, never the value.
   - What it looks for:
     - URLs, database URLs and signed-URL parameters
     - AWS-style keys, JWTs, private keys and secret assignments
     - emails and phone numbers (Indian and international)
     - long tokens
     - every literal `.env` value
   - It skips git commits of this repository and lines that record a SHA-256 digest.
   - Its own self-test uses 12 planted fake values plus a clean control file.
10. **Ledger rows.** `python -m modules.platform_evidence.ledger <ID>` writes the 18 fields of `plan/04-pocket-method.md` §5. Unknown fields read "Pending". It does not overwrite without `--force`, and it refuses a value that trips the hygiene scan.

## Consequences
- **Easier:**
  - Every later pocket gets a saved, re-runnable check: add a `Check(...)` to `checks.py`.
  - Backend `pytest` now collects the harness self-tests (22 at P3).
  - A read-only run takes under 1 s on the preview pod, against a 60 s ceiling.
- **Harder:**
  - The checks import `backend/server.py` in-process. If that file starts doing work at import time, checks may slow down or need the startup hooks.
  - The read-only proof counts insert/update/remove operations only. Index builds and other write-locked commands are not counted.
- **Accepted risk:**
  - A pattern scan can miss a new secret format. Literal `.env` matching covers this repository's own secrets.
  - Fixture bytes depend on CPython's `random.Random`. A generator change must bump `FIXTURE_VERSION`.
- **Rollback:**
  - Revert the P1–P3 commits. All harness code lives in new folders that nothing else imports.
- **Later:**
  - Tribe 3 adds `platform_probe` checks.
  - Tribe 12 adds the contract-parity check in CI on top of this runner.
