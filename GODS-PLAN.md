# GOD'S PLAN

**The one rulebook for building Tribe · 100 rules · version 5 · 14 Dec 2026**

*Version 3 (11 Dec): the app is dark only (D-218, Rules 7 and 92). Version 4 (13 Dec): Rules 21 and 22 amended by D-226 (caps from `plan/05-builders-all.md`, a cap on every pocket, a budget stop). Version 5 (14 Dec): D-230, the owner's order of 13 Dec (a hard limit of $17,000 and the date 4 Jan 2027), written under Rules 19, 20, 21, 25 and 96 and in the Hinglish summary's promise; the PDF rebuilt.*

**What this is.** Every rule for building Tribe, in one place. The owner's own rules come first (Rules 1 to 18), and nothing below them may weaken them. The other rules say how to build the best platform within $17,000 of model usage, a hard limit (D-230; the first promise was $10,000), with no drop in quality. Decision D-204 puts this plan in force.

**How to use it.** Every session reads this file first. The owner can hold any session to it by rule number.

---

## Malik ke liye saar (Hinglish)

- **Ye kya hai:** Tribe banane ki ek hi rulebook, 100 rules. Aapke Ruby, Diamond aur golden rules sabse upar hain (Rules 1 se 18). Aapke shabd jaise ke taise Annex A mein hain.
- **Vaada (13 Dec, D-230):** 10 Dec 2026 se poori app ka model kharcha $17,000 ki pakki seema ke andar, aur 4 January 2027 tak; normal kaam $15,300 par rukega, $1,700 sirf defects ke liye. Pehle ka vaada: $10,000 (Rule 19). Quality kabhi nahi giregi (Rule 1, Rule 20). Dono takrayein to quality jeetegi, aur aapko number agli report mein mil jayega.
- **Kaise:**
  1. Opus 5.5 "dimaag" hai: plan, crucial code (paisa, sign-in, security) aur har review.
  2. Code ka 28% se 32% Opus 5.5 banata hai (saara crucial code, phir sabse mushkil hissa); baaki Sonnet 5.5 "haath" banata hai, exact task se, tests pehle. Opus upar se plan aur har review bhi karta hai. Sonnet ko har tarah ka kaam pehle trial pass karke milta hai.
  3. Machine ke checks (tests, lint, gate) free hain, isliye wo sabse pehle chalte hain.
  4. Har cheez ka chhota summary (card) hai. Koi agent wahi cheez dobara nahi padhega.
  5. Har unit ka ek hi review round. Crucial code ko phir bhi 3 Opus reviewer padhte hain.
  6. Har unit aur har wave ka budget hai, aur stop switch hai.
  7. Video, live aur payment kiraye pe: Mux, LiveKit, Razorpay.
  8. App ka background hamesha dark rahega (aapka hukm, 12 Dec). Aapki 11 videos ka har element `GALAXY-GLASS.md` ke §12 mein likha hai: kaunsa element, kis screen aur kis component mein (Rule 7).
- **Aap kaise use karein:** har naye session mein ye PDF dein, ya likhein "God's Plan follow karo". Koi rule toot-ta dikhe to rule number bol dein. Roz ke kaam ke liye session ka model Opus 5.5 rakhein.
- **Aapke kaam:** sirf `OWNER-ACTIONS.md` ki ready-to-sign sheets (accounts, payment, phones).
- **Imaandari (13 Dec, D-226):** pehli $10,000 wali table ($8,922 kaam ke liye aur $1,078 bachat) andaaze se bani thi. Ab har pocket ka builder aur kharcha `plan/05-builders-all.md` mein hai. Minimum $11,302, practical $19,662 aur maximum $30,795, jabki $8,997 bacha hai. Har pocket ki apni limit hai. Wave 0 aur wave 1 ke baad asli naap se ye number theek honge. Normal kaam $8,922 ke kharche par rukega. Usse aage paisa lagana aapka faisla hai. Har report mein teen number dikhenge: minimum, practical, maximum.

---

## Words used here

- **Unit:** one feature of the build guide; its 26 lettered steps are its pockets. A two-feature phase holds two units, and a wave gate and the launch phase are units too. A unit's folder is `specs/<phase>-<feature id>/`, for example `specs/P007-A02/`. P001's older folders, one per pocket, stay where they are, and its card lists them.
- **Pocket:** one small change: one behaviour or one engine capability, about 300 changed lines or fewer.
- **Crucial:** touching money, sign-in, permissions, deletion, security, a migration, a shared contract or a supplier adapter; the release gates are crucial too.
- **Head and hands:** Opus 5.5 and Sonnet 5.5 (Rules 29 and 30).
- **Pack:** the small set of text an agent is given to do its job (Rule 42).
- **Card, brief, map, index:** the summaries of Rule 38.
- **Gate:** the automatic checks that must pass before a merge.
- **Slice:** a part of a unit's diff given to reviewers: at most 400 changed production lines, with their tests.
- **Escape:** a defect found later that an earlier check or review should have caught.

---

## Part A · The owner's law (Rules 1 to 18)

**Rule 1 · Quality first.** *(Ruby 1)* When quality meets anything else (speed, credits, this plan's budget, the order of work, a skill's advice), quality wins. Nothing that lowers quality is done, whatever it saves.

**Rule 2 · Sonnet 5.5 only where quality cannot drop.** *(Ruby 2)* This rule holds only inside Rule 1. A kind of work goes to Sonnet 5.5 only after it passes its trial (Rule 33), and goes back to Opus 5.5 at the first miss (Rule 34).

**Rule 3 · Best skills only.** *(Diamond 1, 17)* Use the owner's saved skills whenever a task fits one, and name them in the unit's plan. An outside skill, library or repository is added only with proof that it is the best available: active in the last 6 months, a licence that allows commercial use, open security issues checked, size and speed measured, and at least two alternatives compared. Its code is read before any install step runs, and the choice is recorded.

**Rule 4 · No deadline, no rush.** *(Diamond 2, 3, 12; golden rules)* Time and speed never justify skipping a test, a gate, a review or a measurement. Credits are saved by removing waste (Rule 26), never by hurrying.

