# Conflicts between sources

When two sources disagree, the higher one in CLAUDE.md's order of truth wins (section 0):
1. the owner's Diamond Rules and the owner's own messages;
2. the two V3 book sets (stack follows CLAUDE.md; the stricter safety or money rule wins);
3. the build guide and GALAXY-GLASS.md;
4. the V2 books and older files;
5. skills.

Every conflict is written here with the rule that wins and why. Nothing is chosen silently.
The deep-read maps in `plan/maps/` add their own candidates; each one is moved here once it has been checked against the source.

| ID | Sources | What each says | Winner and why | Decision |
|---|---|---|---|---|
| C-001 | Owner's message (8 Dec) vs CLAUDE.md sections 7 and 10 step 5 | Owner: "Sab padho deep me" (read everything deeply). CLAUDE.md: never load a whole book; in the first session read only four files. | The owner (order of truth 1). Done with parallel reader agents that write maps, so the builder's own context stays lean; each pocket still reads only its map entry and its pages. | D-156 |
| C-002 | Guide P001 vs CLAUDE.md section 3 | The guide's P001 is a proof in a fresh Emergent pod: Expo export, the preview URL and its `backend/server.py` shim, Emergent object storage, EAS publishing. CLAUDE.md: Claude Code, native Kotlin, NestJS and PostgreSQL. | CLAUDE.md (order 1 over order 3). P001's pockets are kept but re-aimed: the Expo spike becomes a native Kotlin build spike; preview routing becomes "how a phone reaches the API" (CI and a staging host); Emergent storage becomes the chosen private origin. | P001-A pockets (see `reports/P001-A.md`) |
| C-003 | Guide START-HERE and Part 3 vs CLAUDE.md D14 | Guide: "Build Android first (Expo React Native)". CLAUDE.md: native Kotlin with Jetpack Compose and Media3; no React Native, Flutter or WebView screens. | CLAUDE.md (order 1). The books' behaviour, screens, contracts and tests carry over; their React Native code never does. | CLAUDE.md D14 |
| C-004 | Guide Part 4 vs measurement | Part 4 (lines 440 to 488): aarch64; `nproc` 16; cgroup v2 with a 4-CPU quota; an 8 GiB limit; `/app`, `/root` and `/data/db` persist; `/app` about 9.8 GB; PostgreSQL 15 from apt; no `/dev/kvm`; FFmpeg 5.1.9. Measured on 8 Dec (`evidence/P001-A.A/facts.md`, its Part 4 table): x86_64; `nproc` 4; cgroup hybrid with no CPU quota; a 13.35 GiB memory limit; nothing in the container persists (documented); `/` 270.6 GB; PostgreSQL 16.15 installed; no `/dev/kvm` (the one fact that matches); FFmpeg 6.1.1. | The measurement (Part 4 itself says a new measurement wins). Version 1 of this entry compared the machine's RAM with the guide's limit and missed the cgroup v1 limit; corrected after the independent review. | D-157 |
| C-005 | CLAUDE.md section 10 step order vs CLAUDE.md D8 | Step 4 moves the legacy folders before P001-A starts. D8 needs a full-suite baseline before any change. | D8 (a rule over an ordering). The baseline comes first; the move follows with complete before and after runs. | D-160 |
| C-006 | Guide Appendix B vs CLAUDE.md sections 3 and 10 | Appendix B: the owner chose to build from zero in a new project; this repository stays a working reference. CLAUDE.md (written later, approved by the owner): build in `tribe-2-dec` on branch `tribe`; the old Emergent code is reference only. | CLAUDE.md (newer owner instruction). Open part: whether the first build's TypeScript engine (`apps/`, `packages/`, `db/`, guide phases P001 to P007) is adopted after re-verification or kept as reference while P002 to P007 are rebuilt test-first. Decided after the first-build audit (`plan/maps/guide/first-build-audit.md`). | pending |
