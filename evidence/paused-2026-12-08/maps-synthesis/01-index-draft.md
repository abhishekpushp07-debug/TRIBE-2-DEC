plan/maps citations in this folder's files, including short map names such as books/C-A.md, C-A or core.md, refer to the tree at bab9f46; D-178 removed the maps later.
# Deep-read maps: index

These maps are reader notes on the build guide and the two V3 book sets. The owner asked for everything to be read deeply ("Sab padho deep me": conflict C-001, decision D-156). Reader agents wrote the maps on 8 Dec 2026; the files were finished between 07:47 and 09:46 UTC. Then `guide/CRITIC.md` (09:52 UTC) checked the ten guide maps. No critic has checked the book maps yet.

- **29 maps:** 10 guide maps in `guide/` and 19 book maps in `books/`. `guide/CRITIC.md` checks the guide maps; it is not a map. In all: 30 files, 18,054 lines.
- **This index was checked against** commit e593e1f (8 Dec 2026, 10:27 UTC) and the 485-line CLAUDE.md.
- **Lines are long** (up to about 7,600 characters). Never open a whole map. Find your entry with `grep -n`, then print only that entry, cut short (for example `| cut -c1-3000`). CLAUDE.md section 7 asks for this.

## Find the entry for an ID

Entry headings look like `### P013 · ...`, `### A02 · ...` or `### L21 · ...`. Grep for `'^### A02 '`.

| You need | Map |
|---|---|
| Guide phase P001-P020 | `guide/phases-P001-P020.md` |
| Guide phase P021-P040 | `guide/phases-P021-P040.md` |
| Guide phase P041-P060 | `guide/phases-P041-P060.md` |
| Guide phase P061-P080 | `guide/phases-P061-P080.md` |
| Guide phase P081-P100 | `guide/phases-P081-P100.md` |
| PNNN-A and PNNN-B, metric owners, wave gates | `guide/phase-plan-200.md` (sections 1 to 3) |
| The guide's rules, product, architecture, Part 4 platform facts, decisions D-122 to D-153, visits V-01 to V-53 | `guide/core.md` (sections 1 to 8) |
| Galaxy Glass: directions, colours, interactions, Muse components, the Compose recipe | `guide/design-compose.md` (sections 1 to 11) |
| The first build's engine code (`apps/`, `packages/`, `db/`, `scripts/`) | `guide/first-build-audit.md` (sections 1 to 8) |
| The old Emergent app, never-touch data, paths that break on the legacy move | `guide/legacy-lessons.md` (sections 1 to 5) |

| Book IDs | Set | Pages (same in both books of the set) | Map |
|---|---|---|---|
| A01-A12 | C | 047-142 | `books/C-A.md` |
| B01-B15 | C | 145-264 | `books/C-B.md` |
| C01-C15 | C | 267-386 | `books/C-C.md` |
| D01-D12 | C | 389-484 | `books/C-D1.md` |
| D13-D24 | C | 485-580 | `books/C-D2.md` |
| E01-E11 | C | 583-670 | `books/C-E.md` |
| F01-F10 | C | 673-752 | `books/C-F.md` |
| G01-G12 | C | 755-850 | `books/C-G1.md` |
| G13-G24 | C | 851-946 | `books/C-G2.md` |
| Front matter, part openings, back matter (build plan, screen index, messages, numbers, lifecycles, data catalogue, endpoint index, event catalogue) | C | 001-046; 143-144, 265-266, 387-388, 581-582, 671-672, 753-754; 947-1000 | `books/C-front-back.md` |
| S01-S25 | G | 041-165 | `books/G-S.md` |
| V01-V25 | G | 166-290 | `books/G-V.md` |
| L01-L20 | G | 291-390 | `books/G-L1.md` |
| L21-L40 | G | 391-490 | `books/G-L2.md` |
| R01-R30 | G | 491-640 | `books/G-R.md` |
| M01-M25 | G | 641-765 | `books/G-M.md` |
| T01-T18 | G | 766-855 | `books/G-T1.md` |
| T19-T35 | G | 856-940 | `books/G-T2.md` |
| Front matter, the 36 build steps, back matter | G | 001-040; 941-976; 977-1000 | `books/G-front-back.md` |

Set C is `docs/books/claude/` (Product and Engineering books). Set G is `docs/books/gpt/` (Mission and Engineering books).

**Name traps.**
- A file name starting `G-` is a set G map. Set C features G01-G24 are in `C-G1.md` and `C-G2.md`.
- The guide calls set C "ED03" and set G "V3". Their page numbers matched on the 2 pages the critic sampled (CRITIC spot check 22).
- "D15" and "D16" are CLAUDE.md Diamond Rules 15-16 (simplicity). They are also set C features D15 and D16, and second-edition features in "carried from the second edition". Read the context.
- Conflict IDs inside maps are local and collide: `core.md` and `design-compose.md` both use C1-C43, `first-build-audit.md` C1-C27, `phases-P041-P060.md` K1-K33, `phase-plan-200.md` PF-1 to PF-22. They are not `plan/conflicts.md` IDs (C-001 onward). (CRITIC N6 item 9)

## CLAUDE.md versions the maps read

CLAUDE.md grew while the maps were being written. A map that read an older version misses the later rules. So its "conflict with CLAUDE.md" list is incomplete, and some questions it calls open are already decided.