**Rule 5 · Only quality counts.** *(Diamond 4)* A pocket is finished when its checks pass with saved evidence, never because time or budget ran out.

**Rule 6 · Better than YouTube, Instagram and OnlyFans on every parameter.** *(Diamond 5, 9, 14, 19)* "Better" means a measured number under the Benchmark Law (Rules 88 to 92). Classplus is a rival on the features Tribe shares with it. A loss is never hidden: it is recorded with its cause and a plan to close it.

**Rule 7 · Lucid, glassy, glossy, galaxy.** *(Diamond 6)* Every screen is built only from Galaxy Glass components and passes the design gate (Rule 92). The background is always dark: one theme, the galaxy behind the glass (Annex A12, D-218). The owner's reference videos of 12 Dec are read element by element in `GALAXY-GLASS.md` §12, which names the screen and the component where each element lives; a screen that has one of those elements builds it as §12 says.

**Rule 8 · 200 phases.** *(Diamond 7)* Each of the guide's 100 phases has a Build half (A: its pockets) and a Prove half (B: the benchmark run, the design gate, an independent review and a device regression run). A B half builds no feature, and none is ever skipped.

**Rule 9 · Small, perfect, isolated pockets.** *(Diamond 8; golden rules)* A pocket is one behaviour or one engine capability, about 300 changed lines or fewer. It works only in its own feature's files, reads other features only through their public API file or the shared contract, and never edits another feature's files.

**Rule 10 · Nothing else is disturbed.** *(Diamond 8)* Every test that passed at the commit a pocket starts from still passes at its commit, compared by name over the full suite. Failures inherited from before are listed by name, each with the pocket that will fix it.

**Rule 11 · Be very sensitive to what exists.** *(Diamond 9, 10; golden rules)* Before touching a unit, read its card, its spec and its tests. Never delete, rewrite or "clean up" working code outside the current pocket. A shared contract changes only in its own pocket, with its own tests and a register entry.

**Rule 12 · Lightest, most efficient, most powerful.** *(Diamond 11)* The size, memory, battery, data and speed budgets of the benchmark table are hard limits, not targets.

**Rule 13 · Never stop.** *(Diamond 13; golden rules)* While an unblocked pocket exists and the session can work, the work goes on. A blocked pocket is marked blocked with exactly what it needs, and the next pocket starts. A check that fails three times stops that pocket, never the whole job. Only the owner's own order pauses the work.

**Rule 14 · Decide everything, never ask.** *(Diamond 13; owner, 9 Dec)* The orchestrator is the CTO: it takes every technical, visual and method decision with deep reasoning and records it (Rule 98). The owner is never asked anything and never waited for. What only the owner can do is prepared as a ready-to-sign sheet (Rule 86) while work continues elsewhere.

**Rule 15 · Native Kotlin, Android first.** *(Diamond 14)* The Android app is native Kotlin with Jetpack Compose and Media3: no React Native, no Flutter, no WebView screens. The order of work is the server and the Android app, then web pages only where a browser is required, then iOS later.

**Rule 16 · Simplicity first.** *(Diamond 15, 16)* Every abstraction needs two real users today or a measured reason in the register; otherwise it is inlined. After the tests pass, a simplify pass cuts branches and lines, aiming for 2 to 4 times fewer, and reports the numbers. Simplicity never removes a test, a safety or money check, accessibility or a designed failure state.

**Rule 17 · Strict types, unions, and lint as law.** *(Diamond 16)* No `any`, no `!!`, no unchecked cast. Every state with variants is a discriminated union, matched exhaustively. Lint runs at every commit, a lint failure blocks the merge, and no rule is switched off inline (D-200).

**Rule 18 · Specs and lean context, always on; worldwide.** *(Diamond 18, 19)* Every unit follows the Spec Kit flow (Part E) and lean context (Part D). They save credits, but a perfect result comes first. Nothing in the design may assume one country where a worldwide audience would need it changed later.

---

## Part B · The budget: $17,000 for the whole build (Rules 19 to 28; D-230)

**Rule 19 · The whole build costs at most $10,000.** *(Owner, the night of 9 Dec 2026)* The count starts on 10 Dec 2026; what was spent before is not counted. The meter is model usage at API list prices, for the orchestrator and every subagent, computed by `scripts/cost-report.py` from the session logs. Suppliers' monthly bills are running costs, not build cost; each is written in `OWNER-ACTIONS.md` before the owner signs up.

