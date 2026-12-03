# Build status (resume point)

**Updated:** 2026-12-03 · **Mode:** full owner delegation (golden rule 7) · **Builder:** `mobile_dev` (Expo)

| Phase | State | Evidence |
|---|---|---|
| Tribe 1 · Baseline and inventory | **Completed**, verified by E3 | `docs/evidence/tribe/phase-001/`, commit `79e1e4d` |
| Tribe 2 · Harness, fixtures, decision ledger | **Completed**: 11/11 journeys passed (independent tester), re-verified by E3 | `docs/evidence/tribe/phase-002/summary.md`, last commit `3a5f23f` |
| Tribe 3 · Runtime and provider capability proof | **Completed**. 14/14 journeys passed (independent tester, after 1 repair round). E3 re-verified: harness 0/2, `/facts` gives 2 keys, probe routes inert without a token, schema unchanged, mobile/frontend untouched | `docs/evidence/tribe/phase-003/capability-matrix.md`, decisions 0004–0006, last commit `4bdc654` |
| Utility U-01c / U-01d · Export preview-only | **Completed**, verified by E3. **The owner must redeploy** for production to stop serving the bundle | commits `aa96d6f`, `d5bc1d6`, decision 0003a |
| Tribe 4 · Design system and five-tab shell | **Completed**. 11/11 journeys plus P6 icons and P7 sheet. Re-verified by E3. All screens 19/20. Web download −62% | `docs/evidence/tribe/phase-004/`, last commit `09f691b` |
| Tribe 5 · Release registry and server flags | **Completed**. 10/10 journeys. Re-verified by E3. Ed25519 signing (D-29). Emergency off ≤ 1.07 s | `docs/evidence/tribe/phase-005/`, decision 0007 |
| Tribe 6 · Release engineering pipeline | **Completed**. 10/10 journeys. Re-verified by E3. Canary halt ≤ 52 s. Drift 3/3. Preview close-out Released (T6-C3). Production close-out ready after redeploy | `docs/evidence/release/T6-C3/` |
| Tribe 7 · Integration seams | **Completed**. 9/9 journeys. Re-verified by E3. Webhooks 0 double/backwards, fallback p99 203 ms, single-flight 1 call. Candidate T7-C3 | `docs/evidence/tribe/phase-007/`, decision 0008 |
| Tribe 8 · Accounts and sessions I | **In progress.** P0–P5 (backend) done and committed. Next: carry-overs C (REQ-27–30), then P6 (mobile sign-in) | `phase8/` |
| Production deploy T8-C1 | **Live 2026-12-03** on billpe.ai (www → apex 308) and tribe-campus.emergent.host, commit `0876360`. Export, auth and integrations-status routes return 404. DB is a replica set with transactions. **Open:** flags signed with `preview-1` (REQ-27). Close-out Pending because production blocks `/api/openapi.json` (REQ-28) | `docs/evidence/release/T8-C1/closeout-production-*.json` |
| Research · Free game-asset sources | **Recorded.** 20 sites with licences checked; skill `free-assets` added; D-30 | `research/free-game-assets-2026-12.md`, `skills/free-assets/` |
| Tribe 7 post-fix retest | **Open.** The 4 tester-found bugs were fixed and checked by the builder only. Retest them in the Tribe 8 independent test run | `phase7/` |
| Utility U-01 · Owner download page | **Completed**, verified by E3 (5/5 files byte-identical, bad names → 404) | `<preview>/api/v1/export/`, commits `38320f3`, `bc4abe4`, decision 0003 |
| Tribe 4–100 | Planned | `plan/tribe/10-…`, `plan/tribe/11-…` |
| AItools A–Z | Planned (separate project, D-18) | `plan/aitools/` |

**Facts carried forward**
- **Harness:**
  - Run with `cd /app/backend && python tests/harness/run.py --profile read-only|synthetic-write`.
  - `--self-test-break-control` must give exit 2.
- **Fixtures:** version `fx-1`. Seed 42 hash `f1cde815…6eb2`.
- **Backend description:** `/api/openapi.json` returns 200 (added routes. `/openapi.json`, `/docs` and `/redoc` are kept; decision record 0002).
- **Database:** the preview database is MongoDB 7.0.48 standalone, so it has no multi-document transactions. D-01 is decided provisionally: single-document atomic writes plus an embedded outbox. Tribe 3 must prove it.
- **Known failures kept for later pockets:**
  - mobile `tsc` errors in `src/theme.ts` (Tribe 4)
  - 19 Expo packages behind the SDK (Tribe 6, own pocket)

**Next action on resume:**
1. Wait for `mobile_dev`: Tribe 8 carry-overs C (REQ-27 flags key, REQ-28 route digest, REQ-29 CORS allowlist, REQ-30 test hygiene), then P6 mobile sign-in, then its own tester run.
2. Verify the result, then run `e2e_tester` on the Tribe 8 journeys plus the 4 Tribe 7 post-fix retests (at most 8 rows per call).
3. Tell the owner when a deploy-safe point is ready. After the redeploy, re-check production: flags `signed:false`, release route digest, close-out Released.
4. Docs under `memory/product/` changed (free-assets skill, D-30, research, phase8 §C). Regenerate the bundle (`ALL-SKILLS-ONE-FILE.md`, `MANIFEST.md`, `export/tribe-skills-bundle.zip`) through the builder after Tribe 8 closes.
