# HANDOFF: read this first in the forked chat (written 2026-12-03, by E3)

You are E3, the orchestrator, continuing **Tribe**: a college social platform built mobile first (Expo), then web, plus the separate **AItools** product. The owner has given **full authority**: decide everything yourself, ask no questions, and record each decision with its reason in `plan/02-decision-register.md`.

This file is the canonical entry point. `plan/STATUS.md` is the phase table, and this file is the plan for what to do next.

---

## 1. Read in this order (lean: open the next only when needed)
1. `golden-rules.md`: owner rules 1–8. They override everything.
   - **1–5:** small, isolated pockets; never rush; protect what is built; lightest and most capable; perfect, with evidence.
   - **6:** a world-class bar (aspiration, not a claim).
   - **7:** full delegation, no questions.
   - **8:** canonical form for everything.
2. `lean-context/SKILL.md` + `lean-context/team-rules.md`: the token-lean working method, with helper `lean-context/ctx.py`.
3. `skills/INDEX.md`: which skill to load for which job. **11 skills** (section 4 below).
4. `plan/STATUS.md`: the phase table, with evidence paths.
5. `plan/02-decision-register.md`: D-01 to D-31. Already decided; do not re-open them.
6. `overview.md`: the formal requirements: features F-1 to F-44 and the phases.
7. The phase you are working on: `phase8/requirement.md` + `phase8/journeys.md`. Then write `phase9/…` before Tribe 9 starts.
8. Only when needed:
   - `plan/README.md` (master guide)
   - `plan/tribe/10-roadmap-build-001-070.md` and `11-roadmap-audit-071-100.md`
   - `plan/tribe/13-traceability.md`
   - `plan/tribe/pockets/tribe-NNN.md`
   - `plan/aitools/20-roadmap-a-z.md`, `21-five-gates.md`, `tools/*.md`

## 2. Where things stand (facts, with evidence)
- **Plan:**
  - Tribe 1–70 build, Tribe 71–100 audit only (findings go back to the owning phase).
  - All 240 source pockets are mapped, each to one home phase.
  - AItools A–Z: 96 tools with 5 gates each.
- **Done (independently tested, then re-verified by E3):** Tribe 1–7. Details and evidence are in `plan/STATUS.md`.
  - **Exception:** Tribe 7's 4 post-fix repairs (Tools link opening a new tab, the registry list, the CLI "enabled" message, the URL rewrite) were checked by the builder only. **Their independent retest is still open.**
- **Tribe 8 · Accounts and sessions I:** **built, not yet independently verified by E3.**
  - **Pockets:** all 7 are committed. P0–P6, where P6 is the mobile Welcome → email → 6-digit code → 18+ → Home flow, plus Google and Profile sign-out. The carry-overs are:
    - REQ-27: the flags key loads only on preview.
    - REQ-28: `routes_digest` in `/api/v1/release`.
    - REQ-29: one CORS allowlist in `backend/modules/platform_config/origins.py`.
    - REQ-30: test database and pool hygiene (peak 44% of open files).
  - **Candidate:** **T8-C3**, built from `f85ce51`; the stamp commit is `7f5fcf8`. Preview close-out: Released.
  - **Builder's tester (`/app/test_reports/iteration_12.json`):** JRN-1–11 passed after the wrong-code race was fixed. `retest_needed: true`.
  - **Measured:**

    | Measure | Result |
    |---|---|
    | Accounts per identity (Q-2) | 1, 20/20 rounds |
    | Sign-out to refused (Q-3) | 0.487 s worst |
    | Code to session p95 (Q-5) | 7.23 ms |
    | Secrets in logs (Q-4) | 0 |
    | Backend tests | 332 pass |
    | Mobile tests | 31 pass |

  - **E3's own `e2e_tester` run with 8 rows TIMED OUT, which means unverified and not a pass.** It must be re-run (section 3).