*Amended on 13 Dec by D-230 (the owner's order).* The limit is $17,000, a hard limit, and the date is 4 Jan 2027. Ordinary work stops at $15,300; the reserve of Rule 25 is $1,700; at $17,000 every model call stops. Rule 20 allows no overrun: the method changes first, then the order (the first release first, at full quality), and the rest waits for the owner's word.

**Rule 20 · The budget never buys a quality cut.** When the budget collides with a test, check, review or reviewer count that these rules require, the method changes: a smaller pack, fewer turns, better batching, a new tool. If no method fits, quality is kept, the overrun is recorded, and the owner is told the number in the next report.

*Amended on 13 Dec by D-230 (the owner's order).* No overrun is allowed: the method changes first, then the order, as Rule 19's note says.

**Rule 21 · Each wave has a cap.** The caps below add up to $8,922, and $1,078 is held in reserve (Rule 25). Each cap is a count: the wave's units from the roadmap, at the typical targets of Rule 22 ($52 for an ordinary unit, $80 for a unit with crucial pockets, $70 for the wave's gate). Which units have crucial pockets is a first reading of the roadmap's feature names, kept in `plan/crucial-units.csv` (57 of 118) [inferred]. Code re-computes the caps from the units' own plans and from measured costs, once after wave 0 and once after wave 1. The $10,000 total does not move, and the reserve is never moved into a cap. If the re-computed caps pass $8,922, Rule 24 applies before the next wave starts.

*Amended on 13 Dec by D-230.* Ordinary work may spend $15,300, not $8,922, and the reserve is $1,700, not $1,078 (Rule 19's note).

*Amended on 13 Dec by D-226.* Each wave's cap is now its practical sum in `plan/05-builders-all.md` (the "Wave wise" sheet of `plan/05-builders-all.xlsx`), written by `plan/tools/builders-plan.py`. Its bands are corrected from `plan/cost-ledger.csv` after wave 0 and after wave 1. The table below is the first reading of 10 Dec, kept for the record. When a wave passes its cap, no new unit in it starts until three things are done: the reason is recorded, the method is changed where it can be (Rule 20), and the owner has the new minimum, practical and maximum. Ordinary work stops at $8,922 of spend since 10 Dec. The $1,078 above it stays Rule 25's reserve. Before a unit whose cap would cross $8,922, the head stops and reports to the owner.

| Wave | Guide phases | Units: with crucial pockets + ordinary | Cap |
|---|---|---|---|
| 0 · Foundation, and the tools this plan needs | P001 to P006 | 3 + 4, and $410 for the tools, trials and measurements | $858 |
| 1 · Accounts and the first video | P007 to P019 | 8 + 5, and the gate | $970 |
| 2 · The paywall and the ledger | P020 to P029 | 8 + 3, and the gate | $866 |
| 3 · Classes: a recorded course | P030 to P037 | 3 + 8, and the gate | $726 |
| 4 · Classes: live batches | P038 to P046 | 4 + 8, and the gate | $806 |
| 5 · Money out, money back, and the reviewers | P047 to P057 | 11 + 4, and the gate | $1,158 |
| 6 · Micro-drama | P058 to P066 | 2 + 11, and the gate | $802 |
| 7 · Fan club | P067 to P076 | 8 + 5, and the gate | $970 |
| 8 · Safety, privacy and release | P077 to P086 | 7 + 4, and the gate | $838 |
| 9 · The finish list | P087 to P099 | 3 + 9, and the gate | $778 |
| Launch | P100 | the launch unit | $150 |
| Reserve | | | $1,078 |
| **Total** | | 118 feature units, 9 gates, 1 launch | **$10,000** |

**Rule 22 · Each unit has a target and a stop switch.** Before a unit's build starts, code computes its target from its `tasks.md` and its planned slices, at these prices:

- a pocket built by the hands: $0.70;
- a pocket built by the head: $1.40;
- one reviewer run: $1.50;
- the unit's fixed work: $21 (the brief, the spec, the checks of fixes, converge, the card, and its shares of the Prove half and of the orchestrator).

A typical ordinary unit comes to $52, a typical unit with crucial pockets to $80, and a wave gate to $70. At 1.5 times its target a unit stops; the orchestrator records why and changes the method (Rule 20). Other units go on.

*Amended on 13 Dec by D-226.* A unit's target is now the sum of its rows' practical cost in `plan/05-builders-all.csv`, plus the head's work for its phase. The stop at 1.5 times stands. Each pocket also has its own cap, its high end in that file, or its max when it is promoted to Opus or built by Opus after a failed trial. At its cap a pocket stops for the head's ruling. The prices above are the first reading of 10 Dec.

Where a typical ordinary unit's $52 goes [inferred]. It has 20 build pockets, 3 of them built by the head to keep the band of Rule 32, and about 2,000 changed production lines, so 5 review slices:

| Job | Who | Target |
|---|---|---|
| Brief from the sources | hands | $2 |
| Spec, plan, tasks and contracts | head | $5 |
| Building 20 pockets, tests first: 17 at $0.70 and 3 at $1.40 | hands and head | $16 |
| Review: 5 slices, two reviewers each, at $1.50 | head | $15 |
| Checks of the fixes | head | $4 |
| Converge, card and report | hands | $2 |
| Its share of the Prove half | head | $4 |
| The orchestrator's share | head | $4 |

A typical unit with crucial pockets comes to $80 this way: the head builds half of its 20 pockets ($21 of building), three of its five slices are reviewed under Rule 70 (25 reviewer runs, $37.50), and the fixed work is the same $21.

Two numbers here are measured: a capped Opus review of one document on a pack used 97,138 tokens in 7 tool calls (the review of `plan/03-cost-plan.md`, 9 Dec), and the review of this plan used 93,271 tokens in 5. An uncapped Opus review cost $9 to $12 (D-199). The prices above are built from those and from the list prices [inferred]. The sums hold if an average feature has about 2,000 changed production lines; each extra slice adds $3, or $9 when it is reviewed under Rule 70.

**Rule 23 · Every dollar is logged.** After every workflow, its cost goes into `plan/cost-ledger.csv` by unit, model and job, in tokens and in dollars. Every unit's report line carries its cost.

**Rule 24 · A forecast after every unit.** Code computes it: the amount spent so far, plus every remaining unit at its target, scaled by how measured costs have compared with targets so far. Every report prints it. If it passes $10,000, the method levers come first (Rules 26, 42 to 48 and 57), then the order of work (Rule 28), and the owner is told the forecast and its cause in the next report.

**Rule 25 · The reserve is for defects only.** The $1,078 reserve pays for escapes, benchmark gaps and rework that these rules require. Every use is a ledger line with its reason. It never pays for a method that wandered.

*Amended on 13 Dec by D-230.* The reserve is $1,700.

**Rule 26 · Waste is never paid for.** Never: a second agent repeating what one did; a re-run to get a different answer; a review round that hunts minor wording; a document about a document; reading a source that has a current summary; an agent waiting on a long command; an experiment that no decision needs.

**Rule 27 · A lean orchestrator.** The orchestrator's own share stays under 10% of the spend. It keeps one state file, never re-reads an unchanged file, and hands bulk reading to the hands. It runs on Opus 5.5. A stronger model costs about twice as much per token, so it is used only when the owner sets it for one named hard job. Every session prints its model in its first line.

**Rule 28 · Value first.** After waves 0 and 1, a first course and a first live class are pulled forward (P031, P033, P034 and P041); then the roadmap's order continues from wave 2. Every step leaves an app that runs end to end, so the budget always buys something usable.

---

## Part C · Who does what: the head and the hands (Rules 29 to 37)

**Rule 29 · The head is Opus 5.5.** It orchestrates. It writes every spec, plan, task list, contract and decision. It builds every crucial pocket, and the hardest other pockets that the band of Rule 32 needs. It does every review, skeptic check, ruling and merge decision.

**Rule 30 · The hands are Sonnet 5.5.** Sonnet builds the non-crucial pockets that Rule 32 does not give to the head, from exact tasks, tests first. It reads sources and writes their briefs. It writes cards and report lines from saved evidence. It makes mechanical edits from exact text.

**Rule 31 · "Crucial" is decided per pocket.** A pocket is crucial when its files touch money, sign-in, permissions, deletion, security, a migration, a shared contract or a supplier adapter. The release gates are crucial too. The unit's plan lists its crucial pockets, so only they pay the crucial price.

**Rule 32 · Opus 5.5 builds 28% to 32%; Sonnet 5.5 builds the rest.** *(Owner, 10 Dec 2026; Ruby 2)* Of the building work, at least 28% and at most 32% is done by Opus 5.5: every crucial pocket, then the hardest of the other pockets. Sonnet 5.5 builds the rest. The share is counted in pockets built, for the whole build so far; the tokens their builders wrote are printed beside it as a cross-check. The head's overview work (specs, reviews, rulings, the orchestrator) is on top of the band, not inside it, and the dollar split is printed beside it. The ledger prints all three after every unit. When the share leaves the band, the next units' plans bring it back: below 28%, Opus takes more of the hardest pockets; above 32%, more ordinary pockets go to Sonnet once their kind has passed its trial (Rule 33). No crucial pocket ever moves to Sonnet to fit the band. If the crucial pockets alone pass 32%, quality wins (Rule 1), and the report says so.

**Rule 33 · Trial before trust.** A kind of work goes to Sonnet only after three real jobs of that kind passed a full check. Each job is reviewed by two independent Opus reviewers (Rule 69). Code jobs also have defects planted in them, which their own tests must catch (Rule 63; planted by hand until the runner exists). No job may show a blocker or major defect that the machine checks missed. The kinds, the jobs and the numbers are recorded in the register. Until a kind passes, Opus does it. Measured so far: on an open review lens, Sonnet found none of the known findings in three runs (D-199), so Sonnet does not review.

**Rule 34 · One escape sends it back.** If a blocker or major defect is traced to Sonnet work that passed every check, that kind of work returns to Opus until a new trial passes.

**Rule 35 · The hands never decide.** A Sonnet agent that meets a choice its task does not settle (a design question, two sources that disagree, an unclear requirement) stops and returns the question. The head rules, and the ruling is recorded.

**Rule 36 · Two strikes, then up.** A Sonnet builder that fails the same gate twice on one task hands that task to Opus. No agent loops on a failure.

**Rule 37 · One agent, one job, named in advance.** Every workflow script names each agent's job, model, agent type and turn cap before it runs. At most two agents run at a time. Haiku is not used.

---

## Part D · Read once: summaries and context (Rules 38 to 48)

**Rule 38 · Everything has a summary, and agents read the summary.**

| Summary | File | Limit | Holds |
|---|---|---|---|
| Unit card | `specs/<unit>/CARD.md` | 30 lines | what the unit does, its files, its public interface, its tests, its decisions, its open issues, its cost |
| Source brief | `specs/<unit>/brief.md` | 60 lines | what the books and the guide say about the unit, with page cites |
| Map | `plan/MAP.md` | one line per unit | status, and the path of the card |
| Decisions index | `plan/decisions-index.md` | one line per decision | id, title, the choice |
| Report section | `reports/<phase>.md` | 8 lines per unit | what changed, the evidence, the cost |
| Handoff | `HANDOFF.md` | 25 lines | where things stand, and the exact next step |

**Rule 39 · A source is read in full once.** One Sonnet reader reads the book pages and the guide phase of a unit and writes the brief. The Opus architect checks three of its cites against the source before using it. After that, nobody opens the source unless the task is to check or change it.

**Rule 40 · A summary must be true.** Summaries are generated by code where possible. Otherwise code checks them: every file, test name and decision that a summary names must exist. A wrong summary is a defect, graded like wrong code.

**Rule 41 · A summary is never stale.** A card changes in the same commit as the code it describes. The gate fails a unit whose card is older than its code.

**Rule 42 · Context packs.** Before an agent starts, code builds its pack: the task, the cards it needs, the diff or the exact file excerpts, the test output, and the rules it needs, by number. A pack is 25,000 tokens at most. The reviewers of one slice get the same pack, byte for byte, with each reviewer's lens last, and they start one after another. Wave 0 measures whether the later ones then read the pack from the cache instead of paying to load it again [not verified].

**Rule 43 · Stay inside the pack.** Builders and readers read the pack and only the files it names. Reviewers and skeptics may also open any file that the diff imports, calls or is called by.

**Rule 44 · Turn caps.** A skeptic has 10 turns, a reader 15, and a builder 80 per batch of tasks. A reviewer's cap starts at 25 turns, and it is proved before it is trusted. In wave 0, capped reviewers are run on the known findings of D-199's measurement, where uncapped reviewers found 44% alone, 66% in pairs and 78% in threes. The cap in force is the smallest at which pairs and threes do at least as well. It goes in the register with its numbers; until then, a reviewer has no cap. An agent that reaches its cap returns what it has and lists what it did not check. The result does not count until a fresh agent covers that list.

**Rule 45 · Small always-on files.** `CLAUDE.md` holds only what every agent needs on every turn, in 150 lines at most: the owner's words, a pointer to this plan, and how a session starts. Detail lives in topic files that packs quote. Every line of an always-on file is paid for by every agent on every turn.

**Rule 46 · Light agents.** A read-only job runs as the lightest agent type that can do it, and each agent gets only the tools its job needs. The fixed context that an empty agent starts with is measured whenever it changes, and recorded (D-203: about 52,000 to 59,000 tokens).

**Rule 47 · Lean habits.** Search first, and open only the matching lines. Cap every command's output. Compute counts and totals in code, never in words. Put a loop in one script, not in many calls. Keep working scripts in `scripts/` and reuse them.

**Rule 48 · Long commands run outside agents.** Where the job allows, a build or a test run longer than 4 minutes is run by code between agent steps, and the agent gets the result in its pack. An agent that waits pays again to reload its whole context.

---

## Part E · How a unit is built (Rules 49 to 59)

**Rule 49 · Ceremony once per unit.** A unit is one guide feature. Its lettered pockets are tasks and ledger rows. The brief, spec, plan, task list, converge, review, card and report are written once per unit, not once per pocket.

**Rule 50 · Spec, plan and tasks before any code.** The head writes three files. `spec.md`: what a person can do; numbered requirements; one named test per requirement, under the pocket that adds it; what is out of scope; how success is measured; assumptions. `plan.md`, about 10 lines: the tables, endpoints, screens, exact files, skills and crucial pockets. `tasks.md`: one line per task, with its exact file path.

**Rule 51 · Crucial units are restated for the owner.** For a unit with crucial pockets, the restatement goes into the next report in plain Hinglish. Work does not wait for a reply (Rule 14).

**Rule 52 · Tests first.** Every pocket that changes code starts with failing tests, and the failure is recorded as a red log before the code exists. Code written before its test is deleted and restarted from the test.

**Rule 53 · Every promise gets tests that try to break it.** A second account on the same device. A retry of the same request. A lost connection. An expired or revoked permission. Two actions racing each other. Row security with the real app role and a forged claim. A migration run up and down on a copy that has data.

**Rule 54 · The smallest code that passes.** The builder writes the least code that turns the tests green, records the run, and commits at green. The simplify pass (Rule 16) is the next commit, with the tests still green.

**Rule 55 · A builder edits only what its task lists.** Each task names the files it may edit. A builder that needs another feature changed stops and returns that need. The head then opens a pocket in that feature.

**Rule 56 · Converge.** When the pockets are built, the code is compared with the spec and the plan. Code checks that every requirement has a passing test, by name, and a reader lists anything else that is missing. Each gap becomes a requirement and goes back to Rule 52.

**Rule 57 · Scaffolds for repeated shapes.** The third time the same file shape is needed (a module, a migration with its rollback test, a screen with its states), a generator script produces the skeleton. A generator is a tool: it adds no layer to the app.

**Rule 58 · One merge per unit, saved at once.** A unit merges into `tribe` with a merge commit after its gate and its review pass. The same merge carries its card, its report line and its cost line. `tribe` is pushed after every merge, never by force, and `HANDOFF.md` is updated.

**Rule 59 · Work is never lost.** Before a running agent is stopped, its uncommitted work is saved as a patch. Processes are never killed by pattern. Shared history is never rewritten.

The unit at a glance:

| Step | Who | Rules |
|---|---|---|
| 1. Brief: read the sources once | hands | 39 |
| 2. Spec, plan, tasks | head | 50, 51 |
| 3. Build each pocket: failing test, red log, smallest code, simplify | hands; the head for crucial pockets | 52 to 55 |
| 4. Gate at every commit | machine | 60 to 64 |
| 5. Converge | machine and hands | 56 |
| 6. Review, once | head | 68 to 72 |
| 7. Fix, and check each fix | the builder, then the head | 73 to 75 |
| 8. Card, report line, cost line | hands and machine | 23, 38 |
| 9. Merge, push, handoff | head | 58 |

---

## Part F · Machines check first (Rules 60 to 67)

**Rule 60 · Machines before models.** Tests, types, lint, the gate, the log scan, the secret scan and the numbers check run at every commit. A model never checks what code can check: counts, cites, line numbers, file lists, whether a test exists or passes.

**Rule 61 · The gate blocks the merge.** No unit merges while the gate fails: a production file changed with no red log before it, a lint error, a failing test, a secret, or a stale card.

**Rule 62 · The full suite at every commit.** Every layer's tests run at every commit and are saved by commit, so Rule 10 is proved by comparing test names, not by trust.

**Rule 63 · Mutation testing proves the tests.** The mutation runner is `scripts/mutate.mjs`: one runner for every list of planted defects (D-173). The older `scripts/planted.mjs` is folded into it or retired, and the register records which. A defect counts as caught only when a test fails on an assertion. The runner is built first, in wave 0. Until it is in the gate, the reviewer of each code unit plants defects by hand.

**Rule 64 · No test is skipped or silenced.** There is no skipped, focused or todo test, and no test is disabled, weakened or quarantined to get green.

**Rule 65 · Evidence is saved, not described.** A pocket counts as done only when its commit exists and touches its own folders, its test command and unedited output are saved with exit code 0, every test named in the spec exists, and a changed screen has its screenshots. Never "done", "fixed" or "working" without the output that shows it.

**Rule 66 · Random re-checks.** Every progress update re-runs the tests of three random done pockets; a failure moves that pocket back to doing and is reported. At every B half, a reviewer who did not write the code re-runs the full suite from a clean checkout and recomputes the percent.

**Rule 67 · No invented facts.** Every number in a document comes from a saved command output. Every claim is labelled measured, inferred or guessed, and guessed is not done. Every version, price and policy is checked at its source with the link recorded, or marked "not verified".

---

## Part G · Review: once, by the head, on the diff (Rules 68 to 76)

**Rule 68 · One review per unit, by the head.** The review happens once, at Converge, on the unit's diff, cut into slices of at most 400 changed production lines with their tests. Every reviewer is an Opus 5.5 agent that did not write the code, working from a pack.

**Rule 69 · Ordinary slices: two independent reviewers.** Each checks correctness against the spec, and that nothing outside the unit is disturbed.

**Rule 70 · Crucial pockets: three reviewers on each of two lenses.** The lenses are correctness, and attack and abuse. After the fixes, three reviewers review the fix diff and the code it touches.

**Rule 71 · Reviewers try to break it.** A reviewer reads the commits against the spec, runs the tests, tries the breaks of Rule 53, and plants defects until the runner of Rule 63 is in the gate.

**Rule 72 · Findings are typed and graded.** The type is one of: breaks requirement R<n>; new requirement (accepted only with the owner rule, decision or protection that needs it); or cut (an abstraction, branch or line that could go). The grade is blocker, major or minor.

**Rule 73 · Blockers and majors stop the merge.** Each is fixed test-first by the pocket's builder. One Opus agent then checks the fix against the finding and the code it touches.

**Rule 74 · Minor findings never start a round.** A minor finding is fixed in the same pass when its fix is 10 lines or fewer. Otherwise it goes to the open-issues list on the unit's card.

**Rule 75 · No endless rounds.** If a fix fails its check twice, the head re-specs the pocket or makes the fix itself. Rule documents (this plan, `CLAUDE.md`, register entries) get the code checks and one Opus reviewer, once.

**Rule 76 · Escapes make reviews stronger.** A defect that a later gate finds, and that a review should have caught, is logged with its cost. Two escapes of one kind strengthen that kind of review, with more reviewers or smaller slices, and the register records it.

---

## Part H · Rent the engine, build Tribe (Rules 77 to 81)

**Rule 77 · Rent the world's best engine.** Video upload, conversion and playback: Mux. Live rooms: LiveKit Cloud in the India region. Payments: Razorpay, plus Google Play billing where Play policy requires it. Hosting: DigitalOcean App Platform with managed PostgreSQL in Bangalore. Open source is preferred when its quality is equal or better.

**Rule 78 · One adapter file per supplier capability.** Features keep only opaque references, and lint lets them import only the adapter. Changing a supplier changes one file.

**Rule 79 · Units shrink where a supplier does the work.** Such a unit builds the adapter, its tests against the supplier's sandbox or a double, and Tribe's own rules: who paid, and who may watch. Its spec says what the supplier covers. Nothing that is rented is rebuilt.

**Rule 80 · Suppliers are proved by numbers.** The first video pocket measures Mux against Cloudflare Stream on the budget phone over weak 4G. Prices are read at their source on the day. Running our own video or live servers is considered only when a measured monthly bill is higher than the measured cost of running them ourselves.

**Rule 81 · Three product lines never move.** No adult or explicit content. No paid private chat or direct messages. The pilot is for adults (18+) only.

---

## Part I · Security, data, and the owner's own actions (Rules 82 to 87)

**Rule 82 · No secrets anywhere.** No secret appears in code, logs, commits or chat. Supplier keys are declared by name with no value, and the owner pastes each value once into the host's encrypted settings. Inside a session, keys live in the environment's settings, never in a file.

**Rule 83 · Test data only.** Emails and phone numbers are masked, tokens and keys are never printed, and no real user data enters the repository, which is public by the owner's choice.

**Rule 84 · The database protects itself.** Row-level security is on, and forced, for every table with user, creator, work or money data, and it is tested with the real app role. Every money, order and upload action carries an idempotency key. Payments, ledger entries, access grants and receipts are append-only. A call to a supplier after a commit goes through the outbox.

**Rule 85 · A safety check before every release.** ship-safety-check runs first: a secret scan of the files and the git history, Semgrep, and a review by a second model.

**Rule 86 · Owner-only actions.** An agent never does these: creating an account, or entering a password, key or one-time code; spending money or enabling a paid service; real payments, payouts or refunds; publishing to a store or a public URL, or changing who can see a repository; choosing the final package name and bundle ID; writing legal text; deleting real user data, or anything else that cannot be undone. Each is prepared in `OWNER-ACTIONS.md` as a ready-to-sign sheet with the exact steps and the expected cost.

**Rule 87 · Committed files are clean.** Before every commit, three checks run: the log scan, the secret scan, and a search for machine paths and session ids. A committed file carries no personal data, and nothing about the machine or the session that made it.

---

## Part J · Benchmarks and design gates (Rules 88 to 92)

**Rule 88 · The Benchmark Law.** Rivals are measured on the same phones, the same network and the same day, on three phone tiers, with at least 10 runs per metric. Tribe wins a metric only if its median beats the best rival's median and its 90th-percentile result is not worse.

**Rule 89 · Device numbers come only from real phones.** No number is typed that did not come from a run. Emulator numbers are labelled "emulator" and are never compared with a rival.

**Rule 90 · Every B half is a gate.** No metric regresses by more than 5%, and every metric the phase owns beats every rival. A gap that cannot close inside the phase gets a numbered plan and a named later phase before P100. P100's gate fails while any metric in `benchmarks/metrics.md` is lost, except those that `benchmarks/gaps.md` lists as not comparable at launch. Steps that need the owner's phones are queued into one ready-to-run script per wave gate. Until that run, the phase's B half stays open, marked "proved except device". A wave gate is marked passed only when every queued device step has passed. Building goes on meanwhile (Rule 13), but nothing is released to real users past an open gate.

**Rule 91 · Built for one million people at once.** The API's speed and correctness are tested at the target load of 1 million concurrent users, with zero double charges under chaos tests.

**Rule 92 · The design gate.** Every screen proves 60 frames a second on the budget phone, a tap response under 100 ms, Hindi and English, in the one dark theme (D-218), on all three phone tiers. Glass has a budget: at most two live blur layers, none over a playing video on the budget tier, and an automatic step-down where 60 frames a second is not proven.

---

## Part K · Reporting to the owner (Rules 93 to 96)

**Rule 93 · Simple Hinglish for the owner.** The owner is not an engineer. Reports are short, in simple Hinglish, with the result first.

**Rule 94 · Progress every 3 hours and at every pause.** The six lines of `scripts/progress.py update` are pasted unchanged. The percent is only ever the script's output.

**Rule 95 · Something to see.** Every pocket that changes a screen saves its screenshots. Every phase ends with an installable demo build. `PREVIEW.md` links the newest of both.

**Rule 96 · Money and truth in every report.** Each report gives the unit's cost and the total spent against $10,000. Losses, blockers and overruns are stated plainly, with their cause.

*Amended on 13 Dec by D-230.* The total is reported against $17,000.

---

## Part L · Memory and change control (Rules 97 to 100)

**Rule 97 · Order of truth.** When two sources disagree, the higher one wins:

1. The Ruby Gold Rules.
2. The Diamond Rules, the golden rules and the owner's other messages. Where two of the owner's own words differ, the newer one wins, and the change is recorded.
3. This plan.
4. `CLAUDE.md` and its topic files.
5. The two V3 book sets.
6. The build guide.
7. Skills.

A conflict is written in `plan/conflicts.md` with the rule that wins and why. Nothing is chosen silently.

**Rule 98 · Every decision is recorded.** Each decision goes into `plan/02-decision-register.md` with its options, evidence, choice, reason and how to undo it, in 250 words at most, plus the owner's words verbatim when there are any.

**Rule 99 · Nothing lives only in chat.** `HANDOFF.md` is updated after every merge and at the end of every session, and `tribe` is pushed. A new session starts by reading this plan, `HANDOFF.md` and `plan/MAP.md`, and then checks the repository against them.

**Rule 100 · This plan changes only in the open.** A rule changes only by the owner's words, or by a register decision that names the rule's number. Numbers never move: a new rule gets the next number after 100. Each change makes a new version of this file and a new PDF for the owner.

---

## When work resumes: the first steps

The owner's order of the night of 9 Dec 2026 paused the work ("only the guide"). The owner said go on 10 Dec (Annex A10). The steps:

1. **Put this plan in force** (inside wave 0's cap).
   - Edit in place the older lines listed in Annex B, and trim `CLAUDE.md` to its always-on core (Rule 45).
   - Build the tools the rules name: the pack builder (Rule 42); the generators for cards, the map and the decisions index, with the stale check in the gate (Rules 38 to 41); the mutation runner (Rule 63); the budget code, which computes unit targets, wave caps and the forecast, with a price for every model in use (Rules 21 to 24); and `PREVIEW.md` (Rule 95).
   - Measure before trusting: the reviewer cap (Rule 44), and whether the reviewers of one slice share a cached pack (Rule 42).
2. **Run the Sonnet trials** (Rule 33) on the first real jobs of each kind: a brief, a non-crucial server pocket, a screen pocket, a card, a mechanical edit.
3. **Finish P001's open work** from the saved branches (A, PROG and I, then B), and close P001. Its remaining spikes are proved by the phases that use them (`plan/03-cost-plan.md`, K9).
4. **P002 onward**, in the order of Rule 28.

---

## Annex A · The owner's words, verbatim

These are copied by code from `CLAUDE.md`, the build guide and the owner's messages. Spelling is the owner's own. Nothing in this plan may weaken them.

### A1 · The Ruby Gold Rules (9 Dec 2026)

> Added by the owner, 9 Dec 2026:
>
> 1. 1st priority is quality
> 2. If possible then you can use sonnet 5.5 for works where it doesnt risk quality for subagents.
>
> "Add these two as ruby gold rules  means never ever break rule 1 and rule 2 only if follows rule. Ruby gold rules are above than fiamond and gold rules."

### A2 · The Diamond Rules 1 to 16 (as given, and 8 Dec 2026)

> I am trying to build an Android app, and I want my code to be coded by Opus 5.5 everywhere.
>
> 1. Always use the required skills either what i gave or look in github and internet only worlds bests skills.
> 2. Time doesnt matter.
> 3. Speed doesnt matter.
> 4. What matters is quality. And only quality.
> 5. It should be the world best better than youtube and Instagram at each and every parameter. Each and every means all parameters.
> 6. UI must be lucid glassy glossy and inspired from galaxy.
> 7. Break our work into 200 phases and each phase must have small and perfect pocket.
> 8. Always work in small and perfect pockets. Work in a way such that editing or working in a packet will not effect or disturb another packets.
> 9. Do not rush. Give your best. Be very, very sensitive to what we are going to build and what we would have already built. We have to do great work and build our platform better than youtube and instagram in all parameters. So build gates for that.
> 10. We are at the most important phase of our application platform, so be very, very sensitive.
> 11. Remember, we are building the world's lightest, most efficient, more importantly, most powerful, ultra-capable platform for my needs, and that must be perfect.
> 12. Do not rush.
> 13. Never ever stop working. Till completion. I trust you and authorise you to take all the decisions. All the decisions with deep logic and perfect. If you need something from me and cant work in that pocket work in next. But dont stop. Wait for me to visit then ask but dont stop. Take all the decisions with your deep logic and perfection. Dont rush. Give your best.
> 14. Android Kotlin pr banao, na bane toh uske parameters ko benchmark banao saath mein. YouTube ke sabhi parameter ko benchmark karo aur Instagram ke sabhi parameter ko benchmark karo. Apna app sabhi benchmark pr unse better hona chahiye. Give your best.
>
> Added by the owner, 8 Dec 2026:
>
> 15. simplicity first: minimum code, any overengineering shows at a glance
> 16. question every single big picture abstraction, and ruthlessly cut the number of branches and LOC by 2-4x. have extreme simplicity, strictly typed code, discriminated unions, and look up ai linting rules

### A3 · The Diamond Rules 17 to 19 (9 Dec 2026)

> Added by the owner, 9 Dec 2026:
>
> 17. And Claude में मैंने बहुत सारे skills भी save किए हैं। ज़रूरत पड़ने पे जिन skills की ज़रूरत पड़े, वो use करो।
> 18. And lean context और specs को तो ज़रूरी use करो। वो तो बहुत ज़रूरी है। तब ना कम credit खर्च होगा मेरा और perfect बनेगा। But important credit से ज्यादा important है perfect बनाना worldwide. Worldwide समझते हो?
> 19. मेरा expectation है better than YouTube and Instagram and OnlyFans at all parameters. समझ में आ रही है बात? This is very important. This is very important. Add these to the golden and diamond roll too.

### A4 · The golden rules (7 Dec 2026)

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

### A5 · Never ask (9 Dec 2026)

> "Never ask me anything"

### A6 · The model split (9 Dec 2026)

> Jo crucial taska hain opus 5.5 krega and sonnet 5.5 baki kaam. Architecture likhne ka kaam opus 5.5 kuch bi pdhne ka kaam sonnet 5.5. 30% all phase only (crucial jobs opus 5.5 baki 7p% of all phases sonnet.)Ensure koi error na ho ruby , diamond and gold follow ho lean context and spec usekrna. Resume the work

### A7 · Full authority, and the lowest cost (9 Dec 2026, night)

> trust you. You are my CTO. You have to take all the decisions. Do not ask me these things. Do not stop the work in disguise of asking me. Take all the decisions yourself. I know you will take the right decision. You are brilliant. You have a great mind. I have given you full authority over the platform. Build me the perfect platform. Always follow the golden rules. Just do not stop. Keep working in pockets and phases. Give your best. Always work in small and perfect pockets. Work in a way such that editing or working in a packet will not effect or disturb another packsts. Do not rush. Give your best. Be very, very sensitive to what we have already built. We have done great work. We are at the last phase of our application platform, so be very, very sensitive. Remember, we are building the world's lightest, most efficient, more importantly, most powerful, ultra-capable platform for my needs, and that must be perfect. Always follow the diamond rules. Now it's your responsibility कि मेरा best platform कम से कम दाम में कैसे बन सके। Best भी होना चाहिए और कम से कम दाम में भी होना चाहिए। ये तो बहुत ही ज्यादा खत्म ही नहीं हो रहा है, ऐसा हो गया। I trust you, तुम airtight plan बनाओ, जिससे मेरा credit एकदम कम से कम लगे और quality भी एकदम ना गिरे। जब तक plan नहीं बन जाता, बाकी काम रोक दो।

### A8 · God's Plan (9 Dec 2026, just before midnight)

> तो final एक guide बनाओ। पहले ऐसे मत करो, जल्दबाज़ी मत करो। 100 और rules का, जिसमें मेरे diamond, ruby, सारे rules भी हों, but proper। मतलब, मेरी भी गलती है कि मैंने तुमको ज़्यादा ही कह दिया, तो तुमने सब कुछ में opus लगा के बार-बार जो भी कर दिया।
>
> ऐसा कुछ करो जो हमारा पूरा project $10,000 में बन जाए। जो बीत गया, उसको भूल जाओ, समझ रहा? Give your best।
>
> मुझे लगता है कि overview अगर ऊपर 5.5 करें और 30% काम और 70% काम student 5.5 करे, और तुम बहुत सारे rules and regulation लगा दो, तो बार-बार बिना मतलब का काम ना करना पड़े, बार-बार पढ़ना ना पड़े। हर कुछ का एक summary हो। मतलब, तुम better कर सकते हो, तो शायद हम लोग इसको कर सकते हैं $10,000 में, but Ruby नियम याद है ना: quality नहीं गिरना चाहिए।
>
> Best guide बनाओ, take your time, don't rush. अभी सिर्फ guide बनाना और कुछ मत करना। guide bna kr save kr lo. 100 rules - naam do gods plan sare rules isi ke ho ge pdf mujhe bi dena yaad kea diya krunga

### A9 · The Opus band, 28% to 32% (10 Dec 2026)

> "Tribe 3-hour progress update" naam ka scheduled task khud band kar dein, ya - band kro
>
> And github me kaise push hoga. Talk only. Also code kon sa part krega final kiye ? Most important work (min 28% max 32% will be done by opus 5.5 and rest of the work by sonnet 5.5)

### A10 · Start (10 Dec 2026)

> Start following the gods plan. Give your best and build me the world's most efficient, ultra-powerful, ultra-capable, ultra-modern, ultra-aesthetic platform for my needs. It should be perfect.

### A11 · Modules that can be white-labelled (10 Dec 2026)

> Ek chota sa request hai jab  classplus and only fans ke.modules banana toh uske modules ek copy ko alag se bi save rkhna including live classes , courses , videos , live room , one on one live room , selling courses. Taki hum coaching ko bi unka white branding krke bech paye and mera ek.project hai jeelive.ai usme integrate kr paye. But यह एकदम last priority है, मतलब easily possible हो तो ठीक, नहीं तो no worries. हमारा एकमात्र priority है God's plan and the guide. You know everything, right? You are the best.

### A12 · The UI reference videos and the dark background (12 Dec 2026)

> Add these rules to.gods plan UI stage.I am giving you some videos study them ask your UI agent to study them and incorporate every elemnt at the right place.  .these videos in a beautiful way.  Our app is to be dark background . you make the guide, if you have made a guide,
>
> Add these too after studying.

---

## Annex B · What this plan changes in older files

Since 10 Dec 2026 the old `CLAUDE.md` is `docs/CLAUDE-DETAIL.md`, with the same line numbers, so older citations still resolve; the new `CLAUDE.md` is short (Rule 45). The lines below were edited in place, one line for one line. Wherever the detail still differs from this plan, this plan wins.

- `CLAUDE.md` section 3 (the Builder paragraph, lines 211 and 213): the owner's words of 9 and 10 Dec (Annex A6, A8 and A9) set the split of Rules 29 to 32. Opus 5.5 still writes every spec and every crucial line, and reviews everything. Section 1.1's first line ("coded by Opus 5.5 everywhere") is the owner's words and is never edited; it gives way to the newer words (Rule 97).
- `CLAUDE.md` sections 12.2 and 12.3, and `plan/03-cost-plan.md` K4 and K5: every reviewer is Opus 5.5 (Rules 68 to 70), because Sonnet failed the review measurement (D-199). Sonnet builds the other pockets after its trial (Rules 32 and 33).
- `CLAUDE.md` section 4, step 1: work does not wait for the owner to see a restatement (Rule 51).
- `CLAUDE.md` section 4, step 7: the review happens once per unit, at Converge, in slices of 400 changed production lines with their tests. Crucial pockets are reviewed then, under Rule 70, and no longer one by one as they are built (Rule 68).
- `plan/03-cost-plan.md` K7 and section 5: the targets and the estimate become Rules 21 and 22.
- `CLAUDE-DETAIL.md` lines 1, 3 and 532, and `plan/03-cost-plan.md` section 4, step 4: the same changes, edited in place.
- `CLAUDE-DETAIL.md` lines 345, 357 and 445, and `GALAXY-GLASS.md` §3, §4, §5 and §11: "dark and light" becomes dark only (Annex A12, D-218), edited in place. The build guide's other "dark and light" lines (`GUIDE.md`, ten phase files, their two generators under `try/tools/`, and the design-review skill) are not edited now: each reads "dark", and is corrected when its phase is re-aimed (C-127).
- Not edited, and given way to: the detail's order of truth in section 0 (Rule 97 wins), its first-session steps in section 10 (Rules 99 and the first steps above), the rest of lean mode in 12.3, and the cost plan in 12.4 (Parts B to D).
- Everything else in `CLAUDE-DETAIL.md` (the stack, the engineering rules, the benchmark table, the design source, the report formats) stays as the detail under these rules.

*The PDF of this plan is rendered from this file (Markdown to HTML, printed by headless Chromium) and saved as `docs/GODS-PLAN.pdf`.*