| Commit | Time (UTC) | Lines | What it added |
|---|---|---|---|
| 2df4046 | 07:04 | 354 | The base when the reading began (set G books and the crosswalk) |
| e2fc0bc | 07:24 | 361 | Hosting: DigitalOcean App Platform and Managed PostgreSQL in Bangalore |
| b9538fb | 07:27 | 376 | Owner preview: screenshots per pocket, a debug APK per phase with demo mode, `PREVIEW.md` |
| e326eea | 07:30 | 418 | Progress percent, the ledger `plan/progress.csv`, anti-hallucination checks |
| 0762099 | 07:35 | 435 | Suppliers: LiveKit for live rooms, a Mux vs Cloudflare Stream bake-off, Media3, where keys live; "bytes go straight to the supplier" |
| 9a21c64 | 08:07 | 448 | Mux decided (Cloudflare Stream as backup, a confirmation test in the first video pocket), DRM on paid content, Reels-style preload with `DefaultPreloadManager`, `FLAG_SECURE` on paid screens |
| f8c9217 | 08:11 | 485 | Diamond Rules 15-16: simplicity first, simplify pass, strict types, discriminated unions, lint is the law |
| b64b402 | 09:12 | 485 | Skills load from `.claude/skills/`; default exports allowed for Next.js `page.tsx` and `layout.tsx` |

Sources: CRITIC N2 and `git log -- CLAUDE.md`.

## Guide maps (`guide/`)

| Map | Lines | Covers | Sources read | CLAUDE.md read |
|---|---|---|---|---|
| `guide/core.md` | 850 | Guide Parts 1-7 (GUIDE.md L1-835) and Appendices A-B (L19596-19619): rules, product, architecture, Part 4 platform facts, D-122 to D-153, V-01 to V-53, Part 7 method, conflicts (section 8, L783) | GUIDE.md L1-835 and L19596-19619; DIAMOND-RULES.md; golden-rules.md; try/VISIT-LIST.md; try/ARCHITECTURE-VERDICT.md (differences only); the first build's register, D-122 to D-153 only; a container probe | 354 lines (its L5) |
| `guide/design-compose.md` | 676 | Part 8, Galaxy Glass (GUIDE.md L836-1082), read for Jetpack Compose: 10 directions, 16 colours, 36 interactions, 36 Muse components, the recipe, where glass is allowed, anti-patterns, conflicts (section 11, L616) | GUIDE.md L836-1082; GALAXY-GLASS.md; DESIGN.md; skills/tribe-design/SKILL.md; research/ui-inspiration-2026-12.md and its 7 images; phases/P006.md section 2; contrast computed in code | 354 lines (its L6) |
| `guide/phase-plan-200.md` | 403 | Part 9 (GUIDE.md L1083-1206, the same as ROADMAP-100.md): the 200 phases (section 1), owners of the 19 metrics (section 2), wave gates (section 3), disagreements (section 4) | Part 9; ROADMAP-100.md; lines 1-15 of every phase file plus fields read by script; docs/books/README.md; CROSSWALK.md L1-25 and L226-249; V3-index.json; ED03-index.json; ED03_ENGINEERING.txt (two ranges); benchmarks/; HANDOFF.md; plan/02-decision-register.md L1-38; plan/conflicts.md | 354 lines, then the diff up to 435 (its L4) |
| `guide/phases-P001-P020.md` | 1,166 | Part 10, P001-P020: W0 (P001-P006), W1 (P007-P019, gate P019), P020. 598 pockets. Summary L1114 | phases/P001.md-P020.md in full; GUIDE.md Part 4 (L434-511) and Part 7 (L761-835) | 354 lines (its L4) |
| `guide/phases-P021-P040.md` | 1,230 | P021-P040: W2 to its gate P029, W3 (P030-P037, gate P037), P038-P040. 676 pockets. Summary L1173 | phases/P021.md-P040.md in full; Parts 4 and 7 | 435 lines (its L4) |
| `guide/phases-P041-P060.md` | 649 | P041-P060: W4 to its gate P046, W5 (P047-P057, gate P057), P058-P060. 780 pockets. Summary L572 | phases/P041.md-P060.md in full; Parts 4 and 7 | 485 lines, before b64b402 |
| `guide/phases-P061-P080.md` | 754 | P061-P080: W6 to its gate P066, W7 (P067-P076, gate P076), P077-P080. 728 pockets. Summary L685 | phases/P061.md-P080.md in full; Parts 4 and 7 | 485 lines, before b64b402 |
| `guide/phases-P081-P100.md` | 386 | P081-P100: W8 to its gate P086, W9 (P087-P099, gate P099), launch P100. 546 pockets. Summary L323 | phases/P081.md-P100.md in full; Parts 4 and 7. No repository code | 485 lines, before b64b402 |
| `guide/first-build-audit.md` | 443 | The first build's engine (guide phases P001-P007, Emergent pod, 7 Dec): inventory, fit with CLAUDE.md sections 4-5, Emergent-only parts, the tests-first gate, P007 state, adopt / keep / retire advice (section 7, L346), risks (section 8, L389), conflicts (L413) | git log; try/P001-P007 reports; every line of apps/api, apps/worker, apps/issuer, apps/shim, packages/, db/, the Emergent-era scripts/ and tests; docs/decisions; HANDOVER-T21-P4c.md | 485 lines (HEAD 839bc28) |
| `guide/legacy-lessons.md` | 448 | The old Emergent app (Tribe 1-21) and its reports: what each folder is, reusable assets (words, rules, numbers), lessons, never touch (section 4, L418), references that break on the move (section 5, L434) | backend/, frontend/, root mobile/ (first build P006-P007), legacy/mobile/ (Tribe 1-21), test_reports/, e1_test_reports/, .emergent/; memory/PRD.md; overview-legacy-2026-12-07.md; memory/product/HANDOFF.md; git log | 485 lines (its L5) |
| `guide/CRITIC.md` | 195 | Not a map. Checks the ten guide maps: versions (N2, L14), coverage (N3), stale claims (N4, L36), 58 spot checks, contradictions (N6, L71), what no map covers (N7, L99), late notes (N8, L118), verdicts (FINAL, L151) | The ten guide maps, the guide, code and git history at dc64176 (09:42 UTC) | 485 lines |

