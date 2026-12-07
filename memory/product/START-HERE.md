# START HERE: Tribe skills and plan bundle

> **NEWEST (2026-12-07 evening): read `try/README.md` FIRST.** It holds:
> - the owner's verbatim golden rules;
> - the four-feature focus;
> - Android first;
> - the 100-phase plan.
>
> It supersedes everything below where they differ. These rules must be copied into every memory and every fork.

> **Forked or new chat? Read `HANDOFF.md` first.** It is the canonical resume point (rewritten 2026-12-06): the mission, the golden-rule index, the after-fork checks, what is done and what is left, and the exact next step. The sections below are older notes on moving the bundle between jobs; where they differ, `HANDOFF.md` wins.

This bundle holds **everything** built in the first Tribe chat:
- the token-lean working method
- 8 project skills and their index
- the owner's golden rules
- the team rules
- the college-social research
- the complete Tribe 1–100 and AItools A–Z plan
- the decision log
- the specs for Tribe 1–3
- the current status

`MANIFEST.md` lists every file with its line count and SHA-256, so you can check that nothing is missing.

---

## A. Steps for the owner (simple)

**Way 1 · GitHub (recommended, keeps the folder structure)**
1. In the current chat, open **Save → Save to GitHub**. Choose a repo and branch, then press **Save to GitHub** (needs Standard plan or higher).
2. On GitHub, check that `memory/product/START-HERE.md` is there.
3. For a new job: on the home page press **+ → Import from GitHub**, choose the same repo and branch, then press **Import**.
4. As the first message in the new chat, paste the text from `PASTE-PROMPT.md`.

**Way 2 · Download (works on any plan)**
1. Open the download page: `<preview-url>/api/v1/export/`.
2. Download `tribe-skills-bundle.zip`, which has everything, and `ALL-SKILLS-ONE-FILE.md`, which has all the skills and rules in one file.
3. In the new job, put the zip's contents into the folder `/app/memory/product/` (for example with the **Code → VS Code** editor), then paste `PASTE-PROMPT.md`.

**Short version:** do the GitHub push → in the new job choose Import from GitHub → paste the `PASTE-PROMPT.md` text as the first message. That's all. If GitHub isn't available, download the zip from the download page.

---

## B. Instructions for the agent in the new chat

1. This bundle must live at **`/app/memory/product/`**. Every path inside it assumes that root. If it is somewhere else, move it there first and verify with `MANIFEST.md` (check the SHA-256 values in code).
2. **Read in this order and nothing more until the task needs it** (lean-context rule 1):
   1. `golden-rules.md`: the owner's rules. They override everything.
   2. `lean-context/SKILL.md`: the working method. Set it up once with `ctx.py`.
   3. `lean-context/team-rules.md`: how the orchestrator, builders and testers apply it.
   4. `skills/INDEX.md`: which skill to load for which job. Load a skill only when its job is in play.
   5. `plan/README.md`: the master guide, if the task is Tribe or AItools.
   6. `plan/STATUS.md`: where the work stopped and the exact next action.
   7. `plan/02-decision-register.md`: decisions already made under the owner's full delegation. Don't re-ask them.
3. **Owner delegation:** the owner gave full authority and does not want questions (golden rule 7). Decide, record the reason in the decision log, continue pocket by pocket, and stop only at clean checkpoints.
4. **Nothing in this bundle is a secret.** Secrets, environment variables and database data never travel in a bundle or a GitHub push. Set them up again with the platform's secret tools.
5. **The source books** (the owner's 4 PDFs: two Tribe volumes and two AItools books) are not inside this bundle because of their size. The plan cites them by page (AR, PB, AB, AP). The generated pocket and tool cards (`plan/tribe/pockets/`, `plan/aitools/tools/`) already hold their exact text. If the owner re-uploads the PDFs, extract them to text with page markers before reading.
6. **Code that already exists in the Tribe repository** (harness `backend/tests/harness/`, fixtures `backend/modules/platform_evidence/`, evidence `docs/evidence/`, decision records `docs/decisions/`) travels with the GitHub push, not with this bundle.

## C. What each folder is

| Path | What it is |
|---|---|
| `golden-rules.md` | Owner rules 1–7 |
| `lean-context/` | `SKILL.md` (method), `ctx.py` (helper: capped output, masking, polling, notes, change tracking, reusable scripts), `team-rules.md` |
| `skills/` | `INDEX.md` + tribe-design, expo-engineering, react-web, build-method, app-security, design-review, media-video, skill-authoring |
| `research/` | College social apps around the world: best practices |
| `overview.md` | Formal Tribe requirements |
| `phase1/`, `phase2/`, `phase3/` | Specs for Tribe 1, 2 (both completed) and 3 (ready) |
| `plan/` | Master guide, source digest, decision register, Emergent fit, pocket method, status, Tribe roadmaps + 240 pocket cards + traceability, AItools A–Z + 5 gates + 96 tool cards |
| `ALL-SKILLS-ONE-FILE.md` | Every skill, rule and `ctx.py` in one file, for quick reading or copy-paste |
| `MANIFEST.md` | File list, line counts, SHA-256 |
