# Tribe + AItools — Master Build Guide (start here)

**Status:** Plan only. No Tribe or AItools application code has been written yet.
**Prepared:** December 2026, from the owner's four books (1,314 pages, read in full or parsed line by line; see §4).
**Owner rule:** small, perfect pockets. Changing one pocket must never disturb another. No rushing. Nothing counts as done without evidence.

---

## 1. What this guide covers

| Product | Plan shape | Where |
|---|---|---|
| **Tribe** (college social network, mobile first, then web) | **100 phases: Tribe 1 to Tribe 100.** Tribe 1–70 build the product. **Tribe 71–100 (the last 30) only audit and check.** | `tribe/` |
| **AItools** (PDF, image, ZIP, RAR, CAD and OCR workbench, linked from Tribe) | **26 project phases A–Z.** Every tool also passes its **own 5 gates**: Plan → Architecture → Build → Compare and beat → Regression. | `aitools/` |

The two products stay separate. Tribe only shows a simple link to AItools (pocket CS-232, switched on in Tribe 67). They share no login, data or compute (Tribe playbook p.4, 6, 14; EP-PROMPTS-40).

## 2. Reading order

| # | File | What it gives you |
|---|---|---|
| 1 | `README.md` | This map |
| 2 | `01-source-digest.md` | Every rule from the four books that the build must follow, with page numbers |
| 3 | `02-decision-register.md` | Decisions only the owner can make, the books' default for each, and the phase that needs each one |
| 4 | `03-emergent-fit.md` | How the books' architecture maps onto Emergent (Expo + FastAPI), what preview can and cannot prove, and the module map |
| 5 | `04-pocket-method.md` | How every pocket, tool and phase is built, proved, released and rolled back. Includes templates |
| 6 | `tribe/10-roadmap-build-001-070.md` | Tribe 1–70: goal, pockets, what each phase owns, dependencies, owner needs, exit evidence |
| 7 | `tribe/11-roadmap-audit-071-100.md` | Tribe 71–100: what each audit checks, how, and its pass bar |
| 8 | `tribe/pockets/tribe-NNN.md` | Full pocket cards, generated from the book text (240 pockets in 66 files) |
| 9 | `tribe/13-traceability.md` | Proof that all 240 pockets, 26 source phases, 40 supplemental prompts and 10 acceptance journeys have a home |
| 10 | `aitools/20-roadmap-a-z.md` | AItools phases A–Z with goals, exit evidence and Emergent notes |
| 11 | `aitools/21-five-gates.md` | The 5 gates, the evidence record, the benchmark worksheet and the regression matrix |
| 12 | `aitools/22-tool-catalog.md` + `aitools/tools/*.md` | All 96 tools, each with its 5 gates filled in from its card |
| — | `../overview.md` | Formal requirements summary (product-spec format) used by the builder and tester |

## 3. How the 100 Tribe phases are arranged

| Stage | Tribe phases | Release wave (books) | Main content |
|---|---|---|---|
| 0 · Ground truth | 1–7 | — | Baseline, evidence harness, runtime proof, design system and five-tab shell, flags, release pipeline, integration seams |
| 1 · Identity and data discipline | 8–16 | — | Accounts and sessions, schema evolution, API protocol, outbox and workers, data contracts, object storage |
| 2 · Privacy and safety base | 17–22 | — | Audience, block and mute, reports, moderation, abuse controls, data rights |
| 3 · Colleges and Tribes | 23–27 | **Campus Pilot** (exit at 27) | Verified campuses and the 12 global Tribes |
| 4 · Campus content | 28–46 | **Campus Marketplace of Ideas** (exit at 46) | Create, Home feed, cache and observability, comments, pages, clubs and events, Tribe files, search, notifications, measurement |
| 5 · Voices and connections | 47–53 | **Campus Voices and Connections** (exit at 53) | Follow graph, chat, campus confessions |
| 6 · Media and play | 54–62 | **Media and Play** (exit at 62) | Photos, video, live events, games |
| 7 · Personal tools | 63–67 | **Personal Tools** (exit at 67) | Google Drive, opportunities, client resilience, AItools link |
| 8 · Adult lane (closed flag) | 68–70 | **Adult Lane Pilot** (design proof at 70) | 18+ dating where the woman sends the first message. Build freeze at 70 |
| 9 · Audits only | **71–100** | — | Regression, domain audits, security, accessibility, data, migration, recovery, capacity, cells, cost, compliance, stores, operations, release, launch observation, handoff |

Numbers to remember: **240 pockets** (203 in build phases, 37 in audit phases) · **6 wave exits** · **30 audit phases** · **96 AItools tools × 5 gates = 480 gate passes** · **26 AItools project phases**.

## 4. Sources (owner-supplied, December 2026)

| Book | Pages | Words | Role |
|---|---|---|---|
| College Social Network — Architecture and Scale (Vol. 01) | 670 | 180,975 | Product rules, architecture, safety, compliance, capacity, 240 pocket designs, 200 decision records |
| College Social Network — Implementation Playbook (Vol. 02) | 530 | 128,672 | Phases A–Z, master prompts, 240 build and proof prompts, 40 supplemental prompts |
| AItools — Architecture and Engineering Blueprint (Book 1) | 48 | 22,008 | Tool catalog, platform, engines, licences, SLOs, benchmark method |
| AItools — Emergent A–Z Build Playbook (Book 2) | 66 | 27,617 | Phases A–Z, the 5 gates, tool cards for all 96 tools |

How the books were read: the framework chapters were read directly. The 240 pocket cards and 96 tool cards were extracted by script, word for word. The remaining chapters were read by focused reviewers, and their key numbers were checked against the text.

## 5. Ground rules for using this guide

1. **Plan ≠ proof.** Every number in the books (SLOs, 1M / 10M user models, costs) is marked *proposed* or *illustrative* until measured. This guide keeps that label (books AR p.6–8; PB p.16).
2. **Preview ≠ production.** The Emergent preview can prove behaviour with synthetic data. It cannot prove scale, multi-zone failover or store approval. Those stay labelled *Modeled* or *Blocked* until they are tested in an approved environment (AR p.54; AItools Book 2 p.4).
3. **Synthetic data only.** No real student data, ID documents, confession text or chats in tests or evidence (PB p.23).
4. **Owner authority.** Publishing, store submission, paid providers, load tests, real data and irreversible changes each need a written owner approval (PB p.5; `04-pocket-method.md` §6).
5. **Existing work is sacred.** Each phase lists the files and modules it may touch. Anything else needs a ruling first. Changing a shared contract is its own pocket (`../golden-rules.md`).
