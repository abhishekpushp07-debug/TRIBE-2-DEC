# Golden rules (from the user; they override every skill)

> **NEWEST, READ FIRST (owner, 2026-12-07 evening): open `try/README.md` before anything else.** It holds the owner's verbatim golden rules:
> - always be sensitive to what you are building or have built;
> - very small, perfect pockets;
> - never rush;
> - never stop work in the guise of a question;
> - ask the owner at the next visit, and keep every question in `try/VISIT-LIST.md`.
>
> It also holds the focus on four features (the engine, Classes, Micro-drama, Fan club; Android first), the 100-phase plan with at least A–Z pockets per phase, and the order of authority. **These rules must be copied into every memory and every fork.**

> **Read `DIAMOND-RULES.md` first (owner, 2026-12-07).** The owner's Diamond rules rank above these golden rules. Where the two conflict, the Diamond rules win (D-120).

1. **Small, perfect pockets.** Work in small, self-contained pieces. Editing one pocket must never affect or disturb another.
2. **Don't rush. Give your best.** Quality over speed, every time.
3. **Be very sensitive to what is already built.** Never break, rewrite or "clean up" working parts outside the current pocket.
4. **Lightest, most efficient, most powerful, ultra-capable.** Lean code, lean dependencies, lean context; full capability.
5. **It must be perfect.** Nothing is called done without evidence.
6. **World-class bar (owner, Dec 2026).** Aim beyond Instagram/YouTube level in tech, UI, UX, database, server and cache.
   Consistency, elegance, efficiency and capability matter more than time. One pocket at a time, never rush.
   The bar is met by measured evidence, never by claims.
7. **Full delegation (owner, 2026-12-03).** E3 makes every project decision without asking the owner. Each decision is recorded with its reason in `plan/02-decision-register.md`.
   - The only planned stop is **one pause** at a clean checkpoint, so the owner can upgrade resources. After that, work continues phase by phase without pausing.
   - Steps that need the owner's own accounts, money, real data or legal sign-off are prepared as ready-to-sign sheets when their phase arrives. They are never faked.
8. **Canonical form, always (owner, 2026-12-03).** Every fact has exactly one canonical representation and one source of truth:
   - **IDs:** opaque, immutable, one format per kind.
   - **Times:** UTC, ISO-8601, stored once, formatted only at the edge.
   - **Emails, domains, college names:** normalized once on write (lowercase, Unicode NFC, trimmed). Aliases map to one canonical record.
   - **Money and units:** integers in the smallest unit.
   - **API shapes:** a single schema per resource. Errors in the one RFC 9457 shape.
   - **Config and flags:** one registry, no duplicates.
   - **The foundation must not be rushed:** correctness, security and efficiency come before speed of delivery.

## How we enforce them (E3 + builder + tester)
**What a pocket is**
- One feature slice with its own folders: mobile `src/features/<pocket>/`, backend `modules/<module>/` (router, service, repo,
  contracts, tests) + its own records (collections or tables, per decision D-01), plus its own tests and saved browser checks.
  Module map: `plan/03-emergent-fit.md` §4. Full method: `plan/04-pocket-method.md`.
- A pocket may read **shared contracts** (theme tokens, API client, auth context, shared types) but never edit them.
- Changing a shared contract is its own pocket. It needs a stated reason, an impact list (which pockets use it) and a
  regression run of every pocket that uses it.

**How a pocket is built**
- Before starting: list the files the pocket will create or touch. Anything outside the list needs a ruling first.
- During: targeted edits only. No refactors, renames, formatting sweeps or dependency upgrades outside the pocket.
- After: the pocket's own checks pass **and** every earlier pocket's saved checks are re-run by name and still pass.
- One git commit per finished pocket, so each pocket has a clean rollback point.

**What the pocket's API must look like**
- New endpoints are additive (`/api/v1/<module>/...`). Existing response shapes never change without a versioned ruling.

**Lightness**
- "Do not trust" (owner, 2026-12-06): no claim from a builder or a specialist counts until it is verified.
  - E3 spot-checks every pocket report itself: the commit exists and touches only the allowed paths, `contract check` gives `[]`, and the numbers are in the evidence files.
  - An independent tester checks every phase.
  - Anything unverified is reported as unverified.
- Every new dependency needs a reason in the handback. Prefer what the stack already has.
- Lean context (owner, 2026-12-05): every byte that enters an agent's context must be one the answer needs. Read in slices, filter in code, loop in code, mask personal data, save what works, and label claims measured / inferred / guessed. Playbook: `plan/05-lean-context.md`; every brief carries its Brief block.
- No dead code, no speculative features (YAGNI). Only confirmed scope.

**Definition of perfect**
- All journeys for the pocket pass with evidence.
- Design review >= 16/20 with no P0/P1.
- No console errors.
- Security checklist items for the touched area verified.
- Every earlier pocket still green.
