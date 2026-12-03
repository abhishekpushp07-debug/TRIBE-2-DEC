# 04 · Pocket method: how every piece is built, proved and released

This method is the same for all 100 Tribe phases and all 96 AItools tools. Sources: PB p.5–8, 18–28; AR p.113–115; AP p.4–8, 21–25; `../golden-rules.md`.

---

## 1. Units of work

| Unit | Tribe | AItools |
|---|---|---|
| Programme | Tribe 1–100 | Phases A–Z |
| Smallest buildable unit | **Pocket** (CS-001 … CS-240): one behaviour, one owner, one reversible diff | **Tool** (96): one workflow contract |
| Steps inside the unit | 5 pocket steps (§2) | 5 gates (`aitools/21-five-gates.md`) |
| Evidence | One ledger row per pocket | One evidence record per tool |

## 2. The five pocket steps (PB p.8)

| Step | Output | Exit test |
|---|---|---|
| 1 · Scope | Actor, operation, expected state, file/module boundaries, dependencies, rollback | One observable behaviour. Fixtures and unknowns written down |
| 2 · Design | Data, realtime and projection flow, policy checks, compatibility, migration or flag | Main and failure paths. Deterministic writes. Audit where warranted |
| 3 · Implement | Tested product-path diff, real behaviour, actionable error state | One normal entry point works with valid data |
| 4 · Independently verify | Synthetic cross-scope tests, concurrency, old-route regression, device evidence | Candidate meets the exact scope and the policy floors |
| 5 · Release check | Clean build, rollout and rollback proof, final commit, operational owner | Approved target and exact admission result |

**Rules**
- A passing mock is local progress only. *Completed* means the real entry point and the operational proof passed on the final commit (PB p.8).
- Every new pocket starts **flag-off** and is checked at the **server** boundary, not just hidden in the UI (PB p.26).
- Schema and API changes are **additive**. An additive change gets an earlier pocket. A cross-feature acceptance test gets a later pocket (AR p.6).
- Rollback means turning off a flag or a route. Never rely on deleting a migration (AR p.6).

## 3. Isolation rules (owner's golden rules + books)

1. **Before starting**, list every file the pocket will create or touch. Anything else needs a ruling.
2. Only the pocket's own module folder may be edited (`03-emergent-fit.md` §4).
3. **Shared contracts** (design tokens, shell registry, flags, actor context, API protocol, outbox, storage grants, audience policy, campus, Tribes, notify) are changed only by a dedicated shared-contract pocket. That pocket states the reason, lists affected pockets, and re-runs all their checks.
4. No refactors, renames, formatting sweeps or dependency upgrades outside the pocket.
5. **One commit per finished pocket**, so each pocket has a clean rollback point.
6. After each pocket, its own checks pass **and** every earlier saved check is re-run by name and still passes.
7. Each new dependency needs a written reason. Prefer what the stack already has.
8. **Three failed attempts at the same problem → stop and ask the owner** (owner rule). The orchestrator sends at most two fix rounds before escalating.

## 4. Release labels

**Pocket labels (PB p.8)**

| Label | Meaning |
|---|---|
| Planned | Pocket scope and owner recorded |
| In progress | Branch and contract agreed |
| Implemented | Feature works through the normal approved entry point |
| Verification pending | Acceptance proof beyond implementation remains |
| Completed | Exact candidate passed all applicable pocket steps |
| Released | Authorized target enabled and post-release smoke observed |
| Blocked | Specific failed dependency, with saved reproduction and next step |

**Feature gate (AR p.24):**
- *Prototype*: observed with fixtures.
- *Pilot*: restricted to named wave conditions.
- *Released*: verification and operations evidence plus rollback.
- A button that exists, an empty UI, or a webhook with no operations evidence does **not** count.

**Service status ladder (AR p.115):** synthetic development → internal tested → closed pilot → region-approved pilot → approved public → paused.

## 5. Evidence ledger row (PB p.8)

One row per pocket, stored in `docs/evidence/tribe/pockets/<CS-id>/ledger.md`. Fields:

`ID · Tribe phase · source phase · release wave · title · owner · actor · precondition · baseline commit · candidate commit · flags/config · scope files · fixture hash/version · test command + exit code · proof links · accepted risk · rollback · label`

**Clean report categories (PB p.22):**
- Missing access
- Unknown behaviour
- Test failure
- Expected denial
- Passed

"Skipped" is never "Passed".

**Evidence levels:** Source · Local · Staging · Production read-only · Production canary (`03-emergent-fit.md` §5).

## 6. Owner authority (PB p.5) and the founder approval sheet (PB p.22–23)

| Action | Approval needed before execution |
|---|---|
| Read the repository or run synthetic local tests | Named repository and authorization |
| Preview change or synthetic fixture in staging | Environment, account, visibility, fixture data, cost ceiling |
| Create external resources or enable billed providers | Account/project, region, cost ceiling, resource type, owner, expiry |
| Run a staging load test | Target, dates, rate/concurrency cap, data class, stop switch |
| Move production traffic, publish, submit to stores | Channel, cohort, commit, window, rollout and rollback owner |
| Change dating eligibility, identity handling or moderation policy | Policy owner, markets, rule version, legal/store review |
| Change UGC retention or inspect sensitive reports | Approved procedure, reviewer role, least data, audit |
| Import or touch real student data | Purpose, fields, environment, data steward, retention |
| Move or remove real production data | Irreversible-action acknowledgement, tested recovery, approval |

