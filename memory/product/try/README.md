# READ THIS FIRST: Tribe, the focused build (owner, 2026-12-07)

> **Every session and every fork reads this file first**, before `../DIAMOND-RULES.md`, `../golden-rules.md` and `../HANDOFF.md`.
> **Order of authority:**
> 1. The owner's latest explicit words.
> 2. The owner's golden rules (below, verbatim).
> 3. The books (`../sources/books/`).
> 4. `../DIAMOND-RULES.md`.
> 5. `../golden-rules.md`.
> 6. Everything older.
>
> Any conflict is recorded in `../plan/02-decision-register.md`. It is never silently resolved.

## 1. The owner's golden rules (verbatim, 2026-12-07; they must travel into every memory and every fork)

> "There has to be a big change in the plan. We are now going to focus on only four features. I'm giving you both the ChatGPT and Claude frameworks. Read them, then build 100 phases. Actually, I have already built 100 phases, so edit your 100 phases. Each phase has at least A-to-Z pockets.
> What I want is that the architecture must be at the level that ChatGPT and Claude have suggested. Timing doesn't matter. What matters is the final product, the quality of the product.
> I'm giving you: read properly, then give your best. I trust you. Do not stop ever. Do not ask me any question. These are our golden rules:
> - Always be sensitive to what you are building or what you have built.
> - Always work in very small and perfect small pockets.
> - Do not rush ever. There is no rush.
> - In the guise of asking me a question, do not stop your work.
> - Ask me when I come back for a visit."

> "Common rules and follow the golden rules. You know them. Even when I fork, write them in the memory. It should go. It should always go in all the memories. Write that also. Read them properly in depth, and then do not take the shortcut. If our architecture is bad, just tell me. We will start from zero. If it is good, good. What is needed? We will build the world's best platform: ultra-capable, ultra-fast, ultra-modern, better than YouTube, Classplus, OnlyFans, and Instagram at once. Give your best. Do not rush. Plan the final plan of 100 pages, each page having 26 or more buckets. Doesn't matter. It can also increase beyond that. Doesn't matter. Timing doesn't matter. What matters is quality. I'll expect the results beyond the world, the world's best. Give your best."

> "An Android app is needed, nothing else for now, and maybe iOS [later]." (2026-12-07)

### How E3 applies them (D-122)
- **Never stop work to ask.**
  - Every question goes into `VISIT-LIST.md` with a safe default, and work continues on that default.
  - Work does not depend on an answer until a phase truly cannot proceed without the owner's own account, money, legal sign-off or real data. That phase is then prepared as a ready-to-sign sheet. The next independent phase continues meanwhile.
- **The books' "restate and wait for my OK" step** (ED03 rule 1, V3 p997): E3 is the approver, acting under the owner's full delegation (golden rule 7). Each restatement is written to the phase folder so the owner can read it at a visit.
- **Small, perfect pockets.**
  - Each phase has at least 26 pockets (A–Z). A two-feature phase has 52 (1A–1Z, 2A–2Z).
  - One pocket = one red→green step or one bounded deliverable, with evidence.
- **Sensitive to what is built:**
  - the legacy Tribe 1–21 app (FastAPI + Mongo + CRA + Expo) is frozen, tagged and restorable;
  - the 2 real Mongo accounts are never touched;
  - nothing is deleted without a tested way back.

## 2. What the books say (read in depth, 2026-12-07)
Four 1,000-page books are saved as page-marked text in `../sources/books/`:

| File | Book | Shape |
|---|---|---|
| `ED03_PRODUCT.txt` | *TRY, One engine, three products*, focused edition 03, Product | 111 features × 8 pages, parts A–G |
| `ED03_ENGINEERING.txt` | the same, Engineering | 111 features × 8 pages, plus build rules, 4 skills, the engine, the 8-week plan, 176 tables, 377 endpoints, 237 events |
| `V3_TRY01_MISSION.txt` | *TRY_01 Mission, Focused V3* (08 Dec 2026) | 180 design units × 5 pages, 36 build steps, 8 weekly reviews |
| `V3_TRY02_ENGINEERING.txt` | *TRY_02 Engineering, Focused V3* | the same 180 units, engineering side, decision checks, Emergent session contract |

**The four features (D-123):**
1. **The shared engine:** one account, one creator page, video, the paywall and ledger, payouts, live rooms.
2. **Classes:** recorded courses and live batches.
3. **Micro-drama:** vertical series, the first episodes free.
4. **Fan club:** memberships, paid single videos, members' live.

Part G (safety, support and release) sits under all four.

**Lines that never move:**
- 18+ only;
- no adult or explicit content;
- no paid private chat and no DMs;
- no payment outside the app;
- every fact is proven by a test.

**Parked, not deleted (ED03 p998):**
- dating;
- gifts and the gift leaderboard;
- annual leaderboards;
- houses (Hero Tribes);
- the 30-skill system;
- events;
- campus verification;
- auditions;
- internships;
- DMs and group chats;
- campus channels and open threads;
- articles and podcasts.

Each of these comes back only with a number showing how much it helps one of the three products earn.

## 3. Where everything is

> **NEW-PROJECT BUILD GUIDE (2026-12-08):** `../TRIBE-BUILD-GUIDE/`, with `START-HERE.md`, `GUIDE.md` (everything in one file: rules, product, architecture, platform lessons, decisions, visit list, method, and all 100 phases with all 3,328 pockets) and `TRIBE-BUILD-GUIDE.zip` (plus the books, PDFs, digests, skills, UI references and proven scripts). Regenerate it with `python3 try/tools/gen_guide.py && python3 try/tools/gen_bundle.py`.


| Path | What |
|---|---|
| `ARCHITECTURE-VERDICT.md` | Honest verdict on our current architecture vs the books, and the target architecture |
| `ROADMAP-100.md` | The final 100-phase plan (waves, phases, features, gates) |
| `phases/P001.md` … `phases/P100.md` | Every phase with its A–Z (or more) pockets, the exact tests, endpoints, tables and failure states from the books |
| `P001/requirement.md`, `P001/journeys.md` | The formal spec of the phase being built now (each later phase gets its pair just before kickoff) |
| `digest/ED03-index.json`, `digest/features/<ID>.md` | The 111 ED03 features: Brief, Reference, Tests first, Emergent task and Product Brief, Screens and Founder check, verbatim |
| `digest/V3-index.json`, `digest/v3-units/<ID>.md`, `digest/v3-steps/STEPnn.md` | The 180 V3 units (both books, 5 pages each) and the 36 V3 build steps, verbatim |
| `GALAXY-GLASS.md` | **The lucid UI design bible (D-150, D-153):** every owner UI reference, the 36 interactions, the Muse 36, the Sky palette, the 10 directions, the recipe. Every screen follows it |
| `VISIT-LIST.md` | Questions for the owner's next visit, each with the default being used meanwhile |
| `STATUS.md` | Where the build is now: phase, pocket, evidence |

## 4. Session start checklist (every session, every fork)
1. Read this file, then `STATUS.md`, then the current phase file in `phases/`.
2. Read `../DIAMOND-RULES.md` (the build rules, which match ED03 p017–018 and V3 p997–1000).
3. Re-check the real repository before trusting any note (`git log`, `git status`, run the suite).
4. Never say done without command output. If the same point fails 3 times, stop that pocket, write the blocker into `VISIT-LIST.md`, and continue with the next independent pocket.
