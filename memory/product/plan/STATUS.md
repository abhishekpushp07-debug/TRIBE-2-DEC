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
| Tribe 8 · Accounts and sessions I | **Independently verified on preview; candidate T8-C4 Released (preview); waiting for the owner's deploy + 2 human checks.** E3's `e2e_tester` runs, iterations 13–21 in batches of 2–4 rows: JRN-1–15 all pass. Wrong-code race 3/3 exact. One account under a 10-way race. Sign-out closes the open socket in 0.48 s ×3. Hygiene 0. New carry-overs after the fork: C2 one 404 shape (`b8fbf20`, `5308a5f`), C3x no route oracle (`3701209`; Q-6 0 of 484 probes), C5 tracked web lockfile (`58a9252`). Candidate T8-C4 = `811f9e0`, stamp `bedb388`, evidence `c8bdeb3`. Backend 364 pass (the 9 sink-budget failures passed when re-run), mobile 31, tsc 0, harness 0 | `phase8/`, `e1_test_reports/iteration_13…21.json`, `docs/evidence/release/T8-C4/`, D-32–D-34 |
| Production deploy T8-C1 | **Live 2026-12-03** on billpe.ai (www → apex 308) and tribe-campus.emergent.host, commit `0876360`. Export, auth and integrations-status routes return 404. DB is a replica set with transactions. **Open:** flags signed with `preview-1` (REQ-27). Close-out Pending because production blocks `/api/openapi.json` (REQ-28) | `docs/evidence/release/T8-C1/closeout-production-*.json` |
| Research · Free game-asset sources | **Recorded.** 20 sites with licences checked; skill `free-assets` added; D-30 | `research/free-game-assets-2026-12.md`, `skills/free-assets/` |
| Research · 17 UI libraries + "advisor" method | **Recorded.** Skill `ui-libraries` | `skills/ui-libraries/SKILL.md` |
| Web mirror 8w (F-44, pulled forward) | **Independently verified** (iterations 16, 17, 19, 21). JRN-1–10, 12–14 pass. axe: 0 violations of any impact, light and dark. Keyboard and focus pass. Parity of the 8 flagged rows: they match (6 checked by the tester, 2 Create-sheet rows checked by E3 from screenshots). No token in Web Storage. Evidence hygiene fixed (`fd408ac`). Open → Tribe 9: reload after 15 minutes (CSRF held in memory). A human must check a real paste of the code and a real Google sign-in | `phase8w/`, `docs/evidence/web/phase-8w/` |
| Tribe 7 post-fix retest | **Closed, independently verified** (iterations 14, 18, 21). The Tools row opens the exact URL in a new tab with no opener and no referrer, and is hidden when the flag is off. The registry data lists are correct. The CLI shows the effective status | `e1_test_reports/` |
| Utility U-01 · Owner download page | **Completed**, verified by E3 (5/5 files byte-identical, bad names → 404) | `<preview>/api/v1/export/`, commits `38320f3`, `bc4abe4`, decision 0003 |
| Tribe 4–100 | Planned | `plan/tribe/10-…`, `plan/tribe/11-…` |
| AItools A–Z | Planned (separate project, D-18). 96 file tools + **Founder tools tab: 520 BF cards + 18 presets (D-37)** | `plan/aitools/`, `23-founder-tools.md` |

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

**Next action on resume:** the owner deploys T8-C4. Then E3 runs the production checks in `../HANDOFF.md` §3 step 3, using `--id T8-C4` (D-32), plus the two human checks (step 2). Then Tribe 8 closes and Tribe 9 starts.