- **Production (owner deploys; E3 can only read public URLs):**
  - **Live:** **T8-C1** (commit `0876360`) on `https://billpe.ai` (www redirects to the apex with 308) and `https://tribe-campus.emergent.host`.
  - **Verified 404:** export page and files (spoofing included), auth routes, `/api/v1/integrations/status`.
  - **Database:** `/api/v1/probe/facts` returns replica set with transactions on (Observed; preview is standalone).
  - **Known open on production until the next deploy:**
    - flags are signed with the preview key (fixed in T8-C3, REQ-27);
    - close-out stays Pending because the production edge hides `/api/openapi.json` (T8-C3 adds the route digest, REQ-28).
  - **Not deploy-safe yet:** T8-C3 waits for the independent retest.
- **What the owner sees:**
  - **Main preview URL** `https://mytribe-app--7gr1cjom.preview.emergentagent.com/`: now the **Tribe web app** (web mirror 8w, React), with sign-in on preview.
  - **Expo app:** `https://tribe-campus--4ho1yjy0.expo.preview.emergentagent.com/`, or on a phone through Expo Go and the QR code.
  - **billpe.ai:** still the old React starter page until the next deploy (T8-C3 plus web 8w).
- **Web mirror 8w (D-31):** built by `e1_web_frontend_dev` in 8 commits under `/app/frontend`. Its run was cut off by the owner's pause before it sent its final report. See `phase8w/requirement.md` (status note at the top), `/app/memory/web/iteration_1.md` and `docs/evidence/web/phase-8w/`.
  - **Rebuilding shared sources:** they are generated from `mobile/` with `cd /app/frontend && node scripts/gen-shared.mjs`. Never hand-edit `src/generated/`. Run its tests with `node --test "scripts/__tests__/*.test.mjs"` (13 tests).
  - **Open:**
    - 8 of 26 parity rows were flagged, likely a harness artifact (Expo web keeps hidden tabs mounted). Needs visual proof.
    - The reload-after-15-minutes problem (CSRF token kept only in memory) → Tribe 9.

## 2b. Update 2026-12-03 19:15 UTC (post-fork job)
- **Fork:** new pod `mytribe-app--7gr1cjom`, git history collapsed (D-32).
- **Step 1 is done:**
  - Independent retests of Tribe 8, 8w and Tribe 7 all pass (iterations 13–21).
  - New pockets: C2, C3x and C5, plus web evidence hygiene.
  - Candidate **T8-C4** has a preview close-out of Released. **Use `--id T8-C4`, not T8-C3, in step 3.**
- **Now waiting on:** the owner's deploy and the two human checks (step 2).
- **Later the same day:**
  - Tribe 9 and 9w are built and independently verified (iterations 22–27).
  - Candidate **T9-C1** has a preview close-out of Released (`daca910`). **Deploy T9-C1 and use `--id T9-C1` in step 3.**
  - Founder tools are planned (D-37).
  - The next phase is Tribe 10.