**Founder approval sheet (one screen, plain words):**
- What changes for students
- Where it happens
- Account and real money (provider, unit, predicted range, hard ceiling, who watches it)
- Student data class
- Evidence that exists, what is missing, and one expected consequence
- Stop rules with a named operator
- After the trial: review time, then release, revert or defer, plus resource clean-up
- Show both a "Preview only" option and the specific live step

Approval is recorded with an ID, a date and the approver. Reading the note, a calendar date or a passing preview is **not** approval.

## 7. Test kinds and what to keep (PB p.23–24)

| Test kind | Proof to retain |
|---|---|
| Ordinary correctness | Expected vs actual result of a real journey with synthetic data |
| Negative permission | Denial, minimal response, and no side effect across all surfaces |
| Capacity | Synthetic mix, intended vs actual rates, percentiles, resources, stop limits |
| Failure recovery | Component paused in scope, restoration, lag, dedupe, final state |
| External integration | Consented test project, scope, fixtures, outputs, revoke/cleanup |

**Fixture naming:** content-neutral markers such as `CAMPUS_B_PRIVATE_001`. Never real IDs, confession text, chats or documents.

**Actor matrix (PB p.18), used by every privacy-touching pocket:**
1. Public guest
2. Same-campus active member
3. Verified member of another campus
4. Same Tribe, other campus
5. Ordinary contact
6. Blocked actor
7. Moderator
8. Steward
9. Eligible adult (dating)
10. Unknown age
11. Restricted market
12. Expired eligibility
13. Old client

**Enforcement points to check:** mutation, stored state, projection, direct read, cached delivery, search, notifications, realtime, logs, exports.

## 8. How one Tribe phase runs on Emergent (orchestrator loop)

1. **Before kickoff**, the orchestrator writes `/app/memory/product/phase<N>/requirement.md` and `journeys.md`. They come from the roadmap entry, the pocket file `plan/tribe/pockets/tribe-<NNN>.md`, and what earlier phases actually delivered.
2. **Kickoff:** one complete brief goes to the builder (`mobile_dev`, Expo). It covers scope, the paths to read first, the module boundary, flags off, OpenAPI at `/api/openapi.json`, synthetic fixtures only, and one commit per pocket.
3. **The builder** runs pockets **in listed order**, each through its 5 steps, and saves ledger rows.
4. **Independent check:** after the phase, `e2e_tester` verifies at most 8 acceptance rows per run (one per journey), with seed facts and declared deviations. Blocked or unexecuted rows are **not** passes.
5. **Fix loop:** failures go back to the builder as narrow repairs (the PB p.19 repair prompt). At most two rounds, then the owner decides.
6. **Close:** the phase is *Completed* only when every pocket is Completed or explicitly Blocked with a reason, and all earlier saved checks still pass.
7. **Report** to the owner in plain words: what's proven, what's modeled or blocked, and what needs a human device check.

Audit phases (Tribe 71–100) follow `tribe/11-roadmap-audit-071-100.md` §0. They read and test only. Any defect becomes a separate repair pocket linked to the pocket it belongs to.

## 9. Templates

### 9.1 Pocket request (adapted from PB p.8)
```
Work on <CS-id> (Tribe <N>) from <BASE_COMMIT> on <BRANCH>.
Read: plan/tribe/pockets/tribe-<NNN>.md#<CS-id>, phase<N>/requirement.md, phase<N>/journeys.md.
Entry points: <routes/screens>. Touch only: <module folders>. Records owned: <list>.
Build: <actor outcome>. Data: synthetic fixtures <namespace>. Rollout: flag <name> = off.
Preserve: <existing behaviour + saved checks>. Required failure evidence: <race case + denials>.
Apply the five pocket steps in order. If a neighbour needs a change, stop and request a shared-contract pocket.
Return: commands + exit codes, ledger row, proof links, rollback.
```

### 9.2 Resume (PB p.19)
Read the ledger, fetch the branch and commit, and keep earlier passing proof. Re-run the earliest unpassed acceptance case with its smallest synthetic proof. Continue independent pockets while an approval is blocked.

### 9.3 Repair (PB p.19)
Prove the fault in one small boundary before editing. Add a failing test if none exists. Fix, re-run the real route and its neighbours, and record before/after and whether rollback needs a migration.

### 9.4 Operator review: DMs, dating, confessions, live (PB p.19)
Before real users, check:
- age and identity eligibility
- abuse rates
- reporter confidentiality
- moderator staffing and time to action
- harm escalation
- staged limits
- audit visibility
- blocked and transferred members across devices and realtime

Give the owner the reasons any risky feature stays gated.

## 10. Definition of done (all phases)

- All phase journeys pass, with evidence, through real entry points.
- Design review score ≥ 16/20 with no P0/P1 issues (screens only).
- No console errors.
- Security checklist items for the touched area are verified.
- Every earlier saved check is still green.
- Ledger rows are complete. Flags stay off unless an approval says otherwise.
