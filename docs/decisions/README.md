# Decision records

This folder holds one short record for each decision where the build differs from the books, or where a choice needs to be remembered (`plan/03-emergent-fit.md` §6). Records are plain Markdown and live next to the code they govern.

## File name
`NNNN-short-kebab-title.md`. `NNNN` is the next free four-digit number and is never reused.

## Format (every record has all of these)
```
# NNNN · Title
- Status: Proposed | Accepted | Superseded by NNNN | Deprecated
- Date: YYYY-MM-DD (UTC)
- Deciders: who decided, and who approved
- Pocket / phase: e.g. Tribe 2 P0
- Supersedes: NNNN (only if it replaces an earlier record)

## Context
What forced a decision: facts, with their evidence labels (observed / reported / inferred) and links to evidence.

## Decision
What we do, stated so a tester can check it.

## Consequences
What becomes easier, what becomes harder, any risk we accept, and how to roll back.
```

## Rules
1. **Supersede, never delete.** A decision is changed only by writing a new record that says `Supersedes: NNNN`. The old record stays in place. Its Status line changes to `Superseded by MMMM`, and that is the only edit an accepted record ever gets.
2. **No silent edits.** Apart from the Status line in rule 1, the body of an accepted record is never rewritten. Fixing a typo is allowed, and the commit message must say so.
3. **Evidence, not claims.** The Context links to evidence in `docs/evidence/`. A decision that rests on something unproven says so and names the phase that will prove it.
4. **Hygiene.** No secrets, tokens, URLs, emails, phone numbers or personal data. The harness scans this folder on every run (`backend/modules/platform_evidence/hygiene.py`).
5. **Owner decisions.** Product and policy decisions D-01 … D-25 live in `memory/product/plan/02-decision-register.md`. A record here may cite them but does not replace them.

## Index
| No. | Title | Status | Date |
|---|---|---|---|
| 0001 | Evidence harness design | Accepted | 2026-12-03 |
| 0002 | OpenAPI served at `/api/openapi.json` | Accepted | 2026-12-03 |
| 0003 | Owner download page for the skills and plan bundle | Accepted, superseded in part by 0003a | 2026-12-03 |
| 0003a | Export page serves on preview hosts only | Accepted | 2026-12-03 |
| 0004 | Runtime capability probes: module, mounts and gates | Accepted | 2026-12-03 |
| 0005 | D-01 confirmed for preview: embedded outbox + fenced relay | Accepted | 2026-12-03 |
| 0006 | Storage fallback: backend-proxied reads, app grants, soft-delete | Accepted | 2026-12-03 |
| 0007 | Server-side feature flags: one registry, fail-closed evaluation, Ed25519-signed /flags | Accepted | 2026-12-03 |
| 0008 | Release engineering pipeline: freeze, candidate, compatibility, canary, rollback, close-out | Accepted | 2026-12-03 |
| 0009 | Integration seams: provider registry, verified webhooks, rotation, outbound client, kill switch, custody | Accepted | 2026-12-03 |