Coverage (CRITIC FINAL 1): every guide part and all 100 phases are covered, once each. D-122 to D-153 and V-01 to V-53 are all in `core.md`. The gaps are in the CLAUDE.md rules each map knew.

### Known errors and stale claims (guide maps)

Each item says what the map says, what is true now, and where the correction comes from.

#### `guide/core.md`
- Says the container has no Android SDK or adb, so no Android build can run (L189, L487, L553). Now `scripts/p001/android-sdk.sh` installs command-line tools 24.0 and platform-tools 37.0.3. A Kotlin Multiplatform spike built a debug APK and an R8 release APK here (D-161, D-162, `evidence/P001-A.I/`). Only "no `/dev/kvm`, so no emulator" still holds. The container keeps nothing, so re-run the script in a new session (D-157). (CRITIC N4, spot check 25)
- Says memory is unlimited and the machine has about 16 GB (L188, L487, L535). Wrong: the process's cgroup v1 memory limit is 13.35 GiB; 15.71 GiB is the machine's RAM. "No CPU quota" is right. (D-157; CRITIC spot check 24, N6 item 5)
- Says `gate.config.json` is at phase P007, base f31d811 (L183, L480). Now it is phase P001-A, base a627e97, since commit 839bc28, and `apps/android/` is a production path (D-163). `first-build-audit.md` has the current state. (CRITIC N4, N6 item 6)
- Shows hosting (V-05), the database vendor (V-06), video (V-08), LiveKit (V-09) and D-136/D-137 as open (section 6). CLAUDE.md section 3 now decides them: DigitalOcean App Platform and DigitalOcean Managed PostgreSQL in Bangalore; Mux, with Cloudflare Stream as the backup behind the same adapter; LiveKit Cloud in the India region. (CRITIC N6 item 8)
- Section 1.3, "every difference from CLAUDE.md section 1", cannot list Diamond Rules 15-16. The map also has nothing on the owner preview, the progress ledger, DRM, `FLAG_SECURE` or `DefaultPreloadManager`. (CRITIC N2)
- Cites `reference-glue/` files as guide paths (L47, L48, L51, L151, L564) and never says the folder is absent. The guide zip was never committed (`.gitignore:68`). Use `scripts/gate.mjs`, `scripts/redlog.mjs`, `scripts/pg-bootstrap.sh` and `apps/shim/server.py` (byte-identical to `backend/server.py`). (CRITIC N8 late note L3, N7 item 3)
- Warns that the guide's ED03 and V3 page numbers may not match the PDFs. Not borne out on the 2 pages sampled, but not proven for every page. (CRITIC spot check 22)
- Did not read `memory/product/try/README.md` or `memory/product/TRIBE-BUILD-GUIDE/START-HERE.md`. (CRITIC N7 items 2-3)
- Confirmed by the critic: D-127 says 3,302 pockets, but the phase files hold 3,328 (spot check 9); the guide's D-122 to D-152 match the first build's register byte for byte (10); the tag `legacy/tribe-21-final` is absent (14); also spot checks 26, 31, 37, 52.

#### `guide/design-compose.md`
- Read the 354-line CLAUDE.md. It misses DRM on paid content, `FLAG_SECURE` on paid screens and Diamond Rules 15-16. Its two "DRM" lines (L382, L627) are about video drawn on a SurfaceView under blur, not the paid-content rule. It names `DefaultPreloadManager` and Roborazzi/Paparazzi from its own knowledge; CLAUDE.md sections 3 and 9 now require them. (CRITIC N2)
- Its conflict IDs C1-C43 repeat `core.md`'s C1-C43. (CRITIC N6 item 9)
- Confirmed by the critic: white text on accent.primary #59BEFD is 2.06:1 (spot check 15). The owner's palette image reads #628DEC and #4854B7, where GUIDE.md L907 has #6280EC and #485487 (16). `ui-references/` does not exist; the images are in `memory/product/research/sources/ui-inspiration-2026-12/` (32). Also the 350 KB budget and spring damping 18-22 (38), and every contrast figure (51).

#### `guide/phase-plan-200.md`
- Says the V3 Step 06 product switches are "implemented as an extension folded into P028" (L47). Overstated: P028's pockets A-Z build only G23 `release_checks`. The switch is only the extension line (P028.md L19) and the Z line "Switch-off and rollback rehearsal". One decision is needed: which pocket builds `feature_decision` before the P029 drill. (CRITIC spot check 55, N6 item 2) Set C has the same gap: G19 switches come in week 8, after gates that rely on them (`books/C-front-back.md` L1715, L1750).
- Counts 3,328 + 400 = 3,728 pockets. The ledger `plan/progress.csv` now has 3,730 rows, because P001-A gained P001-A.S4 and P001-A.PROG (D-155). Only the script's count is used (CLAUDE.md section 9). (CRITIC N6 item 4)
- Plans a "Mux vs Cloudflare Stream bake-off" (L13, L14, L115, L121, L302), the 435-line wording. Now Mux is decided and Cloudflare Stream is the backup. The first video pocket runs a confirmation test, and Mux stays unless it loses on measured numbers (CLAUDE.md section 3). The map puts that test at P013-A pocket B [inferred]; `phases-P001-P020.md` has no such pocket. Pick one place. (CRITIC N6 item 11)
- Misses Diamond Rules 15-16 and `FLAG_SECURE` (0 mentions each). (CRITIC N2)
- Right where other maps are wrong: gate drill 4 in P066, P076 and P086 is mis-split, not empty (spot check 21, N6 item 1). It also gives metric 19 owners: P041, P043, P067, P073, P100, with gate P046 (N6 item 3).
- Confirmed by the critic: Part 9 equals ROADMAP-100.md except the title (spot check 11); 30 of the 180 V3 units are named in no phase file (12); gate sentences are cut off in P037, P046, P057, P076 and P086 (13); the ED03 week counts (36); W0 has no gate phase (56).

