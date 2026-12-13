# Who builds every pocket, and what the whole build costs (12 Dec 2026)

Written by `plan/tools/builders-plan.py` from `plan/progress.csv`, `plan/crucial-units.csv` and `plan/04-builders-P001-P004.md`.
Do not edit by hand: change a band in the script's rules and run it again. Every row is in `plan/05-builders-all.csv`.
The owner's workbook is the same plan with formulas: `python3 plan/tools/builders-plan.py --xlsx <file>`.

## The three numbers
- Budget left: $8,997 ($10,000 less $1,003.38 measured on the meter at 16:41 IST, 12 Dec).
- Minimum, everything right the first time: $11,248. It reaches P075 (W7) within the budget.
- Practical, the most likely cost: $19,577. It reaches P043 (W4) within the budget.
- Maximum, every cap reached and the Sonnet trials failed: $30,678.
- Keeping Rule 25's $1,078 reserve for defects only (D-226's budget stop), ordinary work at the practical cost reaches P039 (W4).
- Practical sits at 0.50 of the way from low to cap in every row [guessed; wave 0 measures it].

## Who builds
- Open pockets: 3,711. Opus 5.5 (extra effort): 1,760. Sonnet 5.5 (extra effort), after its trial: 1,936. Retire candidates: 15.
- Opus share of build pockets: 31.6%, inside Rule 32's 28% to 32%. Aim, converge, reviews and retire notes are outside the count.
- Opus builds every crucial pocket (`plan/crucial-test.md`), every tool script (D-210), every documented read (D-224) and the hardest others.
- In a feature unit: migration, row security and contracts are always Opus. A unit with crucial pockets adds its rule, second-account, retry, race, adversarial and outbox tests.
- Sonnet builds behind Opus tests (K1) or exact text (K2), only after 3 trial jobs with two Opus reviewers each, and goes back to Opus at the first miss (Rules 2, 33, 34).
- At each unit's A.C (change plan) the head confirms the Opus list. A promoted pocket stays inside its row's max.

## Wave by wave

| Wave | God's Plan cap | Low | Practical | Max | Practical ÷ cap |
|---|---|---|---|---|---|
| W0 Foundation and tools | $858 | $1,173 | $1,931 | $2,759 | 2.3x |
| W1 Accounts and the first video | $970 | $1,200 | $2,104 | $3,336 | 2.2x |
| W2 The paywall and the ledger | $866 | $1,018 | $1,788 | $2,840 | 2.1x |
| W3 Classes: a recorded course | $726 | $971 | $1,695 | $2,672 | 2.3x |
| W4 Classes: live batches | $806 | $1,063 | $1,857 | $2,930 | 2.3x |
| W5 Money out, money back, reviewers | $1,158 | $1,337 | $2,346 | $3,734 | 2.0x |
| W6 Micro-drama | $802 | $1,127 | $1,963 | $3,088 | 2.4x |
| W7 Fan club | $970 | $1,168 | $2,048 | $3,250 | 2.1x |
| W8 Safety, privacy and release | $838 | $1,012 | $1,777 | $2,818 | 2.1x |
| W9 The finish list | $778 | $1,100 | $1,920 | $3,024 | 2.5x |
| Launch | $150 | $80 | $148 | $224 | 1.0x |
| Total | $8,922 + $1,078 reserve | $11,248 | $19,577 | $30,678 | |

## What this means
- The low ends sit near God's Plan's own targets (Rule 22) plus Rules 63 and 69 on all code (D-226). Even the minimum is above the budget left, and it has never been reached yet.
- At the practical cost the budget pays for a little under half the build. Lighter checking is already counted, so the rest needs a measured method change or more budget, which is the owner's decision (D-226's budget stop).
- Order of work stays God's Plan's: wave by wave, each phase one unit, each pocket capped at its high end, a forecast after every unit (Rule 21).
- After wave 0 and wave 1 the bands are corrected from `plan/cost-ledger.csv`, and the owner gets the new three numbers.

## Labels
- Measured: the meter; this week's pocket costs (P001-A.C about $25, A.E about $70, A.N about $45, M and T about $19).
- Documented: prices per million tokens, Opus 5.5 $4 in and $20 out, Sonnet 5.5 $2 in and $10 out (claude-api skill, 12 Dec 2026).
- Inferred: every band; they assume plan/04's one-unit-per-phase method, not yet measured.
- Guessed: the practical point and the head's work per phase.
