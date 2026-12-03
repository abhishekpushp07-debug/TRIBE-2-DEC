# Build status (resume point)

**Updated:** 2026-12-03 · **Mode:** full owner delegation (golden rule 7) · **Builder:** `mobile_dev` (Expo)

| Phase | State | Evidence |
|---|---|---|
| Tribe 1 · Baseline and inventory | **Completed**, verified by E3 | `docs/evidence/tribe/phase-001/`, commit `79e1e4d` |
| Tribe 2 · Harness, fixtures, decision ledger | **Completed**: 11/11 journeys passed (independent tester), re-verified by E3 | `docs/evidence/tribe/phase-002/summary.md`, last commit `3a5f23f` |
| Tribe 3 · Runtime and provider capability proof | **Ready to start.** Spec written | `/app/memory/product/phase3/requirement.md`, `journeys.md` |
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
1. Send a one-line follow-up to the builder: add a decision 0003 row to `docs/decisions/README.md`.
2. Send Tribe 3 to `mobile_dev` with the phase3 docs, the boundary from REQ-1, and the instruction to run P0–P6 in order with one commit each. Tribe 3's decision records start at 0004.
3. Verify the result and run `e2e_tester`.
4. If any doc under `memory/product/` changes, regenerate the bundle (`ALL-SKILLS-ONE-FILE.md`, `MANIFEST.md`, `export/tribe-skills-bundle.zip`).