#### `guide/phases-P001-P020.md`
- P001's goal says "GitHub Actions CI (CLAUDE.md 0, 3)" (L45, L120). The 354-line CLAUDE.md said no such thing; it was the reader's inference. Today only CLAUDE.md section 9 (L449) names a GitHub Actions workflow, for the debug APK per phase. (CRITIC spot check 57)
- P001-R keeps "managed PostgreSQL with RLS, Mumbai region" (L61; also L35). Now it is DigitalOcean Managed PostgreSQL in Bangalore (CLAUDE.md L245). (CRITIC N8 late note L2)
- Treats content protection as open: "AES-128 HLS ... or DRM for paid episodes" (L879). Now decided: DRM on paid content through Mux, signed links without DRM for free episodes, `FLAG_SECURE` on paid screens (CLAUDE.md section 3). (CRITIC N8 late note L6)
- P013 (B04 uploads, the first video phase) has no Mux confirmation test. CLAUDE.md section 3 puts one in the first video pocket. (CRITIC N6 item 11)
- P017 (B09) keeps "zero video requests before a tap" as an open conflict. CLAUDE.md section 3 now orders Reels-style preloading of neighbours with `DefaultPreloadManager`, paused under heavy CPU or storage load. (CRITIC spot check 20)
- Nothing on the owner preview (`PREVIEW.md`, demo mode), although P006 builds the app shell; nothing on the progress ledger. (CRITIC N8 late note L6)
- The P001 numbers (16 cores, 8 GiB, 9.8 GB `/app`, 29 ms test-database clones) are the guide's Emergent-pod numbers. This container measured differently (C-004, D-157). The map itself flags the guide's "16 cores" against its 4-CPU quota. (CRITIC spot check 58)
- Right: L1164 is the only map line that says `reference-glue/` does not exist (N8 late note L3). `benchmarks/run_android.sh` is a planned file that CLAUDE.md L192 asks for, not an invented one (late note L4).
- Confirmed by the critic: seven test-9 migrations backfill data inside the migration (spot check 28); guide P006 has no `baselineprofile` or `macrobenchmark` modules (43).

#### `guide/phases-P021-P040.md`
- Read the 435-line CLAUDE.md. P022 (C06 locked media), P033 (D04 lessons) and P035 (B06 long video) carry no DRM or `FLAG_SECURE` note, and no entry names `DefaultPreloadManager`. Apply CLAUDE.md section 3 there. (CRITIC N2, N8 late note L6)
- No simplify pass (CLAUDE.md section 4 step 6; D15, D16). (CRITIC N2)
- Leaves out 6 Galaxy Glass element names that the phase files list: P021 Magnetic and "solid glass at 92% or more for money" (the 92% rule is in `design-compose.md` section 8); P024 "creator-insight look"; P027 "glass cover sheet"; P036 Skeleton and "Click-through tour". Read the phase file's "Lucid UI (Galaxy Glass) elements" line. (CRITIC spot check 42)
- Right: the product switches folded into P028 have no pocket, so the P029 switch drill has nothing to drill (spot check 55, N6 item 2).
- Confirmed by the critic: G09 in P030 needs comments that F08 builds in P074 (spot check 19); 18 "once G16 exists" hedges are stale, because G16 is P008 (29); only P038 names a race barrier (44); the P021 Play Billing, P023 Apple/RevenueCat and P025 Cashfree page citations (54).

#### `guide/phases-P041-P060.md`
- Says no metric has an owner and metric 19 (live join time and delay) is never measured for live rooms (L599). True of the guide text, but `phase-plan-200.md` section 2 assigns owners: P041, P043, P067, P073, P100, gate P046. Point there. (CRITIC N6 item 3)
- Flags truncated endpoint names (L593). Most are whole in the set C endpoint index, p983-990, mapped in `books/C-front-back.md` L1249; a few are clipped in the PDF itself. (CRITIC N7 item 1)
- Uses its own conflict IDs K1-K33. (CRITIC N6 item 9)
- Written before b64b402 (`.claude/skills`, the default-export exception). (CRITIC N2)
- Confirmed by the critic: LiveKit v1.13.11 accepts tokens about 60 s past expiry (spot check 39); the build-or-adopt names (46).

#### `guide/phases-P061-P080.md`
- Says gate drill 4 is empty in both P066 and P076 (L698). Wrong: all four drills are there, but mis-split (set G Engineering p982 has four). P066 puts drills 2 and 3 in pocket G and drill 4 in H, so pocket I is empty. P076 pocket F holds two drills. (CRITIC spot check 21, N6 item 1)
- States as fact that pgBackRest cannot run on DigitalOcean Managed PostgreSQL (L668, L705). Not verified. Check the provider's documentation first (CLAUDE.md section 9 check 6). `phases-P081-P100.md` marks the same point "not verified". (CRITIC spot check 27, N6 item 7)
- Says every switch drill needs G19 (P083) (L701) and ignores P028. (CRITIC N6 item 2)
- Lists metric 19 ownership as open (L704). `phase-plan-200.md` section 2 assigns owners. (CRITIC N6 item 3)
- Flags truncated endpoints (L702). See the set C endpoint index (`books/C-front-back.md` L1249). (CRITIC N7 item 1)
- Confirmed by the critic: P072 test 7 accepts a double charge (two captures, one refunded later), against metric 18 "zero double charges" (spot check 17). `GET /v1/clubs/{id}` (F01, P068) clashes with `GET /v1/clubs/{handle}` (F03, P070); the clash is in the book's own endpoint index, so it needs a routing decision (35). 13 decisions are given only as "*see page*" (45).

