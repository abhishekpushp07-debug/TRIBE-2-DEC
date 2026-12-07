# Roadmap v2: Tribe 22 onward (owner direction 2026-12-07, D-115)

> **What this file is:**
> - It **supersedes the order** in `10-roadmap-build-001-070.md` from Tribe 22 on, and the insert positions in `12-roadmap-additions-instagram-class.md`.
> - Tribes 1–21 are unchanged.
> - The design and logic are in `14-central-features.md`.
> - Pocket cards keep their old file names (`pockets/tribe-0NN.md`). The "Cards" column maps each card (CS-xxx) to its new home.
> - Each Tribe still gets its `phaseN/requirement.md` and `journeys.md` right before kickoff, written from this file and from what was actually built.

## Why this order (dependency logic)
1. **Who you are comes before everything:** college, membership, 18+ and Tribe identity.
   - Tribe identity is assigned **at verification**. Adding it later would mean backfilling every account.
2. **Shared contracts before features.** Authority, policy scopes, trust keys, safety scope and money type are each one pocket. Every later module only *asks* them.
3. **Design System v2 (27A) before the first content screen** (D-96, unchanged).
4. **Content core before the channel.**
   - Announcements, academics, confessions and showcases are all publications, with attribution to a person, channel, club or Professional.
5. **The owner's first priority comes first:** College Channel → Administration → Elections → its sections → the feed, search and notifications that make a channel alive.
6. **First APK right after the channel wave (moved from 62A to 50A).** The owner feels the central feature on a real phone early, and that feedback shapes everything after.
7. **Talent before earning:**
   - Earning needs a showcase, a follow graph, chat and media.
   - Video and live providers are needed **only** from courses and calls onward.
8. **Money core before any paid offering,** with live payments last: Razorpay with the owner's approval.
9. **The League last among the build stages.** It needs showcases, organisations, money and mature rivalry.

## Stage 2 (finish) · Privacy and safety base
| Tribe | Scope | Cards |
|---|---|---|
| 21 | Abuse controls and revocation (**in progress**) | CS-139–141 |
| TH1 | Test hygiene: every live check deletes what it creates; the breaker flake; the 7 vacuous rollback guards listed (D-104, D-106) | — |
| 22 | Privacy rights: download, erasure, history, `preserved_by` enforced. **Plus a retention-class hook,** so money (retain), governance aggregates and sealed ballots register later without reopening T22 | CS-142–144 |

## Stage 3 · Campus foundation (wave: Campus Pilot)
| Tribe | Scope | Cards |
|---|---|---|
| 23 | Campus verification I: college registry (operator), college email code, alternate proof, **18+ gate at onboarding** (DOB, under-18 refused with no child data kept, existing accounts prompted) | CS-007–009 + new |
| 24 | Campus verification II: **membership kinds** (student, teacher, staff, alumni), approval, renewal, graduation → alumni, transfer, correction | CS-010–012 + new |
| 25 | **Hero Tribes:** a registry of 21 (immutable IDs, EN/HI names, tribute from official sources), an add-a-Tribe flow (two-person), balanced-random assignment at first student verification, permanence, chapters, safe rosters | CS-013, 015, 018 (adapted). **Retired:** CS-014, 016, 017 (college → Tribe mapping) |
| 26 | **Shared contracts v2** (backend only):<br>- `authority` module (scoped grants with term and expiry, checked live);<br>- policy: Chapter level plus channel, section and purchase-entitlement scopes;<br>- trust: governance, professional, commerce keys and the Professional grant;<br>- safety: case scope and routing;<br>- money type.<br>A regression run of every consumer | new |
| 27 | Wave exit, Campus Pilot: 2 synthetic colleges, 21 Tribes, a balance proof under concurrency, the 18+ gate, the membership matrix | integration |
| 27A | Design System v2 "lucid UI" (unchanged) | D-96 |

## Stage 4 · College Channel and Administration (wave: College Self-Rule), the owner's first priority
| Tribe | Scope | Cards |
|---|---|---|
| 28 | Content core I: drafts, explicit audience, **attribution** (person, channel, club, Professional), publish, edit | CS-037–039 |
| 29 | Content core II: permalink, archive, delete | CS-040–042 |
| 30 | **College Channel I:** auto-created per college, public face and members' space, section registry, announcements, follow | CS-025, 028, 029 (adapted) |
| 31 | **College Administration I:**<br>- 11 elected seats + Steward;<br>- interim founding panel;<br>- portfolios, motions and votes, delegation;<br>- transparency log and hard limits | CS-026, 027 (adapted) + new |
| 32 | **College Administration II, elections:**<br>- snapshot, nominations, campaigning;<br>- SNTV secret ballot, tally, tie draw;<br>- challenge window, certification;<br>- recall, vacancies, the 4-year cap | new |
| 33 | **Channel moderation:**<br>- scoped queues for the administration;<br>- S0, S1 and L routed to the platform;<br>- channel-scoped restrictions;<br>- appeals to the independent reviewer;<br>- impersonation | CS-030 + new |
| 34 | **Academics:** PYQs, notes, question materials. Intake, scan, portfolio approval, versions, withdraw, copyright | CS-091–096 (re-homed from Tribe resources) |
| 35 | Events and Clubs I: clubs as sub-channels, events, RSVP under capacity | CS-121–123 |
| 36 | Events and Clubs II: waitlist, discovery, attendance | CS-124–126 |
| 37 | Confessions I: administration pre-moderation, sealed authorship platform-only (closed flag, D-08) | CS-097–099 |
| 38 | Confessions II: replies without unmasking, urgent reports, the sealed-evidence bridge | CS-100–102 |
| 39 | **College opportunities:** administration-posted, apply, status | CS-127–129 |
| 40–41 | Home feed I–II (channel-aware) | CS-049–054 |
| 42–43 | Comments and votes I–II | CS-043–048 |
| 44 | Cache and observability | CS-169–174 |
| 45–46 | Search and directories I–II (skills-aware) | CS-055–060 |
| 47–48 | Notifications I–II | CS-115–120 |
| 49 | Experiments and privacy-safe analytics | CS-211–216 |
| 50 | Wave exit, College Self-Rule: a full election on synthetic data, channel life, moderation routing, administration limits | integration |
| **50A** | **First APK (moved from 62A):** the owner's first real-device look at the central feature, plus every pending human check | D-96 → D-115 |

