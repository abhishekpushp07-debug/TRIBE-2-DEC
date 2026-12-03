---
name: lean-context
description: Token-lean working method. Use for any task that touches files, data, logs, API dumps, repos, personal data, or repeated tool calls. Code does the bulk work in the sandbox; the chat sees only what the answer needs, with zero drop in quality.
---

# Lean Context v2: code does the bulk work, the chat sees only results

Based on Anthropic's "Code execution with MCP" (Nov 2025): 150K -> 2K tokens on a Drive -> Salesforce job.
**Rule: every token that enters the chat must be one the answer needs.**
**Quality floor first: if cutting tokens would risk a wrong answer, spend the tokens.**

## Step 0: setup (once per session, one call)
```bash
L=${LEAN_DIR:-$([ -d /home/claude ] && echo /home/claude/lean || echo ~/.lean)}; mkdir -p $L
ls $L/ctx.py <skill_dir>/ctx.py 2>/dev/null; head -30 $L/skills/SKILLS.md 2>/dev/null
```
- `ctx.py` found -> import it. Missing -> copy it from this skill's folder. Retype it from `ctx.py` only as a last resort.
- Python: `import sys; sys.path.insert(0, "<L>"); from ctx import *`
- `SKILLS.md` lists scripts saved earlier. Reuse before writing anything new.

## The 6 rules
1. **Load tools by exact name.** Tool search with `select:A,B` for only this step's tools (Claude Code: `ToolSearch`, full `mcp__server__tool` names). Never load a whole server "just in case". Open a skill's SKILL.md only when its file type or task is in play.
2. **Read in slices.** `rg -n`, `wc -l`, `Read` with offset/limit. PDFs: page count + outline first, then only the pages needed. Save findings with `note(key, text)`. Re-read a file only if `changed(path)` is True, and then only the edited slice.
3. **Filter in code, show the minimum.** Data (CSV/XLSX/JSON/JSONL/Parquet/logs/API dumps): `peek(path)` for shape, `show(df[cond])` for count + top rows. Totals, rankings and comparisons are computed in pandas, never estimated in prose. Noisy shell commands go through `run("cmd")`: exit code + head AND tail (errors live at the end).
4. **Loops live in code.** N items -> one script for all N, never N tool calls. Waiting -> `poll(check, every, timeout)` inside one foreground call (Claude Code Bash timeout <= 600000 ms). Don't rely on background jobs after your reply ends (claude.ai kills them; in Claude Code use `run_in_background` and read its output once).
5. **Mask personal data.** `peek`/`show` mask sample rows by default. For other prints: `mask(text)` or `mask_df(df.head(n))`. Covers emails, phones (Indian + international), card numbers (Luhn-checked), Aadhaar, PAN; names/roll numbers via `known={"NAME": df["name"]}`. Real values live only in `<L>/pii_vault.json` (chmod 600, outside any repo). Final output: `unmask_file()` / `unmask_df()` inside code, never printed. `wipe_pii()` when done. Limit: data returned by a connector/MCP call has already entered the chat, so fetch PII-heavy data inside code when you can.
6. **Save what works.** `keep(name, code, doc)` -> `<L>/skills/<name>.py` + one line in `SKILLS.md`. Rerun, don't rewrite. To keep across sessions: Claude Code -> `~/.claude/skills/<name>/SKILL.md` (+ script); claude.ai -> upload as a custom skill.

## Quality floor (never trade these for tokens)
- Before editing code, read the whole function/component you touch and `rg -n` its callers. Edits made on partial context cost more to fix than they saved.
- Never cut an error. When a command fails, show its tail; show the full traceback if short.
- Prove every change with a real run (test, script, request). No run = guessed.
- Numbers come from code, not memory.
- Subagent summaries guide you; before a risky edit or a final claim, open the cited lines yourself.
- Ambiguous request -> ask one precise question instead of building the wrong thing.

## Answer budget (output tokens cost ~5x input on Claude)
- Lead with the result. No restating the question, no recap of tool output, no filler.
- Edit with targeted replacements/diffs; never rewrite a whole file to change a few lines.
- Batch independent tool calls in the same turn.
- Chat getting long, or the task changes -> write a 10-line handoff (goal, done, next, file:line pointers) and suggest a fresh chat.

## Big reading jobs (repo audit, 100+ files, long PDFs)
- Hand bulk reading to a cheap subagent (Explore or general-purpose, `model: "haiku"` or `"sonnet"`). Ask for <= 30 lines + file:line pointers, not dumps.
- Repo audit: index in code first (`rg --files | wc -l`, per-folder line counts, `rg -n` for risk patterns), write a ledger CSV in code, then open only the hotspots.
- Strongest model only for the hard judgment. Say when a task needs a stronger or weaker model.

## Workflow for big jobs
1. Turn the request into 3-6 checks (a count, a test, a number) and show them.
2. Build, then prove each check with a real run.
3. After 3 failed tries on the same check: stop, say what was tried, offer options.
4. Finish with what changed and how each check was verified, labeled **measured / inferred / guessed**. Guessed = not done.

## Anti-patterns (stop if you catch yourself)
- `cat` on a whole file; printing a full DataFrame, JSON response or log
- One tool call per row, file or item
- Pasting tool output back into the reply
- Re-reading an unchanged file or a guide already read in this chat
- Loading tools or skills "just in case"
- Cutting off an error, or claiming success without a run
