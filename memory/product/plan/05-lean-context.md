# Lean context playbook (owner, 2026-12-05; D-75)

Source: Anthropic, "Code execution with MCP" (Nov 2025). In one Drive → Salesforce job, context fell from 150K to 2K tokens.
**Rule: every byte that enters a context must be one the answer needs.**
It applies to E3, the builder, the web specialist and the tester. It serves golden rule 4 (lean context) and rule 5 (evidence).
Every builder and tester brief carries the short form (the "Brief block" at the end).

## 1. Load only what the step needs
- **E3:** for a deferred tool, use `tool_search` with `select:<name>` only. Load a skill only when its file type or task is in play.
- **Builder:** start from the pocket's `HANDOVER-*.md` and the named REQ and JRN IDs. Never explore the whole repo "just in case".

## 2. Read in slices, never twice
- Use `rg -n`, `wc -l`, `sed -n 'a,bp'` or `view_file` with a range. No whole-file `cat` on big files, and no whole docs when one section is named.
- Keep a scratch note with path:line pointers instead of re-reading. Handover files are the shared form of that note.

## 3. Filter in code, show the minimum
- End every shell command whose output can grow with `| tail -c 3000` (or `head -c`).
- Pytest: run with `-q`, and print only the summary line and the failure ids: `... 2>&1 | tail -n 15`.
- JSON and reports: print only the needed keys with `python3 -c` or `jq`, never the whole document.
- Totals, rankings and comparisons are computed in code, never estimated in prose.

## 4. Loops live in code
- For N items, write one script that handles all N, not N tool calls.
- To wait for something, poll inside one foreground command with a bounded timeout, then print one result line.

## 5. Mask personal data
- Emails and phone numbers never enter chat, logs, evidence or reports. Print `[EMAIL_1]`-style placeholders. Real values stay in the sandbox or the sink.
- Secrets never enter any context.
- This adds no new behaviour. It is the existing evidence-hygiene rule applied to working output.

## 6. Save what works
- Reusable helper scripts for the agents' own work live in `/tmp/lean/`.
  - Never under `backend/`, because uvicorn's reload watches it and tests forbid writes there.
  - Never in app code, and never committed.
- Patterns worth keeping go into the pocket's handover file, so the next fresh builder reuses them instead of rediscovering them.

## Big jobs
- Turn the request into 3–6 checks (a count, a test, a number) before building. Prove each with a real run.
- After 3 failed tries on the same check, stop and explain. Never retry until green.
- Bulk reading goes to `explore_agent`. Ask for 30 lines or fewer, with path:line pointers.
- When a builder's context runs low: commit at a clean point, write a `HANDOVER-*.md` with verified entry points, and stop. Never split a pocket across a compaction.
- **Claim labels in reports:** each claim is **measured** (a run or number you can show), **inferred** (a reasoned conclusion) or **guessed**. A guessed claim is not done.

## Anti-patterns (stop if you catch yourself)
- Printing a whole file, DataFrame, OpenAPI document or JSON report.
- One tool call per row or per file.
- Pasting raw tool output back into a report or a chat reply.
- Re-reading a file or guide already read in the same context.

## Deep audit method (for the owner's future audit; starts only when the owner says)
1. **Index in code first.** `rg --files | wc -l`, line counts per folder, and `rg -n` for the risk patterns (PII, `@`, secrets, broad excepts, direct collection access, unbounded queries). The output is one ledger CSV: path, lines, read status, ranges read, findings. It lives in `/tmp/lean/audit/` and is copied into evidence only when hygiene is clean.
2. **Open only the hotspots** the ledger flags. Hand bulk reading to `explore_agent` and ask for 30 lines or fewer with path:line pointers.
3. **One rubric score per phase or Tribe.** Every finding has a severity, a path:line pointer and a claim label (measured, inferred or guessed).
4. **State coverage honestly.** Report what was read in full, in part, or not at all. A part that was not read is never called clean.
5. **Read-only.** No app change, load run or deploy without the owner's separate go-ahead.

## Canonical sources (golden rule 8)
- The owner's original lean-context skill from 2026-12-03, `memory/product/lean-context/` (SKILL.md, ctx.py, team-rules.md), is the canonical method and helper.
- This file only adapts it to this harness. Where they differ on harness specifics (paths, timeouts, tools), this file wins. Everywhere else the skill wins.
- `lean-context/ctx.py` is the canonical helper. The short copy below is a fallback for agents that cannot read that path.

## Step 0 helper: `/tmp/lean/ctx.py`
Each agent writes this file at the start of its session. It is a sandbox helper: never in app code, never under `backend/`, never committed. Use it with `import sys; sys.path.insert(0, "/tmp/lean"); from ctx import *`.
```python
import json, re, time
from pathlib import Path
MAX = 2000
VAULT = Path("/tmp/lean/pii_vault.json")
def cap(text, n=MAX):
    s = str(text); return s if len(s) <= n else s[:n] + f"\n...[cut {len(s)-n} chars]"
def peek(path, n=3):
    import pandas as pd; p = Path(path)
    df = (pd.read_excel(p) if p.suffix in (".xlsx", ".xls") else
          pd.json_normalize(json.loads(p.read_text())) if p.suffix == ".json" else pd.read_csv(p))
    print(cap(f"{p.name}: {df.shape[0]} rows x {df.shape[1]} cols\ncols: {list(df.columns)}\n{df.head(n).to_string()}"))
    return df
def show(df, n=5, cols=None):
    v = df[cols] if cols else df
    print(cap(f"{len(df)} matching rows; first {min(n, len(df))}:\n{v.head(n).to_string()}"))
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
_PHONE = re.compile(r"(?:\+91[\s-]?)?\b[6-9]\d{9}\b")
def mask(text):
    v = json.loads(VAULT.read_text()) if VAULT.exists() else {}
    rev = {r: t for t, r in v.items()}
    def sub(kind):
        def f(m):
            r = m.group(0)
            if r not in rev:
                t = f"[{kind}_{sum(k.startswith('['+kind) for k in v)+1}]"; v[t], rev[r] = r, t
            return rev[r]
        return f
    out = _PHONE.sub(sub("PHONE"), _EMAIL.sub(sub("EMAIL"), str(text)))
    VAULT.parent.mkdir(parents=True, exist_ok=True); VAULT.write_text(json.dumps(v)); return out
def unmask(text):
    for t, r in json.loads(VAULT.read_text()).items(): text = text.replace(t, r)
    return text
def poll(check, every=5, timeout=280):
    end = time.time() + timeout
    while time.time() < end:
        r = check()
        if r: return r
        time.sleep(every)
    return None
```
- **Harness limits:** one foreground command waits at most about 290 s, so keep `poll` under 280 s per call. Background jobs die after the agent's turn.
- **What `unmask` is for:** only for writing a final file inside the sandbox. Evidence and reports stay masked.

## Brief block (paste into every builder and tester brief)
```
LEAN CONTEXT (D-75, plan/05-lean-context.md):
- Read only the handover and the named REQ/JRN; rg -n plus line ranges; never re-read; no cat of big files.
- Cap output: | tail -c 3000. Pytest: -q ... | tail -n 15. JSON: print only the needed keys.
- One script for N items; poll in one bounded command; helpers in /tmp/lean/ (never under backend/, never committed).
- No emails, phones or secrets in output: use placeholders.
- Label report claims measured / inferred / guessed; 3 failed tries on one check, then stop and explain.
- Context low: commit at a clean point, write HANDOVER-*.md, stop.
```