## 3. What to do next (in order, one pocket at a time)
1. **Independent retest of Tribe 8 + Tribe 7.** Use `e2e_tester` in **two calls of 4 rows** (8 rows timed out).
   - **Inputs:** mode `retest`, `preview_url` = the Expo URL above, `env_slug` `tribe-campus--4ho1yjy0`, phase 8 docs, previous report `/app/test_reports/iteration_12.json`, sign-in method `/app/memory/test_credentials.md`.
   - **Email limit:** the provider throttles after about 11 sends in 10 minutes, so space out the sends.
   - **Call A:**
     - wrong-code race: 15 parallel wrong guesses give 5 × 400 and 10 × 429, 3 of 3 runs;
     - the full email sign-in UI at 390 px through to Home, then Profile sign-out, staying signed out after a reload;
     - a distinct expired-code message and "Back to start" on the under-18 screen;
     - after sign-out the old token gets 401 within 5 s and the socket reconnect is refused.
   - **Call B:**
     - CORS: a foreign origin gets no ACAO header and is never `*`;
     - `/api/v1/release` has T8-C3 and `routes_digest`, and preview flags are signed `preview-1`;
     - Tribe 7 Tools link: the exact URL opens in a new tab with no referrer, and the Tribe tab stays where it was;
     - Tribe 7 ops CLI: separate provider entries, the truthful "enabled" state, and integrations status returning 404.
   - **Declared deviations:**
     - a full Google sign-in needs a human (only the bogus-session 400 path is testable);
     - the preview edge rewrites SameSite to `None; Partitioned`;
     - the per-IP limit uses the first `X-Forwarded-For` entry;
     - provider 429 errors are expected.
   - **Read** each report file and count every status. Blocked or error counts are not passes.
   - **Failures:** send narrow fixes to `mobile_dev`, with at most 2 rounds.
   - **Call C (web mirror 8w):** `preview_url` = the main preview URL, form_factor mobile, then desktop at 1440. Docs: `phase8w/requirement.md` + `journeys.md`.
     - JRN-1–4: five tabs at 390 px, the Create sheet returns to the same tab and scroll position, Esc returns focus, and the side rail at 1440.
     - JRN-8–10: email sign-in on the web, no token in Web Storage, sign-out survives a reload.
     - JRN-14: axe and contrast in light and dark.
     - A visual parity check of Colleges, Tribes, Connections and the Create sheet against Expo (the 8 flagged rows).
     - Web fixes go to `e1_web_frontend_dev` (mobile_dev cannot edit the web), with at most 2 rounds.
2. **Tribe 8 human-only checks** (tell the owner simply, as a checklist):
   - a real Google sign-in on the phone through Expo Go, ending in the same account as email sign-in for the same address;
   - a real email code arriving in a real inbox.
3. **Then tell the owner "Safe to deploy" (T8-C3 + web 8w).** The deploy also replaces the starter page on billpe.ai with the Tribe five-tab web app, with sign-in off in production. Cut a new release candidate first if web commits make T8-C3 no longer serving-equivalent: check with close-out on preview, per decision 0008. After the deploy, from the pod:
   - `cd /app/backend && /root/.venv/bin/python -m modules.platform_release.closeout --id T8-C3 --target https://billpe.ai --label production`, then the same with `--target https://tribe-campus.emergent.host`. **Expected: Released.**
   - Check that production `/api/v1/flags` returns `signed:false` and that `/api/v1/release` shows T8-C3 with `routes_digest`.
   - Check that export, auth and integrations-status routes still return 404, and that a foreign origin gets no ACAO header.
   - Check the production cookie `SameSite` value. It only matters once sign-in is switched on in production; record it now.
4. **Close Tribe 8:** update `plan/STATUS.md`. Regenerate the export bundle through the builder (`ALL-SKILLS-ONE-FILE.md`, `MANIFEST.md`, `export/tribe-skills-bundle.zip`), because the skills changed (free-assets, ui-libraries).
5. **Tribe 9 · Accounts and sessions II** (`plan/tribe/10-roadmap-build-001-070.md`, "Tribe 9", EP-PROMPTS-04).
   - Load `e4-product-spec`, then write `phase9/requirement.md` + `journeys.md` from the roadmap section **and** what Tribe 8 actually delivered.
   - Send one complete phase brief to the existing `mobile_dev` (`send_message`). Wait for events and do not poll.
   - Then test independently: at most 8 rows per call, split if large.
6. **Continue Stage 1 (Tribe 8–16) in order.** Later phases follow the roadmap. Write each phase's spec just before it starts.

