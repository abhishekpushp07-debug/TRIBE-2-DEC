# 0008 · Release engineering pipeline: freeze, candidate manifest, compatibility replay, cohort canary, forward rollback, close-out
- Status: Accepted
- Date: 2026-12-03 (UTC)
- Deciders: builder E1. Root briefed Tribe 6 and ruled on safety routes (AR DR SF40).
- Pocket / phase: Tribe 6 P0–P6 (CS-199–204). Related: D-17, D-26, D-29, decision 0007.

## Context
Emergent deploys are triggered by the owner, and there are no infrastructure canaries. Every later pocket still needs one
repeatable way to:
- freeze its scope;
- package a candidate;
- prove old/new compatibility;
- canary a feature to a cohort;
- roll back;
- prove what is actually serving.

## Decision
1. **Safety class (P0).** Safety and reporting are risk class `safety`.
   - `require_flag` refuses a safety-class key when the route is defined.
   - The flag command-line tool refuses to switch the safety class off.
   - Reporting therefore stays up during emergencies and flag-store outages.
2. **Freeze (P1).** `freeze start` writes `freeze.md`.
   - Contents: owned globs, dependencies, contracts, checks and baseline, plus a JSON block.
   - `freeze check` fails on any changed file outside the owned globs, and names it.
   - A recorded ruling (`freeze rule`) is the only bypass.
3. **Candidate (P2).** `candidate --id` writes an immutable `docs/evidence/release/<id>/manifest.json` for a clean HEAD.
   - Contents: commit, lockfile SHA-256s, registry version/digest/sha256, declared-routes sha256 plus the served schema paths, schema marker, evidence links and UTC time.
   - `GET /api/v1/release` returns only `{commit (7), manifest_id, build_time}`.
   - The commit comes from git's files (5 s cache, no subprocess), or from `RELEASE_COMMIT` if a build sets it, else `unknown`.
   - `build_time` is the process start time.
   - `manifest_id` is the newest manifest in the checkout.
4. **Serving equals candidate.** The serving commit must equal the manifest commit, or be a descendant whose only changes since are under `docs/evidence/`. Evidence commits always follow a candidate.
5. **Compatibility (P3).** Each candidate records its API contract in `contract.json`: requests plus the expected status and JSON shape.
   - The check replays the previous candidate's contract against a target.
   - These fail it, each with the field named: a removed field, a changed type, a changed status, or a 2xx that turns into 4xx (a newly required input).
   - New fields and new enum values are allowed.
   - The mobile client ignores unknown fields, and anything unknown resolves to off.
6. **Canary (P4).** A canary is a Tribe 5 flag cohort: campus, account list or app version, with rules set through the flag tool (audited).
   - Requests to canaried routes are measured per cohort, in process, and flushed to `release_observations` only while a canary is open.
   - An in-process job checks every 60 s under a lease with a fence (D-26). It writes nothing while no canary is open.
   - Halt rules, canary against the rest:
     - 5xx rate;
     - p95 latency;
     - denial violations: a 2xx served outside the cohort.
   - A hit wins a compare-and-set from open to halted, then sets the cohort rules off through the flag tool (audit entry `canary-halt`).
7. **Rollback (P5).** Turn the flag off, then forward `git revert` the pocket's commit. History is never rewritten and migrations are never deleted.
8. **Close-out (P6).** `closeout --id --target URL` records `Released` or `Pending: <reasons>`. It compares:
   - `/api/v1/release` commit (rule 4) and manifest ID;
   - lockfiles at the serving commit;
   - the flags registry version and digest from `/api/v1/flags`;
   - the served schema paths;
   - a negative check: a guarded test feature that is off must return 404 (problem+json).

## Known limits / open items
- **Production commit:** production may not ship `.git`. In that case `/api/v1/release` reports `unknown` and close-out stays `Pending: drift (commit unknown)` until the deploy sets `RELEASE_COMMIT`. To be confirmed on the owner's next deploy.
- **Idle scale-to-zero:** an idle deployment stops the in-process canary job. D-26 keeps a token-protected trigger for a scheduled platform job, which is deferred until production canaries are needed. Preview canaries rely on the in-process job.
- **Test features:** the canary and rollback test features reuse `platform.flag_probe`, because the registry may only change in P0 this phase.
- **Measured routes (testing iteration 9):** only routes built with `route_class=observe.CanaryRoute` are measured.
  - `canary open` refuses a key that has no measured route mounted in the app, so a canary that could never halt cannot be opened.
  - From Tribe 7 on, every pocket's guarded router uses `CanaryRoute`.
- **Freeze integrity:** the owned globs and the baseline come from the freeze as first committed. A pocket cannot widen its own freeze; only a recorded ruling helps.
- **Hidden routes:** the target's schema cannot show them. Instead, close-out compares the declarations file (`added_routes.py`) at the serving commit with the manifest hash, and the harness proves at each commit that the route table equals the declarations.
- **Rule 4 goes beyond REQ-8's literal "differs":** a later commit that changes only documents is accepted. Evidence commits always follow a candidate. Root to confirm.
- **Unverified items:**
  - The untracked `frontend/yarn.lock` can only be checked in the local tree, so close-out lists it under `unverified`.
  - Empty arrays in a recorded contract are listed as unverified, not passed.
- **Hidden guarded routes are detectable:** they answer the problem+json 404, while missing routes answer a plain 404. This Tribe 5 behaviour is kept for now.


## Amendment 2026-12-03 · Serving-equivalent commits and the commit stamp (root rulings, Tribe 7 P0)
- **Serving-equivalent commits (approved):** close-out accepts a serving commit that is a descendant of the manifest commit only if every path changed since then is one of these:
  1. under `docs/` or `memory/`;
  2. exactly `backend/RELEASE_COMMIT`, and its content at the serving commit is the manifest commit.

  Any other path keeps the release `Pending: drift`.
  - **Code:** `closeout.serving_equivalent`.
  - **Tests:** `tests/test_serving_equivalent.py`.
  - Code, `README.md` and look-alike paths such as `documents/` all stay Pending.
- **Commit stamp:** `candidate` writes the committed `backend/RELEASE_COMMIT`, containing the manifest commit.
  - `/api/v1/release` reads the commit in this order: the `RELEASE_COMMIT` environment variable, then `.git`, then the stamp.
  - An image without `.git` therefore still reports its commit.
  - The stamp is committed with the candidate's evidence commit, which is why rule 2 exists.
- **Freeze:** files go to `docs/evidence/tribe/pockets/<ID>/freeze.md`.
  - An uncommitted freeze fails `freeze check` ("commit it before the pocket's work").
- **Candidate errors:** the candidate command names untracked code files separately from modified tracked files.
- **Scheduled trigger for idle deployments (D-26):** deferred until the first worker that must run while idle (Tribe 13).

## Amendment · REQ-28 route-table digest (Tribe 8, 2026-12-03)
- **What `/api/v1/release` reports:** `routes_digest` = `sha256` over the full canonical route table (`METHOD PATH`, hidden routes included, WebSocket routes as `WS`, sorted).
- **Candidates** record the same digest from the real app.
- **Close-out** compares the digests whenever both sides carry one. When the target schema is unavailable, as on production behind the platform edge, the digest decides.
- **Candidates made before this amendment** stay Pending against a schema-less target. They are replaced by a new candidate at the next deploy.
