# Plan
- Files: `scripts/cost-report.py` (R1-R3), `scripts/budget.py` (R4-R8), `plan/cost-ledger.csv` (R4 header), `plan/crucial-units.csv` (R6 input, written by the head), `scripts/pack.mjs` (R9-R10), `scripts/summaries.mjs` (R11-R15), `scripts/gate.mjs` (R16), `scripts/mutate.mjs` (R17-R18); tests in `scripts/test/{budget,pack,summaries,gate,mutate}.test.mjs`.
- Crucial pockets (Rule 31, built by the head): GP5 the gate, GP6 the mutation runner. Hands (Sonnet 5.5) build GP2, GP3 and GP4: they are the three trial jobs of the kind "tool script" (Rule 33).
- Order: GP6 first (the trials use it), then GP2 and GP3, then GP4, then GP5. At most two builders at a time, each in its own worktree.
- Tests first: each pocket records its red log with `node scripts/redlog.mjs record P001-A.GP --covers <files> -- <test command>` before its code exists.
- Slices: 2 ordinary, 1 crucial
- Skills: test-driven-development, lean-context. No new dependency.
