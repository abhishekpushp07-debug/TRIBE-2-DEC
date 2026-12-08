# HANDOFF: the one entry point after a fork (rewritten 2026-12-06 by E3)

> **Canonical.** This replaces the 2026-12-03 version, which is still in git history.
>
> | File | What it is |
> |---|---|
> | `golden-rules.md` | The owner's rules. They override everything, this file included. Read it in full |
> | `plan/STATUS.md` | The phase table, with evidence paths |
> | `plan/02-decision-register.md` | Every decision, D-01 to D-102 (D-102 is this handoff). Never re-open a decided item without a new D-entry |
> | This file | How to resume, what is done, what is left, and the exact next step |
>
> Claim labels used here: **measured** (a run or number exists), **inferred** (reasoned), **guessed** (not done).

---

## ⚠⚠ NEWEST STATE, 2026-12-07 EVENING: OVERRIDES EVERYTHING BELOW
- **2026-12-08: the owner wants Tribe built from zero in a NEW project.** The complete guide is `TRIBE-BUILD-GUIDE/` (START-HERE.md, GUIDE.md, TRIBE-BUILD-GUIDE.zip). The new agent starts there.
- **PAUSED by the owner** ("stop work, I will save to GitHub; first making the app light is necessary").
  - **The next session's order:**
    1. Confirm the GitHub save.
    2. Run the legacy slimming (D-151).
    3. Resume P007 at pocket R (the mobile sign-in files are uncommitted work in progress; see `try/STATUS.md`).
    4. P006G Galaxy Glass (D-150).
  - The builder (mobile_dev) was cancelled cleanly. Its last commit is `914f680`. Preview `/api` and Expo both answer 200.
- **Read `try/README.md` first, then `try/STATUS.md`.** The owner's verbatim golden rules are there, and they must travel into every memory and every fork.
- **Plan change (D-122 to D-130):**
  - focus on **four features**: the shared engine, Classes, Micro-drama and Fan club, with Part G safety underneath;
  - the source is the four TRY books in `sources/books/`;
  - **Android app first**; no web for now; iOS later;
  - **100 phases**, each with at least A–Z pockets (`try/ROADMAP-100.md`, `try/phases/`).
- **Architecture verdict (D-124):**
  - the books' architecture is world-class and is adopted unchanged;
  - our legacy FastAPI + MongoDB code is the wrong foundation for it, so the engine is **built from zero** (NestJS + worker + PostgreSQL + Expo) in this repo;
  - the legacy app is frozen and restorable (`try/ARCHITECTURE-VERDICT.md`).
- **The owner said: do not stop, do not ask.**
  - Questions go to `try/VISIT-LIST.md`, each with a default.
  - The older blocks below ("do not build", "STOPPED") are **superseded**.
- Tribe 21 P4c and Tribes 1–21 are **frozen as legacy reference** (tag `legacy/tribe-21-final`, created in P001). Do not resume them.
- **P001 is done by the builder (2026-12-07) and awaits E3's independent check.**
  - The tag `legacy/tribe-21-final` = `93f0056` exists. Restore with `git checkout legacy/tribe-21-final -- backend frontend mobile`.
  - Evidence: `try/P001/findings.md`, `legacy.md`, `switch-over-adr.md` and `evidence/`.
  - Decisions D-131 to D-142; visit items V-17 to V-21.
  - Proven scripts: `/app/scripts/pg-bootstrap.sh`, `legacy-counts.py`, `legacy-probe.sh`, `secret-scan.sh`.
  - **After any pod restart, run `sudo bash /app/scripts/pg-bootstrap.sh` before using PostgreSQL**: apt packages and `/etc` do not survive a restart, but `/app/.pgdata` does.