#### `guide/phases-P081-P100.md`
- Says drill I (V3 drill 4) is empty in P086 and the book page must be re-read (L130), and "drills: 4 named, 1 empty" (L127). Wrong: pocket I is empty, but all four drills are present. P086 pocket F holds two ("Rehearse future pricing offline", "Use a table ..."). (CRITIC spot check 21, N6 item 1)
- Product switches are modelled twice: P028 `feature_decision` and P083 `feature_flags` (L336). One decision is needed. (CRITIC N6 item 2)
- Leaves out the Galaxy Glass element "Like->save" in P088. (CRITIC spot check 42)
- Flags truncated endpoints (L342). See the set C endpoint index (`books/C-front-back.md` L1249). (CRITIC N7 item 1)
- Written before b64b402. It read no repository code (its header). (CRITIC N2)
- Confirmed by the critic: P100 pockets K and N assume Emergent's Publish flow and Supabase Mumbai (spot check 18); CLAUDE.md section 3 (DigitalOcean, Bangalore) and section 8 (publishing is owner-only) win. P099 asks a misspelt search to rank the exact handle first (30).

#### `guide/first-build-audit.md`
- Says `make verify` "is not runnable here as written" [inferred] (L393) and labels the failing harness tests inferred. Measured logs exist: D-160 (45 tests: 39 pass, 6 fail) and `evidence/P001-A.PROG/suite-after-harness.log` (76 tests: 70 pass, 6 fail, after dc64176). (CRITIC N4, N6 item 10) Newer, after the critic: the P001-A.B baseline ran `make verify` step by step on a clean checkout of dc64176 (`evidence/P001-A.B/baseline/verify-steps.md`). 12 of 17 steps fail, 4 pass, and `testdb` was not run (it needs root). Its harness layer has 76 tests: 71 pass, 5 fail.
- Its inventory leaves out `apps/web` (one README: "deferred placeholder, D-126"). (CRITIC N7 item 15)
- Reads `scripts/gate.mjs`, `scripts/redlog.mjs`, `scripts/pg-bootstrap.sh` and `apps/shim/server.py` without saying they stand in for the guide's missing `reference-glue/`. (CRITIC N8 late note L3)
- Current on `gate.config.json`: phase P001-A, base a627e97 (CRITIC N6 item 6). Conflict C-006 in `plan/conflicts.md` waits on its section 7 advice.
- Confirmed by the critic: spot checks 1-4 (the shim's test flags, the test-only exit in the outbox worker, the `x-probe-actor` budget key, key reuse in auth), 23 (`apps/shim/server.py` equals `backend/server.py`), 34 (about 50 `as` casts and 8 non-null `!`), 47, 48 and 49.

#### `guide/legacy-lessons.md`
- Says two tests are "already broken in this clone (before any move)" (L441). Incomplete: six inherited tests fail (D-160; `evidence/P001-A.PROG/suite-after-harness.log`): `mobile-lint.test.mjs:12` (E/G/O), `mobile-switch.test.mjs:10` (A, tag missing), `mobile-switch.test.mjs:37` (D, package.json), `p007-contract.test.mjs` (D, A02 endpoints), `p007-issuer.test.mjs:9` (no `mobile/.env`), `planted.test.mjs` (X). The newest clean-checkout run, made after the critic, shows 5 harness failures (`evidence/P001-A.B/baseline/13-test-harness.log`). (CRITIC N4, spot check 8)
- Cites that log at :55 and :64 for the missing `mobile/.env` (L307, L441). Stale since dc64176: the lines are now L63 and L70. L22-23 (the tag error) still hold. (CRITIC spot check 8)
- Cites [HANDOFF:57] and [HANDOFF:94] (L55). The facts are right, but they sit at `memory/product/HANDOFF.md` L58 and L127. (CRITIC spot check 33)
- Contradicts itself on `.emergent/`. L443 says nothing references it; L446 says `scripts/secret-scan.sh:17,27` and `.gitignore:89,96-98` do. L446 is right. (CRITIC N8 late note L1)
- Its list of references that break when the folders move (L299-314, L437) is not yet in `plan/conflicts.md`. Neither are the folders step 4 does not name: `e1_test_reports/`, `legacy/mobile/`, `.emergent/` (L324). (CRITIC N8 late note L5)
- Its paths `backend/`, `frontend/`, `mobile/` and `test_reports/` are at the repository root today. Pocket P001-A.S4 (CLAUDE.md section 10 step 4, D-160) will move them into `legacy/emergent-v1/`. They had not moved at e593e1f.
- Confirmed by the critic: spot checks 5 (a test pins the Emergent package ID), 6 (the secret scan skips backend, frontend and mobile), 7 (planted fake tokens in a test_reports script), 41 (the section 5 references), 50 (font sizes; no licence file beside the fonts) and 53 (the package name is owner-only).

#### `guide/CRITIC.md`
- It checks the ten guide maps only. The 19 book maps have no critic yet.
- Its facts are as of dc64176 (09:42 UTC). Since then (8e306a0 to e593e1f), P001-A.B added `evidence/P001-A.B/` (a step-by-step `make verify` baseline) and `plan/repo-map.md`. CLAUDE.md, the decision register, `plan/conflicts.md` and `gate.config.json` have not changed since. Use the newest logs.
- N2 gives `design-compose.md`'s CLAUDE.md line as L7; it is L6.
- N7 item 1 says no map covers the set C back matter, p976-993. That is true of the guide maps only. `books/C-front-back.md` maps the data catalogue (L1065), the endpoint index (L1249) and the event catalogue (L1368).
- Where to find things: spot checks 1-27 are in N5 (L42). Checks 28-42 are printed under the N6 heading, after its item 11 (from L83). Checks 43-58 and late notes L1-L6 are in N8 (L118 and L137).

## Book maps (`books/`)

Every book map read every page of its range in both books of its set with `pdftotext` (some in `-layout` mode for tables):
- set C maps: `docs/books/claude/TRY_01_Product_V3.pdf` and `docs/books/claude/TRY_02_Engineering_V3.pdf`;
- set G maps: `docs/books/gpt/TRY_01_Mission_Focused_V3.pdf` and `docs/books/gpt/TRY_02_Engineering_Focused_V3.pdf`.

The digests in `memory/product/try/digest/` were not used as a source; each map compared two units, features or steps with the PDF (the "digest check"). `C-D2.md`, `C-E.md`, `C-F.md`, `C-G1.md` and `C-G2.md` took their feature lists from `digest/ED03-index.json`; `G-L2.md` and `G-T2.md` checked theirs against `digest/V3-index.json`. All confirmed titles and pages in the PDFs. Except `G-front-back.md`, each header has a "Stack reading" or "Stack translation" line: the books' React Native, Expo and Emergent details are translated into the CLAUDE.md stack (D14, section 3).

Book map headers do not name a CLAUDE.md version. The last column is inferred. It comes from the CLAUDE.md text each map quotes, checked with `git show <commit>:CLAUDE.md`, and from the time the file was last written.

| Map | Lines | Covers | Digest check | Written (UTC) | CLAUDE.md read (inferred) | CLAUDE.md conflicts at |
|---|---|---|---|---|---|---|
| `books/C-A.md` | 256 | Set C A01-A12, p047-142 (and the Part A opening p045-046) | A01, A07 | 07:47 | Early (354-435): quotes nothing added after 354 lines | L218 |
| `books/C-B.md` | 480 | Set C B01-B15, p145-264 | B13, B15 | 08:01 | 354-418: quotes "straight to private storage", replaced in 0762099 | L286 |
| `books/C-C.md` | 543 | Set C C01-C15, p267-386 | C01, C10 | 08:15 | 435: quotes "Live rooms (live classes and members' live): LiveKit" (L104), added in 0762099; no rule from 9a21c64 or f8c9217 | L313 |
| `books/C-D1.md` | 304 | Set C D01-D12, p389-484 | D01, D07 | 08:23 | 361-418: cites the `.do/app.yaml` hosting, but calls LiveKit an extra service | L237 |
| `books/C-D2.md` | 532 | Set C D13-D24, p485-580 | D15, D22 | 08:45 | 485: its CLAUDE.md line numbers match f8c9217 | L284 |
| `books/C-E.md` | 235 | Set C E01-E11, p583-670 | E01, E05 | 08:45 | 485: Mux decided, DRM, `FLAG_SECURE`, `DefaultPreloadManager`, D15/D16 | L196 |
| `books/C-F.md` | 283 | Set C F01-F10, p673-752 | F01, F08 | 09:04 | 485: Mux decided, DRM, `FLAG_SECURE`, D15 | L206 |
| `books/C-G1.md` | 515 | Set C G01-G12, p755-850 | G02, G09 | 09:18 | 485: DigitalOcean, DRM through Mux, D15 | L394 |
| `books/C-G2.md` | 382 | Set C G13-G24, p851-946 | G13, G23 | 09:36 | 485: DigitalOcean, Roborazzi/Paparazzi, LiveKit, D15/D16 | L230 |
| `books/C-front-back.md` | 1,760 | Set C front matter p001-046, the six part openings, back matter p947-1000, both books | A02, F09 (no digest exists for these pages) | 09:46 | 485: Mux, LiveKit Cloud India, DRM, `FLAG_SECURE`, D15/D16 | L1647 |
| `books/G-S.md` | 916 | Set G S01-S25, p041-165 | S01, S13 | 07:58 | Early (354-435): quotes nothing added after 354 lines | L724 |
| `books/G-V.md` | 452 | Set G V01-V25, p166-290 | V01, V15 | 07:48 | 354-418: quotes "Live rooms: a provider behind one adapter" | L421 |
| `books/G-L1.md` | 471 | Set G L01-L20, p291-390 | L06, L17 | 08:21 | Mixed: unit entries quote 354-418 text; the summary cites D15/D16 (485) | L373 |
| `books/G-L2.md` | 378 | Set G L21-L40, p391-490 | L29, L38 | 08:19 | 435: cites "a Mux vs Cloudflare Stream bake-off" | L347 |
| `books/G-R.md` | 901 | Set G R01-R30, p491-640 | R14, R30 | 08:52 | 485 (Mux decided, DRM, `FLAG_SECURE`, D15/D16); one entry is older (R23) | L815 |
| `books/G-M.md` | 665 | Set G M01-M25, p641-765 | M07, M20 | 08:48 | 485: Mux decided, `FLAG_SECURE`, D15 | L630 |
| `books/G-T1.md` | 477 | Set G T01-T18, p766-855 | T05, T11 | 09:06 | 485: D15/D16 | L446 |
| `books/G-T2.md` | 495 | Set G T19-T35, p856-940 | T20, T25 | 09:23 | 485: DigitalOcean, D15 | L454 |
| `books/G-front-back.md` | 809 | Set G front matter p001-040, the 36 build steps p941-976 (L388), back matter p977-1000, both books | STEP01, STEP22 | 09:23 | 485: Mux decided, `DefaultPreloadManager`, DRM, D15/D16 | L781 |

### What the book maps flag about their sources

**Set C.**
- The five narrative pages of every feature say "Carried from the second edition". So most naming clashes are V2 prose against the V3 Reference page. The maps follow the books' own order of work and start from the Reference (`C-A.md` L207).
- Many sentences are cut off in print. `memory/product/sources/books/ED03_*.txt` has the same cuts, so it cannot restore them (`C-A.md` L236, L249).
- The feature digests match the PDF but hold only 7 of 16 pages per feature. The missing narrative pages carry most React Native assumptions and V2 ideas (`C-A.md` L254-256).
- Engineering prose often names tables and endpoints differently from the Reference page (for example `C-B.md` L400).
- The headers of `C-D2.md`, `C-E.md`, `C-F.md` and `C-G1.md` say the feature list came from `ED03-index.json`, "to be confirmed against the PDFs". Their entries confirm title and pages in both PDFs.

**Set G.**
- Each unit has 5 pages, on the same page numbers in both books.
- The set prints no numbered rule IDs. "Must enforce" lines quote the binding sentences as printed. The only IDs are founder questions, such as R01.1 to R01.5 (`G-M.md` L11, `G-R.md` L17).
- The unit digests match the body text, but drop the "STEP nn / page" footer and some OPEN LINKS labels (`G-V.md` L451, `G-T2.md` L495). Take step numbers and links from the PDF.

### Known errors, stale claims and own flags (book maps)

No critic has checked these maps. The items below are the stale CLAUDE.md readings found while writing this index, each checked against the CLAUDE.md commit named, plus what each map flags about itself.

#### `books/C-A.md`
- Read an early CLAUDE.md. Its D1 tool list (Keycloak, Open Policy Agent, OpenSearch, Firebase Admin, i18next, Expo SQLite) predates Diamond Rules 15-16. Weigh each tool under D15/D16 too: every layer, module or wrapper now needs two real users or a measured reason (CLAUDE.md L112, since f8c9217).
- Own flags: 16 sentences cut off in print (L236). The DECISION boxes in A03, A05 and A08 name the deferred tool and list the chosen local approach as the "Alternative" (L235).

#### `books/C-B.md`
- Quotes the old media rule, "bytes go from the phone straight to private storage" (L73). Now: "Bytes go from the phone straight to the supplier with direct, resumable uploads" (CLAUDE.md section 3, since 0762099), and the supplier is Mux (9a21c64). Re-check the B04 tusd gateway choice against that.
- Lists Mux and Cloudflare Stream only as paid services that need the owner (L311-312). Now Mux is the decided supplier and Cloudflare Stream the backup. The owner still signs up and pays.
- Sets B09 "zero requests before a tap" and B05 "at most one small adjacent preload" against metrics 3, 4 and 12. CLAUDE.md section 3 (9a21c64) now orders Reels-style preloading of neighbours with `DefaultPreloadManager`. Record the limits for limited-data mode and locked paid items; `C-E.md` L120 shows one reading.
- Its extra services (Temporal, tusd, ClamAV, Shaka Packager, ClickHouse) are weighed under D1 only, not D15/D16.

#### `books/C-C.md`
- C06 (locked media) does not cite CLAUDE.md's DRM rule for paid content (9a21c64). It does suggest `FLAG_SECURE` as its own reading (L103).
- Its "build or buy" item (L363) weighs only "use the world's best existing service". D15, "every abstraction must earn its place", now applies too.
- Here "D15" and "D16" are second-edition feature numbers (L156, L172), not Diamond Rules.

#### `books/C-D1.md`
- Lists "a LiveKit SFU server, hosting extra" as a service outside the fixed stack (L243; also L185). Now CLAUDE.md section 3 (0762099) names LiveKit for live rooms: start on LiveKit Cloud in the India region, with the LiveKit Android SDK in Kotlin. LiveKit Egress and Amazon IVS or MediaMTX for large broadcasts (D11) still need D1 evidence.

#### `books/C-D2.md`, `books/C-E.md`, `books/C-G1.md`, `books/C-G2.md`
- Read the 485-line CLAUDE.md. No stale reading found. Their headers' "to be confirmed against the PDFs" is answered in each entry.

#### `books/C-F.md`
- Read the 485-line CLAUDE.md. Own flag: `ED03-index.json` cuts the F10 title short. The PDF title is "Fan club insight: joins, churn and earnings" (L157).

#### `books/C-front-back.md`
- Read the 485-line CLAUDE.md. Own flags about the books: Engineering p043 cites D07 at "pages 483 to 490", but D07 is p437-444 (L1711). Engineering p006 promises "Six truths" but prints four (L1712). G19 switches come in week 8, after the week 5 and week 7 gates that rely on them (L1715, L1750). Digests split wrapped cells, and `ED03-index.json` fields are column-interleaved (L1759).
- It maps the set C data catalogue (L1065), endpoint index (L1249) and event catalogue (L1368), which CRITIC N7 item 1 says no guide map covers.

#### `books/G-S.md`
- Read an early CLAUDE.md. Its D1 list (item 16, L783) predates Diamond Rules 15-16.
- Says "Kotlin and TypeScript cannot share code", so the shared part is the contract and the logic stays on the server (L56, L787). `G-L1.md` L377 offers another option: one Kotlin Multiplatform implementation also compiled for web, if D15/D16 justify it. Both are the readers' own reasoning. Decide once and record it in the decision register.

#### `books/G-V.md`
- Quotes "Live rooms: a provider behind one adapter" (L57, L425) and "bytes go from the phone straight to private storage" (L249). Now CLAUDE.md section 3 names LiveKit for live rooms (0762099) and sends uploads straight to the supplier, Mux (0762099, 9a21c64).
- Own flags: V13-V25 use a dense page layout (its header). Several numbers are synthetic lab figures or invented terms, not facts (L444).

#### `books/G-L1.md`
- Unit entries quote "resumable upload straight to private storage, per CLAUDE.md section 3" (L155). Now uploads go straight to the supplier (0762099). The summary cites D15/D16 (L377), so the reader saw the newer file only at the end.

#### `books/G-L2.md`
- Cites "a Mux vs Cloudflare Stream bake-off" (L122, L353). Now Mux is decided, Cloudflare Stream is the backup, and the first video pocket runs a confirmation test (9a21c64).

#### `books/G-R.md`
- The R23 entry (L617) treats Mux and Cloudflare Stream as alternatives to choose under D1. Its own summary (item 7, L827) and CLAUDE.md section 3 say Mux is decided and Cloudflare Stream is the backup.

#### `books/G-M.md`, `books/G-T1.md`, `books/G-T2.md`
- Read the 485-line CLAUDE.md. No stale reading found.

#### `books/G-front-back.md`
- Read the 485-line CLAUDE.md. Own flag: the digests and the index drop two of the three unit links per step and carry a "p{n}" header. Take links from the PDF (L802).

## Not covered by any map

From CRITIC N7 (L99). Read these at the source when a pocket needs them.
- `memory/product/try/README.md`: an older order of authority, the books' totals and a session checklist. CLAUDE.md supersedes it. (N7 item 2)
- `memory/product/TRIBE-BUILD-GUIDE/START-HERE.md`. Its step 1, "unzip TRIBE-BUILD-GUIDE.zip", cannot be done: no zip was ever committed (`.gitignore:68`). N7 item 3 lists the in-repo copies of the zip's folders.
- `memory/product/try/tools/` (the generators of ROADMAP-100 and the phase files; the likely cause of cut titles and mis-split drills [inferred]).
- Most of `memory/product/plan/`, `memory/product/skills/` (only tribe-design was read), most of `memory/product/research/`, and `memory/web/`.
- `.claude/skills/` (the owner's 9 skills, which now load automatically), the 12 legacy documents under `docs/` (approvals, events, ops, policy, storage) and `docs/evidence/`.
- A tracked root `.gitconfig` with a personal name and email (values not printed). The repository is public, so this needs an owner decision.
- This session's own files: D-154 to D-163 (only D-155 is cited, by `phase-plan-200.md`), `plan/progress.csv`, `PROGRESS.md`, `HANDOFF.md`, `BLOCKERS.md`, `OWNER-ACTIONS.md`, `reports/`, `specs/` and `evidence/`. No map was reconciled with D-157, D-160, D-161, D-162 or D-163.

## How to use

**Order of truth (CLAUDE.md section 0).** When two sources disagree, the higher one wins:
1. The owner's Diamond Rules and the owner's own messages. CLAUDE.md is the owner-approved master prompt.
2. The two V3 book sets: set C (`docs/books/claude/`) and set G (`docs/books/gpt/`). The stack follows CLAUDE.md. The stricter safety or money rule wins.
3. The build guide (`memory/product/TRIBE-BUILD-GUIDE/GUIDE.md` and `phases/`) and `GALAXY-GLASS.md`.
4. The V2 books and older files: reference only.
5. Skills.

The maps are not on this list. A map is a reader's notes. If a map and its source disagree, the source wins. If a map and CLAUDE.md disagree, CLAUDE.md wins.

**A map line is a pointer to the source, not the source.**
- Before you build on a line, open the page or file line it cites: `pdftotext -f N -l M -layout <book> -` for a book, `sed -n` for a file.
- Labels: [guide], [book] and [code] point at a source. [inferred] is the reader's reasoning, not a fact. [probe] was a measurement at that time, and the container has changed since.
- Check every version, price, policy and number at its source (CLAUDE.md section 9 check 6). "Not verified" means not done.
- Check this README's known-errors list for the maps you use.
- Maps describe the repository at the time they were written. For the container, the gate and the tests, the newest decision (D-157 to D-163) and the newest evidence log win.

**Conflicts move into `plan/conflicts.md` only after checking.**
1. Read both sources yourself, at the cited page or line.
2. Check the current CLAUDE.md first. Many "conflicts" in the older maps are already decided: DigitalOcean App Platform in Bangalore, Mux with Cloudflare Stream as backup, LiveKit Cloud in India, DRM and `FLAG_SECURE` on paid screens, `DefaultPreloadManager` preloading, the progress ledger, the owner preview, and D15/D16.
3. Name the winner by the order of truth and say why.
4. Give it the next `C-NNN` number. Never reuse a map's own ID (C1, K1, PF-1).
5. Link the decision (`D-NNN`) in `plan/02-decision-register.md`.

**Read lean, one pocket at a time.**
1. Find the phase entry (`^### PNNN`) in its `guide/phases-*.md` map.
2. Find the set G units and set C features it names, using the tables above. `docs/books/CROSSWALK.md` links the same topic across both sets.
3. Read this README's notes for those maps.
4. Open the exact pages and lines the entries cite. Build from the source.
