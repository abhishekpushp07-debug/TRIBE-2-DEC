---
name: skill-authoring
description: Use when creating, improving or saving a reusable skill (SKILL.md) from work that succeeded, for Tribe or any later project.
---

# Skill authoring

Sources: obra/superpowers writing-skills, anthropic skill-creator, samber skill-progressive-disclosure-design.

## Structure
- A folder with `SKILL.md`, plus `references/` (heavy detail, loaded on demand), `scripts/` (code run through an interpreter, e.g.
  `python scripts/x.py`) and `assets/` if needed.
- Frontmatter has `name` and `description` (<= 1024 chars, third person). The description says **when** to use it ("Use when…")
  with trigger words and symptoms. It never summarizes the workflow, or the agent will follow the summary instead of the file.
- Progressive disclosure: metadata ~100 words, body < 500 lines, references only when needed. A reference over 300 lines gets a table of contents.
- Every paragraph must justify its token cost. Numbers and checklists over prose. No narrative examples.

## Match the form to the failure
- A rule broken under pressure: a prohibition + a rationalization table ("excuse → reality") + red flags.
- Output in the wrong shape: a positive recipe or template, not a list of don'ts.
- A required element keeps going missing: a REQUIRED template slot.
- Don't add exemption clauses; they reopen negotiation.

## Test it like code
1. **Red:** run the task without the skill and record what goes wrong, with the agent's excuses verbatim.
2. **Green:** write the minimum skill that fixes exactly those failures.
3. **Refactor:** rerun, close new loopholes, rerun. Variance across runs means the wording isn't binding yet.
- Keep test prompts in `evals/evals.json`. For trigger quality, test ~10 should-trigger and ~10 near-miss prompts.
- Until a skill has been used in a real run, label it "inferred, not yet proven".

## Saving (lean-context rule 6)
- In a session: `keep(name, code, doc)` writes the script plus a one-line index entry.
- Across sessions: Claude Code `~/.claude/skills/<name>/`; claude.ai custom skill upload; Emergent: keep it in a GitHub repo
  and point the first message at it.