## ⚠ STATE ON 2026-12-07: READ THIS BEFORE ANYTHING ELSE (overrides §4 and §7 where they differ)
0. **Read `DIAMOND-RULES.md` FIRST** (the owner's Diamond rules, D-120). They override everything, this file and `golden-rules.md` included. They fix the stack as Next.js + React Native + NestJS + one worker + PostgreSQL, while today's code is FastAPI + MongoDB. **That stack decision is open with the owner (D-120). Do not build anything until it is decided.**
1. **The owner STOPPED all build work (D-116).** Do not build and do not dispatch a builder until the owner's PDFs have been read and the final Phase 1 roadmap is approved.
2. **The mission was restated (D-111 to D-119):**
   - an **opportunity platform for college students**;
   - one app for photos, reels and shorts, long video, vertical drama series, articles, Reddit-like conversations, courses, live classes, paid communities and memberships, and a two-minute shop (digital and physical);
   - credits, and two 1-year leaderboards (Top Supported, Top Talent);
   - a random Hero Tribe (21) for every user at joining;
   - later, the Indian Tribe League.
   - **Read first:** `plan/tribe/17-phase1-blueprint.md`, the canonical Phase 1 picture. Then `16-mission-phase1-audit.md` (audit and size of change), then `14-central-features.md` (deep logic; older where they differ).
3. **The owner's PDFs:** saved under `memory/product/sources/owner-pdfs/` when uploaded. Read them slowly and in full, and compare them against the blueprint. Then ask the open points in blueprint §10 (`ask_human`, Hinglish). Then write the final Phase 1 roadmap.
4. **Tribe 21 is paused at P4c.** It is green but uncommitted: backend 1046 passed, mobile 109/109, contract check `[]`. What remains (the live JRN-135 recheck and the `hi-dark-05` retake) is listed in `/app/HANDOVER-T21-P4c.md`. Resume it only after the owner approves the roadmap. Commit the `memory/product/**` docs first (docs-only).
5. **Preview is clean** (measured, 2026-12-07): 2 real accounts (never touch), 0 test accounts, DLQ 0, breaker closed.
6. **Model:** the owner wants building done with **Claude Opus 5.5**. It can only be chosen at fork time (support).

---

## 0. For the owner: forking safely (simple steps)
1. **Wait for E3's message "ab fork safe hai".**
   - A builder may be in the middle of a pocket.
   - A fork copies the disk exactly as it is, half-done files included. Support says so, but they did not confirm it in writing (inferred).
2. **Back up first (recommended):** Save → **Save to GitHub**.
3. **Fork from the web app** (the mobile Emergent app has no Fork):
   1. In the chat box, press **+** and choose **Fork this chat**.
   2. Choose **Take summary to new chat** and check the summary.
   3. Press **Start Forking**.
4. **As the first message in the new chat,** paste the text from `PASTE-PROMPT.md`.
5. **The new chat runs §3 by itself.** These are the after-fork checks, and it asks the owner nothing.

## 1. Mission
- **What Tribe is:** a verified college social network for Indian students.
  - Expo app first (`/app/mobile`), then a React web mirror (`/app/frontend`).
  - Both run on one FastAPI (`/app/backend`) and MongoDB backend.
  - Product definition, personas and features F-1 to F-52: `overview.md`.
- **The owner's bar, in their own words:**
  - "world's lightest, most efficient, more importantly, most powerful, ultra-capable platform … must be perfect"
  - "Never rush", "Do not trust"
  - "Everything must be lucid. Everything must be beautiful"
  - "messaging service, stories, basically all the features of Instagram, posts, and videos … rethought for my college social networking and an Indian rivalry"
  - "more powerful than Instagram and YouTube, but focused on college students"
- **The order of work:**
  1. Function and architecture first (D-35).
  2. Design System v2 "lucid UI" at **27A**, before any content screen (D-96).
  3. The owner's first look is the **First APK at 62A**.
  4. Audits only, Tribe 71–100.
  5. **One production deploy at the very end, and only when the owner says so (D-38).**
- **Plan size (D-96):** 70 build Tribes plus 7 lettered inserts (27A, 38A, 57A–57D, 62A) gives **77 build Tribes**. Adding the 30 audit Tribes gives **107**.
- **AItools and Founder tools** (D-18, D-37) are a separate project, **deferred by the owner**. Reusing an external PDF or image tool is deferred too.

## 2. Golden rules: a one-line index (canonical text in `golden-rules.md`)
1. **Small, perfect pockets.** Editing one pocket never disturbs another.
2. **Don't rush. Give your best.**
3. **Be very sensitive to what is built.** No rewrites or "clean-ups" outside the pocket.
4. **Lightest, most efficient, most powerful.** Lean code, dependencies and context.
5. **Perfect means evidence.** Nothing is done without it.
6. **World-class bar,** met by measurement, never by claims.
7. **Full delegation (D-41).** Decide, record a D-entry, continue. **Never stop to reconfirm.** The owner once asked "Ruke kyu? golden rules yaad nahi?" because E3 paused to ask.
   - **Still needs the owner's own word:** a production deploy, a paid provider, real student data, app-store submission, irreversible data moves and policy changes. See "Approvals" at the end of the register.
8. **Canonical form.** One representation and one source of truth for each fact: IDs, UTC times, normalized emails, the RFC 9457 error shape, and one flags registry.

**How E3 enforces them:**
- **"Do not trust" (owner, 2026-12-06).** Every builder report is spot-checked (§6). Every phase gets an independent `e2e_tester` run. Anything unverified is said to be unverified.
- **Lean context (D-75, `plan/05-lean-context.md`):**
  - read in slices, never twice;
  - filter in code and cap output;
  - mask emails and phones; no secrets;
  - put the Brief block in every brief;
  - after 3 failed tries on one check, stop and explain.
  - **Never claim "98% lean":** no saving was measured.

## 3. First hour after the fork (in order, read-only unless stated)
| # | Check | Expected / action |
|---|---|---|
| 1 | `get_preview_url` | Note the `env_slug`. Web is `https://tribe-campus-1--8mnnzfpi.preview.emergentagent.com/` and Expo is `https://<slug>.expo.preview.emergentagent.com/`. At writing the slug was `mytribe-app--7gr1cjom`. CORS followed the new pod automatically at the last fork (D-32, measured) |
| 2 | `git log --oneline -8`, `git rev-list --count HEAD` | 186 commits when this was written. **If history collapsed into one commit,** as at the first fork (D-32), old commit IDs become history only: record a D-entry and cut the next candidate from the new HEAD |
| 3 | `git status --short` | Expected: clean, except platform `.emergent/` files and `measure.json` files the suite rewrote. **If unfinished-pocket files remain (§4.3):** don't commit, delete or "fix" them yourself. Brief a fresh `mobile_dev` to read them, then finish, commit or explicitly revert them under a D-ruling |
| 4 | `supervisorctl status` | backend, frontend, mobile and mongodb are RUNNING |
| 5 | `grep "open files" /proc/$(pgrep -x mongod)/limits` | Must be `64000`. If it is `1024`, the builder applies `docs/ops/preview-environment.md` → "Repeating on a fresh pod", while no tests are running |
| 6 | `curl -s <preview>/api/v1/release` and `/api/openapi.json` | The commit equals HEAD. The manifest is T20-C1, or T21-C1 if it was cut. openapi returns 200 |
| 7 | `secrets_list` (names only, never values) | At writing it showed these, set or empty: `EMERGENT_LLM_KEY` (managed), `EMERGENT_EMAIL_KEY` (managed), `EMAIL_FROM_NAME`, `IDENTITY_OTP_PEPPER`, `IDENTITY_TOKEN_PEPPER`, `IDENTITY_WEB_ORIGINS` (no longer read), `TIGRIS_BUCKET`, `TIGRIS_ENDPOINT`, plus system keys. Only re-request a key that `secrets_list` shows missing. Never request managed keys |
| 8 | Gitignored preview key files: `stat -c %s` and `sha256sum \| cut -c1-12`. **Never print their contents** | `backend/flags_signing.preview.env` is 91 bytes, prefix `6548f5e28198`. `backend/storage_master.preview.env` is 93 bytes, prefix `df8b8bfae300`. If either is missing or different, preview flag signatures and stored preview media cannot be verified or decrypted. Preview holds synthetic data only, so record a D-entry and have the builder regenerate the preview key. Never build a new file-based secret workaround, and never let one reach production |
| 9 | Data baseline: the builder runs one read-only script that prints counts and IDs only, using **real collection names** (the D-99 lesson) | Measured by the builder at P2: 1 real account (never touch it), 0 test accounts, 26 erasure tombstones (kept by design), and 0 staff, open cases, restrictions, holds and open DLQ. Workers are unpaused with scopes `{}`, and the breaker is closed. The schema ledger has no `running` record; if one exists, use `cli recover` then `resume` (ops doc) |
| 10 | Open web and Expo in a browser (smoke) | Both load, and sign-in screens show |
| 11 | Then go to §7 "Next step" | No questions to the owner |

## 4. Where things stand (2026-12-06)
### 4.1 Progress (phase counts, not effort; inferred)
- Tribes 1–20 are complete: **20 of 77 build Tribes (26%)**.
- Counting Tribe 21's finished pockets, it is about **27% of the build** and about **19% of all 107**.

### 4.2 Releases
- **Latest preview release: T20-C1.**
  - **Commits:** source `225a813`, candidate `73d63b8`, Released `85d7569`.
  - **Contract:** 62 routes and 5 additive operations, with 0 breaking.
  - **Gates:** perf 3/3 on its first run, suite 1007 passed.
  - **Disclosed deviation (D-97):** the manifest was built through `build()`/`write()` after the platform rewrote `.emergent/` during the passes. That drift check was fixed in T21 H1.
- **The preview now serves newer commits** (`e2825c8` at writing) under the label T20-C1. Newer code is **not a release** until T21-C1 is cut.
- **Production is old:**
  - `https://billpe.ai` and `https://tribe-campus.emergent.host` still run **T8-C1** (`0876360`, 2026-12-03).
  - Nothing has been deployed since (D-38). This is intended.

### 4.3 Tribe 21: abuse controls and revocation
Docs: `phase21/requirement.md` and `journeys.md`. Order: H1 → H2 → P0 → P1 → P2 → P3 → P4 → independent test → cut → 21w.

| Pocket | State | Commit / notes |
|---|---|---|
| H1 housekeeping (REQ-186) | Accepted (D-99) | `fa24914` |
| H2 legal follow-ups (REQ-187/188) | Accepted (D-99) | `b3e1e85` |
| P0 test-data hygiene (inserted, D-99) | Accepted (D-100) | `3f9b0cd`. 98 test accounts purged, session-end guard added |
| P1 temporary restrictions (REQ-189–193) | Accepted (D-100) | `b472457` |
| P2 publication entitlement (REQ-194/195) | Accepted (D-101) | `e2825c8`. Full suite 1025 passed, 6 skipped. Entitlement p95 2.1 ms |
| **P3 revocation propagation (REQ-196/197, JRN-134)** | **In flight at writing** (`mobile_dev`) | Carries from D-101: (a) the full suite must cover the cleanup helper's trust-row purge; (b) JRN-133's closing case must be proven once through the real deletion flow (request, then pending), not only a fixture. **Uncommitted work at writing:** new `backend/modules/trust/revocations.py`, `backend/modules/platform_events/revocation_fanout.py`, `backend/tests/test_t21_p3_revocation.py`, `backend/e1_tests/t21_p3_live_lag.py`, `docs/evidence/tribe/phase-021/P3/`, plus edits in platform_events, policy, profile, relationships, safety/actions, storage reads and `docs/contracts/events.json` |
| P4 Expo (REQ-198/199, JRN-135) | Not started | Console restrict picker (capability, duration, reason from the server vocab) and lead lift. Inline notice for a restricted member, in EN and HI |
| Independent test | Not started | `e2e_tester`, JRN-128–136, in 2 calls of at most 4–5 rows. The next report is iteration 61 |
| T21-C1 cut | Not started | JRN-136. The perf gate must pass 3/3 on its first run |
| 21w web mirror | Not started | `e1_web_frontend_dev`: restrict picker, inline notice, and legal actions taken from the server vocab (the web part of REQ-187). Then a web test |

**Open while P3 is running:**
- **Uncommitted docs:** the product docs (`memory/product/**`, including the untracked `phase20w/`, `phase21/` and `plan/tribe/12-…`) and `e1_test_reports/iteration_60.json` were uncommitted. A docs-only housekeeping commit was requested after P3, as with `0062e55`.
- **If you find them still uncommitted after the fork,** the next builder makes that commit first. It touches only those paths.

## 5. What is done (compact; detail in `plan/STATUS.md`, evidence in `docs/evidence/`)
| Tribes | What | Proof |
|---|---|---|
| 1–7 | Baseline, harness and fixtures, runtime proof, design system and five tabs, signed flags (Ed25519), release pipeline, provider seams | STATUS rows; candidates T6-C3, T7-C3 |
| 8–9 + 8w, 9w | Email OTP and Google accounts linked to one account, sessions, devices, security lock, backup email | T8-C4, T9-C1; iterations 13–27 |
| 10–12 + 11w, 12w | Schema ledger, backfill and online index, idempotency, signed cursors, budgets, client-build registry, contract gate, RFC 9457 | T10–T12; iterations 28–34 |
| 13–15 | Embedded outbox, durable workers, leases, DLQ, replay, data contracts | T13-C1 … T15-C1; D-44 onward |
| 16 | Object storage, backend-proxied, AES-256-GCM per object, crypto-shred, grants (D-56, D-57) | T16-C1 |
| 17–18 + 17w, 18w | One audience policy (`modules/policy`), profiles and avatar, two-way block, mute, close and erase account | T17-C1, T18-C1 (`b7009f8`); iterations 54–56 |
| 19 + 19w | Reports with neutral receipts, severity triage S0 > L > S1 > S2 > S3 with clocks, staff CLI and claims, crash-safe actions, staff console | T19-C1 (`152d85c`); iterations 57 (8/8) and 58 (4/4) |
| 20 + 20w | Audited evidence access, a 14-day appeal to an independent reviewer, the legal channel and holds, the deadline watcher | T20-C1 (`85d7569`); iterations 59 (8/8) and 60 (5/5) |

**Architecture facts every new pocket must respect** (canonical homes in brackets):
- **Errors and refusals:**
  - Every error is RFC 9457.
  - Every unavailable or unauthorized resource is the **same canonical 404**, so nothing hints at existence (D-33).
- **Policy and gates:**
  - **One audience policy** decides every read (`modules/policy`).
  - **One `trust.check`** decides every write path. `safety.report` is never restrictable.
  - **One `trust.entitlement`** decides every publication. It fails closed. Old clients get least privilege, Owner only.
- **Events and workers:**
  - Writes plus events go through the embedded outbox.
  - Events are **IDs only**.
  - The events worker uses `pymongo.AsyncMongoClient` (`a961509`). Request paths stay on Motor.
- **Storage:**
  - Encrypted per asset, with Mongo as the authority.
  - The provider cannot delete, so **never claim physical deletion**. Erasure is a crypto-shred plus a tombstone.
  - A `legal` hold blocks reads and disposition. A `retain` hold blocks only disposition.
  - An unknown hold kind fails safe as legal.
  - Profile media is cached in memory only.
- **Safety:**
  - Reporter identity is never disclosed.
  - The appeal reviewer is never the original decider or anyone who touched the case.
  - Legal restrictions cannot be reversed by an appeal.
  - Staff and legal leads are granted only through the audited CLI (`/app/memory/test_credentials.md` describes the method, with no secret values). There is no standing moderator in preview.
- **Contracts:** `docs/contracts/` (openapi, events, policy, direct-access allowlist, retirements).
  - Every pocket ends with `contract check` → `[]`.
  - New endpoints are additive.

## 6. How E3 accepts a pocket (every time, no exceptions)
1. **The commit exists:** `git show --stat <sha>`. It touches only the brief's allowed paths, and the suite's `measure.json` rewrites are restored.
2. **Contract check is clean:** it gives `[]`, and the events, policy and schema gates are clean.
3. **The numbers are in the evidence files** under `docs/evidence/tribe/phase-0NN/<pocket>/`, not just in the report text.
4. **The full suite ran after the last code or test change.** A targeted rerun is not a full pass. If a later edit was only targeted, carry "full-suite coverage" to the next pocket (as D-100 and D-101 did).
5. **Preview is clean afterwards:** no leaked test accounts, workers unpaused, DLQ 0. Counts use real collection names.
6. **Record a D-entry:** Accepted, accepted deviations, carries and open items. Then brief the next pocket.

## 7. What remains, in order
### 7.1 Next step (resume here)
1. **Finish Tribe 21.**
   - **First check P3's state (§3 #3).** When P3 is committed, accept it per §6, including both D-101 carries.
   - **Then P4 (Expo).**
   - **Then the independent `e2e_tester` run** for JRN-128–136, split into 2 calls.
   - **Then the T21-C1 cut.**
   - **Then 21w** (web), followed by its web test.
   - **Update `plan/STATUS.md`** and the register at each step.
2. **Tribe 22 · Privacy rights: download, erasure, history** (CS-142–144, `backend/modules/privacy/`).
   - Load `e4-product-spec`. Write `phase22/requirement.md` and `journeys.md` from the roadmap **and** from what T17–T21 actually delivered.
   - **Must include:** the export holds only the user's own data; erasure reconciles every registered module, with holds excepted; the **`preserved_by` marker becomes enforced against deletion** (carried from T20); deletion works on mobile and web.

### 7.2 Carried open items, each to its owning pocket
| Item | Owner / when | State |
|---|---|---|
| The P2 cleanup-helper change needs full-suite coverage | T21 P3 | Open |
| JRN-133 "closing" must be proven through the real deletion flow | T21 P3 | Open |
| Each live check deletes what it creates; today the session-end guard sweeps the rest | Next test-hygiene pocket | Open (the guard holds 0 leaks, measured) |
| The counterparty block gate is registered but no current action uses it | When the first counterparty action lands (posts, chat) | Open by design |
| T19 Q-10 priority Plan "within 10%" was missed. The Must (<500 ms) passed: p95 48 ms normal, 107 ms under a flood | Production-readiness work / audits | Open |
| Intermittent `backend/tests/test_t16_p5_breaker.py`: "half_open after 400 steps" | Investigate when it reproduces. **Never relax the bounds** | Cause unknown |
| `preserved_by` is not enforced against deletion | Tribe 22 | Open |
| 229 storage residue objects with no keys (the provider has no delete) | Accepted (D-99, D-56) | Closed as accepted |

### 7.3 The roadmap after Tribe 22
> **Superseded 2026-12-07 by roadmap v2 (D-115):** `plan/tribe/15-roadmap-v2.md` (order) and `plan/tribe/14-central-features.md` (design: College Channel, College Administration and elections, Hero Tribes ×21, Professionals and earning, Indian Tribe League). Read those first. The list below is kept for history only.
- **Stage 3 · Colleges and Tribes:**
  - **23–24** campus verification and membership.
  - **25–26** exactly 12 Tribes, mapping, exceptions, rosters.
  - **27** Campus Pilot exit.
- **27A · Design System v2 "lucid UI"** (`plan/tribe/12-…`, `research/ui-inspiration-2026-12.md`).
  - Steps: baseline score → about 10 directions → tokens and motion → re-skin every screen.
  - **From then on, a UI gate on every new screen:** design-review threshold, 60 fps scroll, tap feedback under 100 ms on low-end Android, light and dark, EN and HI, a11y.
  - These are targets, not achievements yet.
- **28–46:**
  - posts, feed, cache and observability (Redis only if measurement demands it, D-41), comments and votes;
  - Pages, clubs and events, then **38A rivalry**;
  - Tribe resources, search, notifications, experiments;
  - wave exit at 46.
- **47–53:** follow graph, chat I and II, confessions, wave exit.
- **54–62:**
  - photos, video on demand, then **57A Stories, 57B Reels, 57C long video and channels, 57D Chat III**;
  - live events, one game, wave exit at 62;
  - **62A First APK**: the owner's first look on a real low-end Android, with every pending human check.
- **63–67:** Google Drive, opportunities, client resilience and a11y, wave exit.
- **68–70:** 18+ dating lane behind a closed flag, design proof, build freeze.
- **71–100:** audits only. Findings go back to the owning phase.
- **Deep audit:** read-only, and **only when the owner says so.** Method: `plan/05-lean-context.md` → "Deep audit method".

### 7.4 Owner decisions still open (prepare a ready-to-sign sheet when the phase arrives; never fake it)
| Decision | What is open | When needed |
|---|---|---|
| D-12 | Video provider and budget | Tribe 56 |
| D-13 | Live provider | Tribe 58 |
| D-14 | Google Cloud project for Drive | Tribe 63 |
| D-10 | Age assurance | Tribe 68 |
| D-16 | Optional AI moderation help | Optional |

### 7.5 Before the one production deploy (only on the owner's word)
- **Storage master key:** production `STORAGE_MASTER_KEY` and `STORAGE_MASTER_KID` (`prod-1`) are provisioned through secret tools, with a **recorded offline backup**. This is BLOCKING; losing the key loses all media (`docs/ops/deploy-checklist.md`).
- **Production flag-signing key:** provisioned through secret tools (decision 0007).
- **No production reliance on `*.preview.env` files.**
- **Ship the latest Released candidate,** then run the close-out against production.
- **Human checks:** a real Google sign-in, a real inbox OTP and paste, native photo permission, account delete on a device, gestures, haptics and APK performance.

## 8. How the team works
- **E3 never writes app code.** E3 edits only `/app/memory/product/`. `execute_bash` is for reading only.
- **Agents:**
  - **`mobile_dev`** builds Expo and the backend. Use one instance at a time; start it with `mobile_dev`, then use `send_message`.
  - **`e1_web_frontend_dev`** owns the web mirror `/app/frontend` (D-31). `mobile_dev` must never edit the web.
    - Shared sources are generated with `cd /app/frontend && node scripts/gen-shared.mjs`.
    - Never hand-edit `src/generated/`.
  - **`e2e_tester`** is the independent tester. Use at most 8 rows per call, and 4–5 when the rows are heavy.
    - Pass `preview_url`, `env_slug`, the phase docs, seed facts and deviations.
    - **Read the report file.** A `blocked` or `test_error` result is not a pass.
  - **`explore_agent`** handles bulk reading. Ask for 30 lines or fewer with path:line pointers.
  - **`support_agent`** answers platform questions. Relay its answer verbatim.
- **A new builder has no memory.** Its first message says:
  - the app exists, and which parts matter;
  - the pocket only, with REQ and JRN IDs, the phase doc paths and the HANDOVER file;
  - the allowed file list;
  - the golden-rule summary and the lean Brief block;
  - "openapi at `/api/openapi.json`";
  - "one commit per pocket; full suite after the last change; restore rewritten `measure.json`; no production deploy".
- **Event-driven:** never poll.
  - `get_agent_status` is only for when the owner asks for status.
  - The status tool once said "done" while a replacement still held the name. **Never start a duplicate builder.**
- **When a builder's context runs low:** it commits at a clean point, writes `HANDOVER-*.md`, and stops. Then split the pocket smaller. This happened often in T19 and T20.

## 9. Standing technical rules (learned the hard way)
- **Backend tests:**
  - Run `cd /app/backend && python -m pytest -q -p no:cacheprovider` (default xdist `-n 2`).
  - Never run two suites at once. Never write under `backend/` while a suite runs.
  - The suite rewrites historical `measure.json` files. Restore them.
  - A targeted rerun is not a full pass.
- **Restarting the API:** it does not reliably auto-reload. Restart the backend before live checks, only to load new code. **Never stop the shared preview for experiments.**
- **Locks:** `preview_quiet` and `load_isolated` keep live probes and perf from interfering.
- **Perf gate (release):**
  - The 4 heavy tests are excluded from the default suite. A release needs **3/3 on the first run, with no retry-until-green.**
  - Load must be ≤ 0.25 before the pass.
  - Every **registered** worker kind is paused and then restored in `finally`. Per-test results are recorded.
  - The 5 s notice-lag Must is never weakened. When it failed in T19, the fix was engineering (PERF-1), not a new bar (D-84).
- **Email:**
  - The provider and the sink share a quota of 20 per hour.
  - Preview security notices are capped at 3 real sends per rolling hour.
  - Never raise these quotas for tests.
- **Hygiene:**
  - Evidence never holds emails, phones, secrets, private upload URLs, or literal test addresses or DB names.
  - Hashes are labelled `sha256:`.
  - The harness has a deliberate failing control and still exits 0. That is not a product failure.
- **Counting data:** synthetic-data counts must query **real collection names**. In D-99, "0 accounts" turned out to be 7,457.
- **Lint:** never run a broad Ruff auto-fix on lines outside the pocket.
- **Preview-only files:** the deploy copies gitignored files, so anything preview-only is gated by positive preview detection (REQ-27).
- **Production edge:** it hides `/api/openapi.json`. Production release checks use `routes_digest`.
- **Copy:** EN and HI strings never end in `.` or `।`.
- **Dates:** member-facing dates are in IST and stored in UTC. The deadline shown is the last minute before close.

## 10. Talking to the owner
- **Style:** simple Hinglish, short, no jargon. The owner is non-technical and ambitious.
- **Say what is proven and what is not.** Use the labels measured, inferred or guessed. Never call unverified work done.
- **Don't ask the owner to reconfirm.** Report status and keep working. Ask only for true human-only steps (§7.5), and then as a checklist.
- **For any issue report,** first ask "preview or production?".
- **Preview links:** web `https://tribe-campus-1--8mnnzfpi.preview.emergentagent.com/`, and Expo `https://<slug>.expo.preview.emergentagent.com/` or Expo Go through the QR code. Tell the owner plainly that the current design is the plain v1. Lucid v2 arrives at 27A. Posts, stories, reels and chat are later phases.

## 11. File map
| Path | What |
|---|---|
| `golden-rules.md` | Owner rules (canonical) |
| `overview.md` | Requirements: features F-1 to F-52, phases, UI rules, integrations, seed rules |
| `plan/STATUS.md` | Phase table and evidence paths |
| `plan/02-decision-register.md` | D-01 to D-102, plus "Approvals" |
| `plan/04-pocket-method.md`, `skills/build-method/` | Pocket method |
| `plan/05-lean-context.md`, `lean-context/` | Lean working method, `ctx.py` |
| `plan/tribe/10-…`, `11-…`, `12-…`, `13-traceability.md`, `pockets/tribe-NNN.md` | Roadmaps (build, audit, inserts), traceability, pocket cards |
| `phaseN/`, `phaseNw/` | Phase docs; `phase21/` is current |
| `skills/INDEX.md` | Which skill for which job (load only when needed) |
| `research/` | College-social practices, UI inspiration (27A), free assets |
| `plan/aitools/` | AItools A–Z and Founder tools (deferred) |
| `/app/memory/test_credentials.md` | How testers sign in and how staff and legal are granted (no secret values) |
| `/app/e1_test_reports/iteration_N.json` | Independent tester reports (latest 60) |
| `/app/docs/evidence/tribe/phase-0NN/`, `/app/docs/evidence/release/` | Pocket and release evidence |
| `/app/docs/contracts/`, `/app/docs/ops/`, `/app/docs/storage/` | Contracts, ops runbooks (preview environment, deploy checklist), storage lifecycle |
