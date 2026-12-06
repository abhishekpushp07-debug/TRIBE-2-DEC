# Lean Context: how this team applies it (Tribe and every later phase)

Source: ./SKILL.md. Same rule: every token must earn its place. Quality floor first.
**The user's golden rules (/app/memory/product/golden-rules.md) override everything here.** Work in isolated pockets,
never disturb what's built, re-run every earlier pocket's checks after each pocket.

## Orchestrator (E3)
- One source of truth: decisions live in overview.md and phase docs. Never re-paste specs into messages; send paths.
- Builders get only the current phase's requirement.md + journeys.md, never the whole product.
- Codebase questions -> explore_agent, one precise question, answer = conclusions + path:line, <= 30 lines.
- Read docs with line ranges; never re-read an unchanged doc.
- Testing: e2e_tester with <= 8 acceptance rows per call. Retests brief only the failed checks and reuse saved checks by name.
- Follow-ups to builders: targeted, one item per fix, no spec re-statements.
- Every status to the user is labeled tested / not yet verified.

## Builder rule block (included in every phase brief)
1. Read only the phase docs + the files you change. Use grep/rg and line ranges; never dump whole large files.
2. Before editing, read the full function/component + its callers (quality floor).
3. Bulk work in one script (seed data, migrations, bulk checks), never N separate calls.
4. Cap command output (head + tail); never cut the end of an error.
5. Edit with targeted replacements, not whole-file rewrites.
6. Seed and test data = fake students only. No real emails/phones in code, logs, docs or test credentials.
7. Prove with a real run before reporting. Handback <= 15 lines: status (DONE / DONE_WITH_CONCERNS / NEEDS_CONTEXT / BLOCKED),
   what changed (file paths), how it was verified, labeled measured / inferred / guessed.
8. Load only the skills the brief names, from /app/memory/product/skills/ (map in INDEX.md). Where a skill conflicts with the
   phase spec, the spec wins; report the conflict.
9. No fix without a root cause; after 3 failed fixes on the same issue, stop and report (build-method §4).

## Skills per phase type (the brief names them; nothing else gets loaded)
- Mobile UI phase: tribe-design + expo-engineering (+ app-security if it touches auth, permissions, uploads or DMs)
- Web mirror phase: tribe-design + react-web
- Backend-only phase: app-security
- UI sign-off: design-review (E3 or tester applies it to screenshots)
