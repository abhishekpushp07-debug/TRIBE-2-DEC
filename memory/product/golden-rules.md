# Golden rules (from the user; they override every skill)

1. **Small, perfect pockets.** Work in small, self-contained pieces. Editing one pocket must never affect or disturb another.
2. **Don't rush. Give your best.** Quality over speed, every time.
3. **Be very sensitive to what is already built.** Never break, rewrite or "clean up" working parts outside the current pocket.
4. **Lightest, most efficient, most powerful, ultra-capable.** Lean code, lean dependencies, lean context; full capability.
5. **It must be perfect.** Nothing is called done without evidence.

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
- Every new dependency needs a reason in the handback. Prefer what the stack already has.
- No dead code, no speculative features (YAGNI). Only confirmed scope.

**Definition of perfect**
- All journeys for the pocket pass with evidence.
- Design review >= 16/20 with no P0/P1.
- No console errors.
- Security checklist items for the touched area verified.
- Every earlier pocket still green.
