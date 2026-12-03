# Tribe — PRD (brief)

## Original problem
Tribe is a verified college social network: an Expo mobile app first (`/app/mobile`), a FastAPI backend (`/app/backend`), and a React web port later. A 100-phase plan is in `/app/memory/product/`. The golden rules apply: small isolated pockets, evidence before "done", and one commit per pocket.

## Done
- **2026-12-03 · Tribe 1:** read-only baseline and inventory. Evidence is in `docs/evidence/tribe/phase-001/`, commit `79e1e4d`.
- **2026-12-03 · Tribe 2:**
  - OpenAPI is served at `/api/openapi.json` and `/api/docs` (additive).
  - Evidence harness (`backend/tests/harness/run.py`): read-only and synthetic-write profiles, five statuses, control self-test.
  - Deterministic fixtures, an evidence hygiene scan and a ledger row writer (`backend/modules/platform_evidence/`).
  - Decision records in `docs/decisions/`.
  - Evidence is in `docs/evidence/tribe/phase-002/summary.md`.

## Next
- Tribe 3: runtime capability probe. Transactions are the main question, because the database is standalone MongoDB.
- Tribe 4: design system and the five-tab shell. Includes the `theme.ts` type-check baseline failure.
- Tribe 6: release pipeline. Includes the 19 out-of-date Expo packages.
