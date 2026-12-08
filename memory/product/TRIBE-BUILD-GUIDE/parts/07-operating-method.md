# Part 7: How every phase is run (the operating method)

## 7.1 Roles
- **The owner** decides the gates and answers the visit list when they visit. Never stop work to ask them (golden rules).
- **The orchestrator (E3 or equivalent):**
  - writes each phase's `requirement.md` and `journeys.md` just before kickoff;
  - dispatches the builder;
  - reads every restatement;
  - verifies the claims with its own commands;
  - runs an **independent e2e tester after every feature phase** and at every gate;
  - records the decisions.
- **The builder** writes the code, one pocket at a time, tests first.
- **The tester** runs the journeys independently: at most 8 criteria per run, plus the seed facts and the declared deviations.

## 7.2 One phase, step by step
1. **Set the phase base.** The first commit of every phase sets `gate.config.json` to `{phase, base}`.
2. **Pocket A, read and restate.**
   - Read every page of the phase's ED03 packets (Engineering and Product, 8 pages each), plus the mapped V3 units and steps.
   - Write `restatement.md` in 5–10 lines. The orchestrator approves it under the owner's delegation.
3. **Pockets B–Z in order:**
   - each behaviour is RED (the intended assertion fails, logged), then GREEN (the smallest code that passes), then the full suite;
   - a two-feature phase runs 1A–1Z completely before 2A–2Z.
4. **Evidence pack per feature:** `evidence/<id>/{scope.md, contract.diff, red.log, green.log, restore.md, device.md}` plus screenshots of every failure state.
5. **Handback:**
   - pockets with done, blocked or N/A and their evidence paths;
   - the measured Q numbers;
   - decisions and visit items;
   - `git log -1` and `git status`.
6. **The orchestrator verifies** the key claims with its own commands, then runs the independent tester. A fix loop runs at most 2 rounds, then the item goes to the visit list.
7. **Update STATUS and HANDOFF.** Start the next phase only when the features in its "Build after" list are proven.

## 7.3 Gates
Waves W1–W9 each end with a gate phase. A gate:
- freezes the wave;
- re-runs every suite and the migration chains;
- checks the RLS inventory and the pool-of-one drill;
- runs the V3 weekly review drills;
- runs the ED03 gate on two phones;
- re-runs the second-account, lost-connection and race sweeps (races 50×);
- checks performance, accessibility, copy and security;
- drills the switches;
- runs a restore drill;
- runs the independent tester;
- writes the decision record (V3 p996);
- prepares the owner visit packet;
- tags `wave-N-gate`.

## 7.4 The stop rules
- If the same point fails 3 times: stop that pocket, record the blocker in `VISIT-LIST.md`, and continue with the next independent pocket.
- Never say done, fixed or working without the command output.
- No production deployment until the owner explicitly says so. Money moves only in sandbox.

## 7.5 Phase dispatch template (orchestrator to builder)
```
This is an Expo (React Native, Android-first) app on a NestJS + worker + PostgreSQL engine. PHASE Pnnn: <title>.
Read first, in order:
- GUIDE Part 1 (golden + diamond rules);
- phases/Pnnn.md (all pockets);
- Pnnn/requirement.md and journeys.md;
- the book pages named in pocket A;
- the design rules (Galaxy Glass rules doc) and the skills named here.
Key rules:
- tests first (the gate enforces it);
- forced RLS on every table;
- Idempotency-Key on every money, order or upload action;
- outbox for follow-up work;
- migrations with rollback;
- five screen states with en/hi words;
- second-account purge;
- media never through the API.
Your tester runs JRN-xxxx..yyyy. Never stop to ask the owner; 3 strikes.
Handback: pockets with evidence, Q numbers, decisions, git log and status. Do not start the next phase.
```
