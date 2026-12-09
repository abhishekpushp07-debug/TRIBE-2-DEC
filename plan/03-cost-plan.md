# The cost plan: the best platform for the fewest credits (D-202)

> Since 10 Dec 2026, `GODS-PLAN.md` (D-204) is the one rulebook. Where this file differs from it, God's Plan wins: its Rules 21 and 22 replace K7 and section 5, and its Rules 68 to 70 replace the reviewer models of K4 and K5. The measurements in section 1 stand.

The owner's order of 9 Dec 2026 is in D-202, verbatim. In short: build the best platform for the lowest cost, with no drop in quality, and stop other work until this plan exists. This file is that plan. It is above CLAUDE.md section 12.3 (lean mode), which it keeps and sharpens. It never overrides RG1 (quality first) or a Diamond Rule.

## 1. Where the money went (measured)

Source: every model call in this project's orchestrator session, 8 and 9 Dec 2026: 385 subagent transcripts and the orchestrator's own. Prices are Anthropic's API list prices (claude-api skill table, cached 3 Nov 2026). `scripts/cost-report.py` computes them from the transcripts' token counts.

- Total: $2,974, as of 9 Dec 23:45 IST (this plan's own review included). 8 Dec: $1,089. 9 Dec: $1,885.
- By model: Opus 5.5 99%, Sonnet 5.5 1%.
- By job: reviews 30%, builders 21%, other work (synthesis, A/B and model tests, small fixes) 20%, reading 13%, skeptics 11%, the orchestrator 6%.
- What an Opus subagent pays for: re-reading its own context on every turn 46%, writing 33%, first loading its context 21%.
- The typical agent starts with about 64,000 tokens of context, about 60,000 of which is the same fixed overhead in every agent (system prompt, CLAUDE.md, the skills list, tool schemas; 60,661 tokens at the 10th percentile), and takes 81 turns (the slowest tenth: 166 or more). Re-reading that floor alone cost about $400, 14% of the total [inferred: 60,700 tokens times 33,172 subagent calls at $0.20 per million].
- [inferred from the review records: `evidence/P001-A.*/review.md` and the work-branch names] A, I, PROG, D and the lint lab took four to six review rounds each, and most findings after the second round were minor wording in documents.

**So the cost comes from five habits, not from the quality bar:** too many review rounds, agents that wander (many turns over a large context), a large fixed context in every agent, heavy documents about small decisions, and Opus doing work that code or Sonnet can do.

## 2. The ten rules (every session follows them)

**K1. Ceremony once per feature, not per letter.**
- A guide feature (one phase's A track, 26 lettered pockets) gets one spec, one plan, one tasks.md, one review at Converge and one report section (CLAUDE.md section 4, as written).
- Each lettered pocket stays small and isolated: one commit (or a red commit and a green commit), its own files and its own test. The full suite runs at every commit, so a pocket that disturbs another fails at once.
- A pocket is marked done by `progress.py` checks. A pocket that touches money, sign-in, permissions, deletion, a shared contract or a migration also gets its own review (CLAUDE.md section 4 step 7), with 3 Opus reviewers per lens.

**K2. Machines check first, and they are free.**
- Tests, lint (D-200), the gate, scan-logs, the secret scan, mutation testing (P005-A.X, pulled forward) and line counts run before any model reviews anything.
- A model never checks what code can check: counts, cites, line numbers, word lengths, file lists, whether a test exists or passes.
- Every fact a document states about the repository is a command output, not a sentence a reviewer must verify.
- Until P005-A.X merges and `scripts/mutate.mjs` runs in the gate, the reviewer of each code unit still plants defects as CLAUDE.md section 4 step 7 says, and its turn cap allows for it.

**K3. Context packs.**
- Before an agent starts, code builds its pack: the task, the diff or the exact file excerpts, the test output, and the rules it needs, with section numbers. Target: the measured fixed floor plus at most 25,000 tokens of pack.
- Builders and readers read the pack and only the files it names. Reviewers and skeptics may also open any file that the diff imports, calls or is called by.
- Turn caps, written in the prompt: reviewer 25 turns, skeptic 10, reader 15, builder 80 per batch of tasks. An agent that hits its cap returns what it has and lists what it did not check; the review does not count until a fresh agent covers that list.
- Cut the fixed context every agent pays for: turn off, for subagents, the MCP servers and skills this project does not use (project settings or a tool list per agent type), and give each agent only the tools its job needs. Measure the floor (`scripts/cost-report.py`, 10th-percentile first-call context) before and after, and record it in the register. CLAUDE.md sections an agent needs go in its pack; nothing is cut from the rules.

**K4. Models by job: now GODS-PLAN.md Rule 32 (Opus 5.5 builds 28% to 32% of the code) and Rules 68 to 70 (every reviewer is Opus 5.5).**
- Opus 5.5: specs, plans, architecture, every crucial pocket and the hardest others (GODS-PLAN.md Rule 32), fixes, rulings, skeptics, merges, and every review (Rules 68 to 70).
- Crucial units: money, sign-in, permissions, deletion, security, migrations, shared contracts, the release gates.
- Sonnet 5.5: the other pockets once their kind passes a trial (GODS-PLAN.md Rules 32 and 33), all reading, and mechanical edits from exact text. It never reviews (Rules 68 to 70; D-199).
- Haiku is not used.

**K5. One review round.**
- A unit's diff is reviewed once, at Converge, in slices of at most 400 changed production lines with their tests (GODS-PLAN.md Rule 68). The reviewers and lenses are those of Rules 69 and 70.
- Ordinary slices: two independent Opus 5.5 reviewers (GODS-PLAN.md Rule 69). A blocker or major finding gets one Opus skeptic before anyone acts on it.
- Crucial pockets: three Opus 5.5 reviewers on each of two lenses, correctness and attack and abuse, each on the context pack (GODS-PLAN.md Rule 70).
- Then one Opus fix round answers everything.
- For every unit, each blocker or major fix is checked by one Opus agent against its finding and the code it touches before merge.
- A unit that touches money, sign-in, security or deletion always gets a second review after the fix round (CLAUDE.md 12.3): 3 Opus reviewers per lens, on the fix diff and the code it touches.
- Minor findings that are left go to the unit's open-issues list. They never start a new round.

**K6. Short documents.**
- A decision entry: at most 250 words, plus the owner's words verbatim when there are any.
- review.md: the findings table and one line per answer.
- A report section: at most 8 lines.
- Gone: evidence line-maps, word counts of documents, the growth of one's own documents, and rule-document review rounds.
- Measurements stay as committed command outputs.

**K7. A budget per feature, and a stop switch.**
- Targets: replaced by GODS-PLAN.md Rules 21 and 22 (a cap per wave, and a target per unit that code computes from its tasks and slices).
- After every workflow, `scripts/cost-report.py`'s numbers for it go to `plan/cost-ledger.csv`: date, unit, model, job, dollars.
- At 1.5 times the target, work on that unit stops. The orchestrator records why and re-scopes before going on.
- Re-scoping changes the method (packs, caps, batching, models within RG2), never a requirement, a test, a review or a reviewer count that RG1, RG2 or CLAUDE.md section 4 requires. If the unit cannot finish at full quality within its budget, the budget is raised and the register records why.

**K8. Build the thin working app first.**
- Order: finish P001's open work, then W0 (P002 to P006) and W1 (P007 to P019: sign-in, upload, conversion and playback).
- Then a first course and a first live class, pulled forward: P031, P033, P034 and P041.
- Then W2 onward, in the roadmap's order.
- Each step leaves an app that runs end to end.

**K9. P001's remaining spikes are proved by real work, not by spike documents.**
- Each of these is marked done when the pocket named after it merges, with a one-line evidence file that points at that pocket's tests:
  - F (NestJS) by P002;
  - E (PostgreSQL survives a restart) by P003;
  - G (worker) by P004;
  - J (app calls the API) and Q (identity issuer) by P007;
  - K, L and M (media edge, FFmpeg, signed playback) by P016 and P017;
  - N (object storage) by P013;
  - O (LiveKit) by P041;
  - P (payment sandbox) by P021;
  - R (Supabase): not used (DigitalOcean, D-190); one line closes it;
  - H (preview routing), S (Android build path) and T (baseline numbers) by P006 and P001-B;
  - C (resource budget) by P001-B.1.
- U to Z (report, wiring ADR, spike clean-up, register, status, close) are one closing commit after A, B, I and PROG merge.

**K10. The orchestrator stays lean.**
- One state file. No re-reading of files already read. No parallel experiments, unless a cost decision needs one.
- Workflows run at most 2 agents at a time (the harness cap), and a script names each agent's model and turn cap.
- The 3-hourly progress lines stay; they cost almost nothing.

## 3. Why quality does not drop (RG1)

- Every line of code is still tested first, linted, gated and mutation-tested (by the reviewer's planted defects until P005-A.X's runner is in the gate). Those checks are code, and they are stricter than a reviewer's reading.
- Every crucial line is still read by three Opus reviewers per lens. They read the diff once, in 400-line batches, rather than the same pocket five times.
- Sonnet never decides alone: its blocker and major findings go to an Opus skeptic, and an Opus fix round reads the whole diff.
- What is cut is repetition and wandering: later rounds that found minor wording, agents re-reading context for 80 turns or more, and documents that measure documents.
- **The watch:** a defect found by a later gate (P0nn-B) that the unit's review should have caught is an escape. It is logged in `plan/cost-ledger.csv` with the dollars. If one kind of review lets two escapes through, that kind goes back to Opus, or to the next reviewer count up, and the register records it.

## 4. The first steps under this plan

1. Measure and cut the fixed context floor (K3, last bullet).
2. Pilot on the three stopped fix rounds (A version 4e, PROG version 4c, I version 3f). Their uncommitted work is saved as patches. For each: one Opus builder on a context pack with the saved patch and its rulings; then the code checks; then one Opus agent checks each fix against its finding and the code it touches (three per lens where the unit is crucial); then merge. No full new round.
3. B version 3, then the P001 close (K9).
4. P002 under God's Plan in full. Its measured cost re-fits Rules 21 and 22 (GODS-PLAN.md).
5. Report each unit's cost to the owner with its report line.

## 5. What the whole build should cost: see GODS-PLAN.md Rules 21 and 22

Replaced by GODS-PLAN.md Rules 21 and 22: $10,000 for the whole build, wave caps that add up to $8,866 with $1,134 in reserve, and a target per unit that code computes.
