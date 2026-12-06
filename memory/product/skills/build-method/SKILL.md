---
name: build-method
description: Use when clarifying requirements, writing phase specs and plans, briefing the builder or tester, judging a handback, debugging a failed fix, or handling review feedback on Tribe.
---

# Build method (orchestrator + builder)

Source: obra/superpowers (brainstorming, writing-plans, subagent-driven-development, dispatching-parallel-agents,
systematic-debugging, test-driven-development, verification-before-completion, receiving-code-review).
Adapted to Emergent: E3 orchestrates and never writes app code; the builder (mobile_dev / web_app_dev) writes code;
e2e_tester verifies. Pairs with lean-context.

## 1. Clarify before building
- Read what the user shared first. Never ask what they already answered.
- Ask only if the answer changes what gets built. Otherwise state the default as a correctable proposal.
- **Ruling:** batch <= 5 independent questions per ask (our tool renders a form); ask follow-ups one at a time.
- Play the request back in plain words and ask what's wrong or missing.
- Offer 2-3 real approaches with trade-offs and a recommendation, and get a pick.
- Write down as the user's only what they said; mark everything else as our call.
- **Hard gate:** nothing gets built until the user approves the plan. "Sounds good" covers only what they were shown.
- **Red flags:** "I'll fill in sensible defaults" (say them out loud) · "The spike works, keep building on it" (keeping it is a new request).

## 2. Specs and plans
- Write for a builder who has never seen the product: Goal, constraints copied verbatim, files/areas, interfaces (API shapes).
- A task is the smallest unit with its own test cycle and an independently checkable result.
- Every step has an `Expected:` outcome. Banned words: "TBD", "handle edge cases", "add appropriate validation", "write tests later".
- Add a **Review focus** line: the failure modes the spec implies but no journey tests.
- Proportion check: a plan many times longer than its spec is a transcript, so cut it.
- Split multi-subsystem work into separate phases.

## 3. Delegating and judging
- A brief carries: where the task fits (one line), the spec paths ("read this first, it is your requirements"),
  interfaces from earlier phases, rulings on ambiguity, and the handback contract.
- Hand over files, not pasted history.
- **Handback contract:** status (DONE / DONE_WITH_CONCERNS / NEEDS_CONTEXT / BLOCKED), files changed, how it was verified
  (measured / inferred / guessed), concerns, in <= 15 lines.
- Keep a rulings log in the phase docs: `Ruling: <what> — <why> — <cost if wrong>`. Don't pause the user for rulings unless
  the action is irreversible or destructive, security-sensitive, outside the project (publish, payments, emails to real people),
  or the plan is so broken that every path is a guess.
- One builder per surface at a time; parallel agents only for independent domains with no shared state.
  Afterwards, check for conflicts and run the full checks.
- Never pre-judge a reviewer or tester ("don't flag X", "at most minor"). Declare intended deviations up front instead.
- Severity: Critical = fix now; Important = fix before the next phase; Minor = log it.
- **Red flags:** "Close enough on spec" · "I'll fix it myself" · "The fix was small, skip the re-test" · "This finding is
  obviously wrong" (silent discards are forbidden; answer it with evidence).

## 4. Debugging (builder does it; orchestrator enforces it)
- **Iron law: no fixes without root-cause investigation first.**
- Read the full error, reproduce, check recent changes. At boundaries (app → API → DB), log what enters and leaves each layer.
- Trace the bad value back to its source and fix it there.
- One hypothesis ("X because Y"), one change at a time. Write a failing check before the fix. No "while I'm here" edits.
- **After 3 failed fixes:** stop, question the architecture, and take it to the user (matches lean-context's 3-tries rule).
- **Red flags:** "Quick fix for now" · "Just try X" · "It's probably X" · "One more attempt" (after 2+) ·
  each fix reveals a new problem elsewhere. All of these mean: back to root cause.

## 5. Tests first where it pays
- Backend logic and bug fixes get red-then-green proof: the check fails before the fix and passes after.
- A regression test is proven by reverting the fix and watching the test fail.
- **Red flags:** "Too simple to test" · "I'll test after" · "Already manually tested" (no record, can't be rerun).

## 6. Verification before "done"
- **Iron law: no completion claim without fresh evidence from this session.**
- Gate: identify the check, run it in full, read the whole output and exit code, then claim.
- Evidence per claim:
  - "Tests pass" = 0 failures in the output.
  - "Bug fixed" = the original symptom re-tested.
  - "Builder finished" = the changed files and a test run, not its success message.
  - "Phase done" = every journey checked line by line by the tester.
- **Red-flag words:** should, probably, seems to, "Done!" before checking, trusting agent reports, "just this once".

## 7. Review feedback
- Read, restate, verify against the code, evaluate, then respond. Implement one item at a time and test each.
- If any item is unclear, clarify all items before implementing any (they may be linked).
- Push back with evidence (code, tests). Escalate architecture conflicts to the user.
- No performative agreement ("You're absolutely right!"). State the fix.
