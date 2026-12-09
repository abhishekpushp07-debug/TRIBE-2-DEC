# P001-A.GP: the tools that put God's Plan in force (wave 0)

Rules served: GODS-PLAN.md Rules 21 to 24 and 32 (budget and band), 38 to 42 (summaries and packs), 63 (mutation testing), 95 (preview). Unit folder `specs/P001-A.GP-tools/` (progress.py's `specs/<id>-*/` pattern; D-204 words: P001 keeps its own folders).

## What the orchestrator can do after this unit
1. Know before a unit starts what it may cost; know what was spent, the forecast against $10,000 and the Opus share, each with one command.
2. Give every agent a pack built by code: the same inputs always give the same bytes, and no pack passes 25,000 tokens.
3. Read one map line per unit and one index line per decision, and trust each card, because code checks it and the gate fails a false or stale card.
4. Prove a unit's tests with planted defects through one runner, and have the gate fail stale or survived mutation evidence.
5. Open `PREVIEW.md` and see the newest screens and demo build.

## Requirements (each with the test that proves it, by name)
Budget (`scripts/cost-report.py`, `scripts/budget.py`; tests in `scripts/test/budget.test.mjs`):
- R1 Every model in use has its price, read from the claude-api skill's `shared/models.md` (Opus 5.5 $4/$20, cache read $0.20; Sonnet 5.5 $2/$10, cache read $0.10; Fable 5.2 $8/$40, cache read $0.20, 5-minute write $10, 1-hour write $16), cited in a comment; haiku stays for old logs. A model with no price stops the report with exit 2; it is never priced as another model. Test: "cost-report: a model with no price stops the report".
- R2 `--since` takes an ISO time in UTC as well as a date. God's Plan's count starts at 2026-12-09T18:30:00Z (10 Dec, IST). Test: "cost-report: --since takes a time".
- R3 An agent whose description starts `<unit>:<job>` is costed to that unit and job; any other agent to unit `unassigned`; the session's own calls to unit `orchestrator`. Test: "cost-report: a unit:job description names the unit and the job".
- R4 `budget.py log --since <time>` appends one row per unit, model and job to `plan/cost-ledger.csv` with header `date,unit,model,job,tokens,dollars,note`; the two older rows stay readable with tokens empty. Test: "budget: log appends one row per unit, model and job".
- R5 `budget.py target <unit dir>` reads `tasks.md` (task lines tagged `[head]` or `[hands]`) and the `Slices:` line of `plan.md` (`Slices: <ordinary> ordinary, <crucial> crucial`), and prints the target at Rule 22's prices: $0.70 a hands task, $1.40 a head task, $1.50 a reviewer run (2 per ordinary slice, 6 per crucial slice, plus 3 for the fix diff when any slice is crucial) and $21 of fixed work. Tests: "budget: a typical ordinary unit is $52"; "budget: a typical crucial unit is $80"; "budget: an untagged task line is refused".
- R6 `budget.py caps` recomputes Rule 21's table from `memory/product/TRIBE-BUILD-GUIDE/ROADMAP-100.md` and `plan/crucial-units.csv` ($52 ordinary, $80 crucial, $70 a gate, $410 wave-0 tools, $150 launch) and prints each wave's cap, the total and the reserve. Test: "budget: caps match the plan's table".
- R7 `budget.py forecast` prints one line: spent since the start, plus every unit not done at its target times the ratio measured/target over finished units (1 when none). Exit 3 when the forecast passes $10,000. Test: "budget: the forecast scales remaining targets by the measured ratio".
- R8 `budget.py share` prints Opus's share of built tasks (checked `[X]` lines tagged `[head]` among all checked tagged lines, in every `specs/*/tasks.md`), the head's share of builder tokens from the ledger (job `build`), and the dollar split by model; it marks a share outside 28% to 32%. Test: "budget: share counts checked head and hands tasks".

Packs (`scripts/pack.mjs`; tests in `scripts/test/pack.test.mjs`):
- R9 `pack.mjs <job.json> <out.md>` writes, in this fixed order: the rules named by number (each rule's text cut from `GODS-PLAN.md` from `**Rule N ·` to the next rule or heading), the detail sections named by number (from `docs/CLAUDE-DETAIL.md`, heading to next heading of the same or higher level), the cards, the task, file excerpts by line range or the diff of a git range, a test output file, and last the lens. The same job gives the same bytes. Tests: "pack: a rule is cut exactly"; "pack: a detail section is cut exactly"; "pack: the same job gives the same bytes"; "pack: the lens is last".
- R10 A pack over 25,000 tokens (estimated as UTF-8 bytes divided by 3, rounded up) is not written: exit 2, with each part's estimate. Test: "pack: an oversize pack is refused with its parts".

Summaries (`scripts/summaries.mjs`; tests in `scripts/test/summaries.test.mjs`):
- R11 `map` writes `plan/MAP.md`: one line per unit (each feature of the roadmap, the foundation phases P001 to P005, P006's two features, each wave gate and the launch), with its status rolled up from `plan/progress.csv` (blocked if any pocket is blocked; done only if every pocket is done; doing if any is doing or done; else todo) and the path of its card when one exists. It reads the CSV by column name. Tests: "summaries: map has one line per unit"; "summaries: map rolls up pocket status".
- R12 `index` writes `plan/decisions-index.md`: one line per `## D-NNN` heading of the register, with its id, title and choice (the `**Choice:**` line, at most 120 characters). Test: "summaries: index has one line per decision".
- R13 `check [card …]` fails (exit 1, each false item named) when a card names a path in backticks that does not exist, a test name in double quotes that no test file holds, or a D-NNN or C-NNN that the register or conflicts file lacks; or when a card passes 30 lines or a brief 60. With no argument it checks every `specs/*/CARD.md` and `specs/*/brief.md`. Test: "summaries: check names each false item".
- R14 `stale` fails (exit 1) for each card whose listed files have a commit newer than the card's last commit. Test: "summaries: a card older than its code is stale".
- R15 `preview` writes `PREVIEW.md`: the 12 newest committed images under `previews/` (by commit time, with their pocket) and the newest demo build listed in `previews/builds.csv` (`date,phase,path_or_link`), or "none yet". Test: "summaries: preview lists the newest screens".

Gate (`scripts/gate.mjs`; tests in `scripts/test/gate.test.mjs`):
- R16 The gate also fails on a false card (R13), a stale card (R14), and on mutation evidence (R17) whose recorded blobs differ from the files now, or that lists a survivor. Tests: "gate: a stale card fails the gate"; "gate: a false card fails the gate"; "gate: stale or survived mutation evidence fails the gate".

Mutation runner (`scripts/mutate.mjs`; tests in `scripts/test/mutate.test.mjs`):
- R17 `mutate.mjs <defects.json>` reads `{ "id", "test": [command...], "timeout_s", "defects": [{ "id", "file", "find", "replace", "covers" }] }`; plants each defect (the find text must occur exactly once, else the list is refused, exit 2); runs the test command with the timeout, killing its process group; counts the defect caught only when `judge()` of `scripts/redlog.mjs` says an assertion failed; restores the file after each run, even after a crash or timeout, and checks its hash; writes `evidence/<id>/mutations.json` `{ planted, caught, survived: [ids], blobs: { file: blob } }`; exits 1 when any defect survived. Tests: "mutate: a defect a test catches is caught"; "mutate: a defect no test catches survives"; "mutate: a timeout is not a catch"; "mutate: a setup error is not a catch"; "mutate: a find that matches 0 or 2 times is refused"; "mutate: the file is restored after every run".
- R18 `scripts/planted.mjs` is folded into `mutate.mjs` or kept as the harness self-test it is; the builder returns the choice and its reason, and the register records it (Rule 63).

## Out of scope
progress.py (P001-A.PROG version 4 owns it); the trials' register entries (the head writes them); any app code.

## How success is measured
Each command runs on the real repository after GP1 merges; `node --test scripts/test/` is green with no skipped, todo or focused test; `node scripts/gate.mjs check` prints gate_ok true; `mutate.mjs` on each new tool's own defect list shows 0 survivors.

## Assumptions
- A pack's token estimate is UTF-8 bytes divided by 3, which overstates English and code, so the 25,000 cap is safe [inferred].
- `plan/crucial-units.csv` is the head's first reading of the roadmap's feature names (Rule 21) [inferred].