## Stage 5 · Social and talent (wave: Showcase)
| Tribe | Scope | Cards |
|---|---|---|
| 51–52 | Social graph I–II: follow, fans, requests | CS-031–036 |
| 53–54 | Chat I–II | CS-109–114 |
| 55–56 | Photos I–II | CS-061–066 |
| 57–58 | Short video I–II (**D-12 video provider sheet**) | CS-067–072 |
| 58A | Stories (was 57A) | D-96 |
| 58B | Reels / shorts (was 57B) | D-96 |
| 59 | **Showcase and online personality:** portfolio sections, skills, projects, achievements, talent board, public personality link, "available for opportunities" | new |
| 60 | **Organisations and opportunities II ("biz"):** verified organisations, cross-college opportunities, apply with a showcase snapshot, anti-scam rules | CS-130–132 + new |
| 61 | Wave exit, Showcase | integration |

## Stage 6 · Professionals and earning (wave: Earn)
| Tribe | Scope | Cards |
|---|---|---|
| 62 | **Professional accounts:**<br>- apply, administration decision within 7 days, automatic escalation;<br>- conflict of interest;<br>- approve → pay → activate;<br>- revoke and appeal; transfer | new |
| 63 | **Money core:**<br>- price registry, orders, checkout intents;<br>- journal ledger;<br>- provider seam with a **preview-only TEST provider (MOCKED)**, webhooks, reconciliation, refunds;<br>- **production flag closed** | new |
| 64 | Storefront and digital products (purchase-bound grants) | new |
| 65 | Memberships ("fans"): tiers, exclusive content, members-only chat | new |
| 66 | Video courses, long video and channels (was 57C) | D-96 + new |
| 67 | Live classes (**D-13 live/RTC sheet**): schedule, capacity, emergency stop, consented replay | CS-073–078 (adapted) |
| 68 | **1:1 sessions:** availability, booking, chat, audio and video calls, call safety, no-show, release on completion | new |
| 69 | **Earnings and payouts:** creator wallet, holds, KYC, payouts, TDS/TCS records, statements, disputes. **Razorpay** connected only here, with the owner's approval sheet | new |
| 70 | Chat III: media, voice notes, sharing, story replies, message requests (was 57D) | D-96 |
| 71 | Wave exit, Earn | integration |

## Stage 7 · Indian Tribe League (wave: League)
| Tribe | Scope | Cards |
|---|---|---|
| 72 | League I: 21 franchises, franchise-owner accounts (organisation verification), league charter, console | new |
| 73 | League II: scouting from opt-in showcases, roster rules (proposed: own-Tribe members), rosters | new |
| 74 | League III: seasons, competitions, scoring, standings, leaderboards, prizes and sponsorship through the ledger (absorbs 38A rivalry) | 38A + new |
| 75 | League IV: fans (Tribe members), pride pages, live competitions | new |
| 76 | Wave exit, League | integration |

## Stage 8 · Play, personal tools, the closed adult lane, freeze
| Tribe | Scope | Cards |
|---|---|---|
| 77–78 | Game I–II | CS-079–084 |
| 79–80 | Google Drive I–II (D-14) | CS-085–090 |
| 81 | Client resilience and accessibility | CS-146–150 |
| 82 | Wave exit, Personal Tools, plus the AItools link turned on | integration |
| 83–84 | Adult dating lane I–II (closed flag, D-09; age assurance per D-10) | CS-103–108 |
| 85 | Adult lane design proof and **build freeze** | integration |

## Stage 9 · Audits (Tribe 86–115)
- The 30 audit Tribes from `11-roadmap-audit-071-100.md`, renumbered +15 and in the same order. Findings go back to their owning Tribe.
- **New audit focus areas:**
  - election integrity;
  - money and ledger reconciliation;
  - administration-limit enforcement;
  - creator-economy fraud;
  - tax-record completeness.

## Then: the one production deploy, only on the owner's word (D-38)

## Count (honest)
- **Build:**
  - Tribes 1–85, plus TH1, plus the inserts 27A, 50A, 58A and 58B: **90 build units**.
  - Done: 20 complete and Tribe 21 in progress, so **about 23%** of build units.
- **With the 30 audits: 120 units in all.**
- The count is of phases, not effort (inferred).

## Card coverage check (no card lost)
- **All old cards CS-007 to CS-216 named in `10-…` have a home above,** except the three retired college → Tribe mapping cards (CS-014, 016, 017). Their concepts no longer exist in the owner's model.
- CS-145 (design system) was done in Tribe 4. CS-199–204 and CS-229–234 were done in Tribes 6 and 7.
- `13-traceability.md` gets a v2 column when Tribe 23's docs are written.
