# Tribe — PRD (brief)

> **NEWEST (2026-12-07 evening): read `/app/memory/product/try/README.md` first.**
> - The plan has changed to four features: the shared engine, Classes, Micro-drama and Fan club.
> - The source is the owner's TRY books.
> - It is Android first.
> - It is built from zero on NestJS + worker + PostgreSQL + Expo.
> - The 100-phase plan is in `try/ROADMAP-100.md`.
>
> The owner's golden rules (never stop for questions, tiny perfect pockets, never rush, ask at the visit) must travel into every memory and every fork. The text below describes the legacy Tribe 1–21 app, now frozen as reference.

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

- **2026-12-03 · Utilities U-01 to U-01d:** owner bundle download page, serving on preview hosts only (decisions 0003 and 0003a).
- **2026-12-03 · Tribe 3:** runtime capability probes (`backend/modules/platform_probe/`).
  - The capability matrix is `docs/evidence/tribe/phase-003/capability-matrix.md`: 7 rows Observed, 2 Blocked (transactions, storage) and 13 Unknown.
  - D-01 is confirmed for preview (decision 0005).
  - Storage fallback is decision 0006.
  - A mongod crash incident is recorded.

- **2026-12-03 · Tribe 4:** original design system and five-tab shell (Expo).
  - **P0:** SDK 58 alignment.
  - **P1:** `tsc` green; the URL log is removed.
  - **P2:** tokens in `mobile/src/design/` and strings in `src/i18n/`.
  - **P3:** shell in `src/shell/`, built from a versioned registry; Create sheet; deep links.
  - **P4:** accessibility.
  - **P5:** 54 screenshots, bundle +56 KB gzip, design review lowest 17/20.
  - **P6:** one Lucide icon family via `src/design/icons.ts`; web download −974 KB.
  - **P7:** Create sheet drag-to-dismiss; upright ink stamp. Create sheet scores 19/20.
  - **Evidence:** `docs/evidence/tribe/phase-004/`.

## Next
- **Owner:**
  - Redeploy so the export page is closed on production.
  - Then read `/api/v1/probe/facts` on both production hosts (U-22).
- Tribe 4: design system and the five-tab shell. Includes the `theme.ts` type-check baseline failure.
- Tribe 6: release pipeline. Includes the 19 out-of-date Expo packages.

## 2026-12-03 · Tribe 5 done: release registry and server-side feature flags
- One canonical flag registry; fail-closed evaluation; `require_flag` guard returns an RFC 9457 404.
- `/api/v1/flags` is signed with Ed25519 (preview key `preview-1`; production key `prod-1` is still open, for Tribe 98).
- Flag changes go through a command-line tool with an audit trail; emergency off reaches every instance in about 1 s.
- The mobile client verifies flags and decides which shell tabs show.
- Commits `18ce8b3`..`9c18c71`.

## 2026-12-03 · Tribe 6 done: release engineering pipeline
- Safety class is never flag-guarded.
- Release tools: freeze and release check, candidate manifest plus `/api/v1/release`, contract replay, flag-cohort canary that halts itself (worst 52 s), forward-revert rollback rehearsal, close-out.
- Final candidate T6-C3; preview close-out Released; production close-out prepared, not run.

## 2026-12-03 · Tribe 7 done: integration seams
- Provider registry, verified webhooks, credential rotation, one outbound client, kill switch and custody report.
- AItools Tools row on Profile, behind a flag that is off by default.
- Final candidate T7-C3.
