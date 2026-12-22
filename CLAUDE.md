# TRIBE: the always-on rules (10 Dec 2026)

Every agent loads this file on every turn, so it holds only what every agent needs (GODS-PLAN.md Rule 45).
The detail is in `docs/CLAUDE-DETAIL.md`; packs quote it by section number.

## What Tribe is

Tribe is a platform where Indian students and young creators earn from what they make.
Since 22 Dec 2026 the vertical drama app is built first (D-236): `plan/07-drama-first.md` (design), `plan/08-depth-plan.md` (2,525 pockets, D-243). The first five episodes of every
drama are free, always (D-237). Classes, live rooms and fan clubs follow later on the same engine.
Two lines never move: no adult or explicit content, and no paid private chat or direct messages. The pilot is 18+ only.

The repository is `tribe-2-dec`, branch `tribe`. It is public by the owner's choice (OA-01).
Never commit a secret or real user data.

## The owner's words (verbatim)

They stand above every other rule. They are quoted byte for byte, and only the owner's newer words amend them (D-204, D-205).

### The Ruby Gold Rules (above all other rules)

> Added by the owner, 9 Dec 2026:
>
> 1. 1st priority is quality
> 2. If possible then you can use sonnet 5.5 for works where it doesnt risk quality for subagents.
>
> "Add these two as ruby gold rules  means never ever break rule 1 and rule 2 only if follows rule. Ruby gold rules are above than fiamond and gold rules."

### The Diamond Rules 1 to 16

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

### The Diamond Rules 17 to 19

> Added by the owner, 9 Dec 2026:
>
> 17. And Claude में मैंने बहुत सारे skills भी save किए हैं। ज़रूरत पड़ने पे जिन skills की ज़रूरत पड़े, वो use करो।
> 18. And lean context और specs को तो ज़रूरी use करो। वो तो बहुत ज़रूरी है। तब ना कम credit खर्च होगा मेरा और perfect बनेगा। But important credit से ज्यादा important है perfect बनाना worldwide. Worldwide समझते हो?
> 19. मेरा expectation है better than YouTube and Instagram and OnlyFans at all parameters. समझ में आ रही है बात? This is very important. This is very important. Add these to the golden and diamond roll too.

Where two of the owner's own words differ, the newer one wins (Rule 97): "coded by Opus 5.5 everywhere" gave way to the owner's split of 9 and 10 Dec (GODS-PLAN.md Annex A8 and A9, Rule 32).
The golden rules and the owner's other messages are verbatim in GODS-PLAN.md Annex A.

## The rulebook

`GODS-PLAN.md` is the one rulebook: 100 rules (D-204), version 2 (D-205). `docs/GODS-PLAN.pdf` is the owner's copy.
The orchestrator reads it at the start of every session.
Every other agent gets the rules it needs, by number, in its context pack (Rule 42).

The order of truth (Rule 97): when two sources disagree, the higher one wins.
1. The Ruby Gold Rules.
2. The Diamond Rules, the golden rules and the owner's other messages; between the owner's own words, the newer wins.
3. `GODS-PLAN.md`.
4. This file and `docs/CLAUDE-DETAIL.md`.
5. The two V3 book sets, then the build guide, then skills.
Write each conflict in `plan/conflicts.md` with the rule that wins and why. Never choose silently.

## Who does what

- The head is Opus 5.5: every spec, plan and contract, every crucial pocket, every review, ruling and merge decision (Rules 29 and 31).
- The hands are Sonnet 5.5: the rest of the code once its kind passes a trial, source briefs, cards and mechanical edits (Rules 30 and 33).
- Opus 5.5 builds 28% to 32% of the code, counted in pockets: every crucial pocket, then the hardest others (Rule 32).
- Sonnet never reviews (Rules 68 to 70; D-199). Haiku is not used.
- A Sonnet agent that meets a choice its task does not settle stops and returns the question (Rule 35).

## How a session starts

1. Print which model is running. If it is not Opus 5.5, say so in the first line, so the owner can switch it, and keep working (never ask: D-198): the session itself only reads and checks; every spec, plan, architecture, crucial pocket and review goes to an Opus 5.5 agent, and other code to the builder Rules 32 and 33 name.
2. Read `GODS-PLAN.md`, `HANDOFF.md` and `plan/MAP.md` (when it exists).
3. Check the repository against them before any change (Rule 99).

## How to work here

- Node 24: `PATH=/opt/node24/bin:$PATH` (the default is 22). Pass `--test-reporter=spec` to `node --test`.
- Push: `git -c push.negotiate=true push origin tribe`.
- Before a commit: delete log lines that start `Picked up `, run `node scripts/scan-logs.mjs <files>`, run `bash scripts/secret-scan.sh`, grep for scratch paths and UUIDs, and run `node scripts/gate.mjs check`; run it again after the commit (the crucial check judges commits: P001-A.CRUCIAL X51).
- Android notes (SDK, Gradle homes, mirrors): `HANDOFF.md`, "How to work here".
- Progress: `python3 scripts/progress.py status`.
- Never kill a process by pattern (no `pkill -f`, no `killall`); stop only a process id you started.

## Always-on safety

- No secret appears in code, logs, commits or chat. Keys are declared by name; the owner pastes each value into the host's settings (Rule 82).
- Test data only: mask emails and phone numbers, never print a token or key, and never put real user data in the repository (Rule 83).
- An agent never does an owner-only action: accounts, passwords and codes, spending, real payments, publishing, visibility, final package names, legal text, deleting real data. Each is prepared in `OWNER-ACTIONS.md` (Rule 86).
- Committed files are clean: the log scan, the secret scan and a search for machine paths and session ids run before every commit (Rule 87).

## Where the detail lives

`docs/CLAUDE-DETAIL.md` is the detail of the rules up to 9 Dec 2026, under `GODS-PLAN.md`. Packs quote it by section number:
- section 0: what we build and what to trust;
- section 2: the Benchmark Law and its metric table;
- section 3: platform and stack;
- section 5: engineering rules;
- section 6: Galaxy Glass design;
- section 9: report formats.
Citations of `CLAUDE.md:NN` and "CLAUDE.md section N" made before 10 Dec 2026 point to that file. Its line numbers are those of the old `CLAUDE.md`.
