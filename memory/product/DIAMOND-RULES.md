# DIAMOND RULES: Tribe (owner, 2026-12-07)

> **NEWEST (owner, 2026-12-07 evening): read `try/README.md` FIRST.** It holds the owner's verbatim golden rules (never stop for questions, small perfect pockets, never rush, ask at the visit), the four-feature focus, Android first, and the 100-phase plan.
>
> **The TRY books have now been received** and saved in `sources/books/`:
> - ED03 Product + Engineering;
> - V3 Mission + Engineering (the successors of the `TRY_01_Product_V2` / `TRY_02_Engineering_V2` named below).
>
> The rules below are identical in substance to ED03 p017–018 and V3 p997–1000. They remain in force.

> **The owner's instruction:** "Diamond rules for our project, Tribe. Save it in memory and every forked session must read them first."
> - **Read this file FIRST in every session and every fork, before `golden-rules.md` and before `HANDOFF.md`.**
> - Where these rules conflict with anything older (code, decisions, the golden-rules index, roadmaps), **these rules win.** Any conflict is surfaced to the owner, never silently resolved.
> - The text below the line is the owner's, **verbatim and unedited.** The owner pasted it twice; the second copy was word-for-word the same, with only the list formatting differing.
> - **Supporting skills supplied by the owner:** `skills/test-driven-development/`, `skills/supabase-postgres-best-practices/`, `skills/vercel-react-best-practices/` (index: `skills/INDEX.md`).
> - **Status of conflicts:** see `plan/02-decision-register.md` D-120.
>   - The current code is FastAPI + MongoDB + CRA React + Expo.
>   - TRY_01_Product_V2 and TRY_02_Engineering_V2 had **not yet been received** on 2026-12-07.

---

# Tribe  rules for Emergent 

Source of truth: TRY_01_Product_V2 and TRY_02_Engineering_V2. Build one capability at a time
(for example A02 Sign-up and account recovery), using its Brief, Reference and Task pages.
Stack is fixed: Next.js (TypeScript) web, React Native app, one NestJS API, one worker from the
same repo, PostgreSQL for all business facts, media outside the API. Do not change the stack.

## 1. Order of work for every capability (spec first)
1. Restate the capability in 5-10 lines: what the user can do, what the system must enforce,
   and what is out of scope. Wait for my OK.
2. List the tables, endpoints (one OpenAPI contract per operation) and screens you will touch.
3. Write the tests first (rule 2), then the code, then show me the evidence (rule 5).

## 2. Tests before code (no exceptions)
- No production code without a failing test written first. Run it and show it failing.
- Then write the smallest code that makes it pass. Run it and show it passing. Then clean up.
- If code was written before its test, delete that code and start again from the test.
- Every promise in the Engineering book gets a test that tries to break it, including:
  a second account on the same device, a retry of the same request, a lost connection,
  an expired or revoked permission, and two actions racing each other.

## 3. Database rules (PostgreSQL)
- Turn on row-level security on every table that holds user, campus, work or money data.
  Test it with the real app role (not the owner, no bypass) and with a forged or expired claim.
- Every money, gift, order and upload action carries an idempotency key; a retry returns the
  original result, never a second charge, gift or completion.
- Payments, rights and recognition ticks are append-only records; corrections are new rows.
- Work after a commit goes through the outbox; the worker re-reads current records before acting.
- Every schema change is a migration with a written rollback, tested both ways.
- Index every foreign key and every column used in a filter or sort; check slow queries with EXPLAIN.
- Use a connection pool; never keep per-user state on a pooled connection between requests.

## 4. Web and app rules (Next.js and React Native)
- No request waterfalls: start independent data fetches together, not one after another.
- Keep the first screen light: load heavy parts (video player, editors, charts) only when needed.
- Fetch data on the server where possible; send the client only what the screen shows.
- Media bytes go straight from the client to the private media edge, never through the API.
- Every screen has visible loading, empty and failure states. Nothing fails silently.
- On sign-out or account switch, clear pending uploads, drafts and cached private data.

## 5. Done means proven
For every capability, hand me before calling it done:
- the change list (files, tables, endpoints, screens)
- the migration and its rollback
- the test record: every test name with pass or fail, and how it was run
- the visible failure state for each thing that can go wrong
- proof that a second account on the same device cannot see or reuse the first account's data
Never say "done", "fixed" or "working" without the command output that shows it.
If a test fails 3 times on the same point, stop and explain what is blocking.

TRY build rules for Emergent (paste at the top of every build session)