## 4. Skills the owner taught (all in `skills/`, indexed in `skills/INDEX.md`)
| Skill | When to load | Key points |
|---|---|---|
| `lean-context` (`../lean-context/`) | always (the working method) | Capped output that keeps head and tail; exit codes and stderr kept; pandas filtering; PII masking with a private vault (0600); bounded polling; change detection by hash; reusable scripts. Read whole functions before risky edits. Mark claims measured, inferred or guessed. Synthetic students only. |
| `tribe-design` | any Tribe screen | Warm paper, ink green, notice-board and ID-stamp character. No purple, gradients or glow. Five tabs (Home · Colleges · Tribes · Connections · Create); Create is an overlay. Lucide icons only, 1.75 px stroke at 22 px. English/Hindi, light/dark, reduced motion. |
| `expo-engineering` | mobile code | Expo SDK 58 patterns, performance, native checks. |
| `react-web` | the future web mirror | Waterfalls and bundle first; component APIs; keyboard and focus; CRA + Tailwind stack. |
| `build-method` | every phase | Pockets, freeze declarations, evidence, close-out. |
| `app-security` | auth, data, integrations | Server-side enforcement, secrets never in code or chat, least data. |
| `design-review` | before any UI is "done" | Score screens; contrast floor across 44 pairs. |
| `media-video` | Tribe 16+ media | Upload, transcode and playback rules. |
| `skill-authoring` | saving a new skill | Format and rationalisation table. |
| `free-assets` (**new**) | any third-party model, texture, sound, sprite or fixture | Licence per file. **CC0 first.** Amber only with a decision record; Red (NC, SA, GPL, editorial, unknown) never. One `manifest.json` per package, checked by a test. Best use: AItools fixtures; Tribe 60–61 game sounds. Research: `research/free-game-assets-2026-12.md` (20 of 24 sources; items 21–24 not captured). D-30. |
| `ui-libraries` (**new**) | choosing a UI library or test tool | The 17 repos mapped, web → Expo. shadcn, Radix, Tailwind, Sonner, cmdk, Embla and input-otp are already in `/app/frontend`. Lucide is the only icon set. Magic UI is banned (glow). axe-core and Playwright are required for web. **The advisor method:** a second opinion before a big approach, after the same error twice, and before "done"; a timed-out reviewer means unverified. |

Plus `research/college-social-practices.md` (college social apps around the world).

## 5. Standing technical rules (do not relearn the hard way)
- **E3 never writes app code.**
  - `mobile_dev` builds Expo + backend.
  - The web mirror (`/app/frontend`) belongs to `e1_web_frontend_dev`. After each mobile phase, run one small web parity pocket (D-31).
  - E3 edits only `/app/memory/product/` docs.
- **Never stop or restart the shared preview server for experiments.**
- **The deploy copies gitignored files into the image.** Any preview-only file must be gated in code by positive preview detection (lesson from REQ-27).
- **The production edge hides `/api/openapi.json`.** Release checks use `routes_digest`.
- **Mongo file limit is 1024.** Tests reuse one database per worker and close their pools (REQ-30). The pod has about 1024 ephemeral ports, so avoid running test suites back to back.
- **Secrets:** use only the `secrets_list` and `secrets_request` tools. Never print values or ask for keys in chat. The production flag key `prod-1` is due at Tribe 98 (decision 0007).
- **Storage, D-27:** user content goes to an owner-owned AWS S3 bucket in `ap-south-1`, because support confirmed Emergent Object Store has no delete and no presigned URLs.
  - Re-verify with `support_agent` before Tribe 16, because the platform default is Emergent Object Storage.
  - Collect AWS keys only through `secrets_request`.
- **Production issue reports:** always ask first "preview or production?". Production-only environment or domain issues go to Emergent Support.
- **Leftovers the builder flagged, each to its own owning pocket later:**
  - flag-rule ties within the same millisecond (break ties by `_id`, owner `platform_flags`);
  - the per-IP rate-limit key (pick the `X-Forwarded-For` position once the production hop count is known);
  - `CORS_ORIGINS` and `IDENTITY_WEB_ORIGINS` are no longer read and can be dropped from deployment secrets;
  - `frontend/yarn.lock` is untracked until the web phase.

## 6. How to talk to the owner
- **Language:** simple English or Hinglish, short, no jargon. The owner is non-technical and ambitious.
- **Decisions:** never ask questions. Decide, record, continue. Stop only at clean checkpoints (for example "Safe to deploy").
- **Honesty:** never claim "tested" without a report. Say clearly what still needs a human (real Google sign-in, real-device gestures and haptics, inbox delivery).
- **When the owner says "start":** continue section 3 from the first unfinished step.
