# The factory plan (D-233, 14 Dec 2026)

The owner, 14 Dec: stop everything and make a new plan, the world's best, so every pocket's builder does better.

## What the numbers say (measured on 14 Dec)

- 27 of 3,738 pockets done; $1,490 of $17,000 spent since 10 Dec; 21 days to 4 Jan.
- The first release (D-231: W0 to W3, then W8) is 1,653 pockets left, in **100 units** (`plan/05-builders-all.csv`, column
  `unit`; median 26 pockets a unit). A feature unit is always the same 26 steps: read, build or adopt, change plan, contracts,
  migration, row security, rule tests 1 to 7, adversarial cases, outbox, history, two Android screens, three failure states,
  second account, speed, converge, evidence.
- Today every pocket runs the whole pipeline alone (aim, build, two reviewers, fix, fix check, fold): 5 to 7 agent runs, each
  re-reading 100k to 300k tokens. That is about $55 a pocket and 1 to 2 pockets a day. The plan needs about $5 a pocket and
  about 80 a day. Reading context is most of the bill, so the cure is fewer, better-fed agent runs, not cheaper ones.

## The method

1. **The unit is the build unit.** One spec, one branch, one worktree, one review, one fold for the whole unit. The ledger still
   marks each of its pockets done when the unit merges. The unit runs in three stages, each one builder session:
   - S1 contracts, migration, row security (Opus 5.5; L1, crucial).
   - S2 rule tests 1 to 7, adversarial cases, outbox, history (Sonnet 5.5 once its trials pass, else Opus).
   - S3 Android screens, failure states, second account, speed (Sonnet 5.5 once its trials pass, else Opus).
   Converge and evidence are a script plus the head's check.
2. **The golden unit.** The first feature unit (P007 A02) is built with extra care and becomes the template: its files, tests,
   brief and checklist. A generator (`scripts/unit-new.mjs`) scaffolds each later unit from it, so a builder fills in a known
   shape instead of inventing one.
3. **Five lanes in parallel**, one unit each, dispatched from `plan/queue.md` (lane, unit, stage, status, cost, hours). The head
   only dispatches, rules and merges; it reads reports of 20 lines or fewer and no transcripts. Heavy runs (mutation, the full
   suite) take one of two slots (`flock`), so five lanes fit this machine.
4. **Review by risk, once.** L1 stages (crucial: auth, money, the ledger, row security): two lenses. Every other stage: one
   reviewer, both lenses. At most one fix round, then a closure check that plants nothing new (R-g). R-f's evasion bar in every
   brief. L3 (docs): automated checks only.
5. **Every builder better: one checklist.** `plan/builder-checklist.md` holds every finding a review has ever made, as a rule to
   follow before review: tests first, both sides of every rule pinned with a defect each, normal-work forms first, fix texts
   whole, no secrets, the gate before handing back. Every brief includes it; every new review finding adds a line. Target: 80%
   of stages pass review with no major the first time.
6. **A context pack per stage**, not the whole repo: the unit spec's part, the contracts, the file list, the checklist,
   at most about 30k tokens to read before the first edit.
7. **Mutation by sample.** Each stage plants 10 to 20 defects from its spec's outline (both sides of each rule), one run of
   20 minutes or less. Full lists stay for crucial money, auth and row-security code.
8. **Sonnet now.** The Sonnet trials (P001-A.Y and .Z, K1's trials) run this week on real stages, so S2 and S3 move to
   Sonnet 5.5 as soon as each passes.

## Order (D-231 kept)

- **Today:** finish P001 with a cut: S4 (moved and plumbed already) and LINT 1b go to review and merge; LINT 1c (meter, CI)
  moves to a new row in W8; Y and Z run. P002's built doc pockets merge when P001-A closes.
- **W0 in lanes now:** P002 (the API: health module first, then the rest as one unit), P003 (database), P006-1 and P006-2
  (Android design and shell). P004 and P005 follow P003. A pocket may build on a branch before its phase's gate; it merges
  after (this amends P002-A.E's T002).
- **From the golden unit on:** W1, W2, W3, then W8, five units at a time, in the ledger's order wherever dependencies allow.

## Targets and the checkpoint

- A unit in a lane per day from 17 Dec: about 5 units, 130 pockets a day; at most $95 a unit on average ($9,500 for the 100).
- Checkpoint after the golden unit and two more (about 17 Dec): cost and hours per unit, first-pass rate. Over $120 or 1.5 days
  a unit: change the method again (Rule 20), and only then trim W8's scope (D-230, D-231). Quality is never the trim.
- Reports: D-232's format, every 3 hours.

## What does not change

Tests first (Rules 63, 69), the gate, the crucial list, no secrets, real data protected, owner-only actions (accounts, money,
publishing, legal text), ship-safety-check before any release, $17,000 hard and 4 Jan.
