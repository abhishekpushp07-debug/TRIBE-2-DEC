# ALL SKILLS AND RULES IN ONE FILE

Generated 2026-12-03 from `/app/memory/product/`. 16 files. Each file sits between `===== FILE: <path> =====` and `===== END FILE: <path> =====` lines.
To restore the folders, split on those markers in code and write each part to `/app/memory/product/<path>` (for `.py` files, drop the surrounding ```python fence). Check the results against `MANIFEST.md`.

## Contents

1. `golden-rules.md`
2. `lean-context/SKILL.md`
3. `lean-context/team-rules.md`
4. `lean-context/ctx.py`
5. `skills/INDEX.md`
6. `skills/build-method/SKILL.md`
7. `skills/tribe-design/SKILL.md`
8. `skills/expo-engineering/SKILL.md`
9. `skills/react-web/SKILL.md`
10. `skills/app-security/SKILL.md`
11. `skills/design-review/SKILL.md`
12. `skills/media-video/SKILL.md`
13. `skills/skill-authoring/SKILL.md`
14. `skills/free-assets/SKILL.md`
15. `skills/ui-libraries/SKILL.md`
16. `research/college-social-practices.md`

===== FILE: golden-rules.md =====
# Golden rules (from the user; they override every skill)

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
- Every new dependency needs a reason in the handback. Prefer what the stack already has.
- No dead code, no speculative features (YAGNI). Only confirmed scope.

**Definition of perfect**
- All journeys for the pocket pass with evidence.
- Design review >= 16/20 with no P0/P1.
- No console errors.
- Security checklist items for the touched area verified.
- Every earlier pocket still green.
===== END FILE: golden-rules.md =====

===== FILE: lean-context/SKILL.md =====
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
===== END FILE: lean-context/SKILL.md =====

===== FILE: lean-context/team-rules.md =====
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
===== END FILE: lean-context/team-rules.md =====

===== FILE: lean-context/ctx.py =====
```python
"""ctx.py - lean-context helpers (v2). Bulk work stays in code; print only what the answer needs.
Usage:  import sys; sys.path.insert(0, "<LEAN dir>"); from ctx import *
"""
import hashlib, json, os, re, subprocess, time
from pathlib import Path

__all__ = ["LEAN", "cap", "run", "load", "peek", "show", "mask", "mask_df", "unmask", "unmask_df",
           "unmask_file", "wipe_pii", "poll", "note", "changed", "keep"]

LEAN = Path(os.environ.get("LEAN_DIR") or
            ("/home/claude/lean" if Path("/home/claude").is_dir() else Path.home() / ".lean"))
LEAN.mkdir(parents=True, exist_ok=True)
VAULT, NOTES, SEEN = LEAN / "pii_vault.json", LEAN / "notes.json", LEAN / "seen.json"
MAX = 2000

def _rj(p): return json.loads(p.read_text()) if p.exists() else {}
def _wj(p, d): p.write_text(json.dumps(d, indent=1))

# ---------- output ----------
def cap(text, n=MAX, tail=600):
    """Trim long output but keep the END too (errors and totals live there)."""
    s, tail = str(text), min(tail, n // 3)
    return s if len(s) <= n else f"{s[:n - tail]}\n...[cut {len(s) - n} chars]...\n{s[-tail:]}"

def run(cmd, n=MAX, timeout=600):
    """Shell command -> prints exit code + capped stdout + stderr. Returns the exit code."""
    try:
        p = subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        print(f"timeout after {timeout}s: {cmd[:80]}"); return 124
    print(f"exit={p.returncode}\n{cap(p.stdout, n)}")
    if p.stderr.strip(): print(f"[stderr]\n{cap(p.stderr, n // 2)}")
    return p.returncode

# ---------- data ----------
def load(path, **kw):
    """csv / tsv / xlsx / json / jsonl / parquet -> DataFrame. The data stays in code."""
    import pandas as pd
    p = Path(path); s = p.suffix.lower()
    if s in (".xlsx", ".xlsm", ".xls"): return pd.read_excel(p, **kw)
    if s == ".jsonl": return pd.read_json(p, lines=True, **kw)
    if s == ".json": return pd.json_normalize(json.loads(p.read_text()), **kw)
    if s == ".parquet": return pd.read_parquet(p, **kw)
    if s == ".tsv": kw.setdefault("sep", "\t")
    return pd.read_csv(p, **kw)

def _txt(df, n, safe, known=None):
    h = df.head(n)
    return (mask_df(h.astype(str), known=known) if safe else h).to_string(max_colwidth=40)

def peek(path, n=3, safe=True, name_cols=(), **kw):
    """Shape, dtypes, null counts, n sample rows (PII-masked; name_cols=['name'] masks names too)."""
    df = load(path, **kw)
    nulls = {c: int(k) for c, k in df.isna().sum().items() if k}
    known = {"NAME": [x for c in name_cols for x in df[c]]} if name_cols else None
    print(cap(f"{Path(path).name}: {df.shape[0]} rows x {df.shape[1]} cols\n"
              f"dtypes: {df.dtypes.astype(str).to_dict()}\nnulls: {nulls or 'none'}\n{_txt(df, n, safe, known)}"))
    return df

def show(df, n=5, cols=None, safe=True, known=None):
    """Match count + first n rows (PII-masked unless safe=False)."""
    v = df[[cols]] if isinstance(cols, str) else (df[cols] if cols is not None else df)
    if not hasattr(v, "columns"): v = v.to_frame()
    print(cap(f"{len(v)} matching rows; first {min(n, len(v))}:\n{_txt(v, n, safe, known)}"))

# ---------- privacy ----------
_RX = {  # order matters: emails, then long IDs, then phones
    "EMAIL":   re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+"),
    "CARD":    re.compile(r"(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)"),
    "AADHAAR": re.compile(r"(?<!\d)[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?!\d)"),
    "PAN":     re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b"),
    "PHONE":   re.compile(r"(?<![\w+])(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,5}(?!\w)"),
}

def _luhn(x):
    d = [int(c) for c in re.sub(r"\D", "", x)][::-1]
    return 13 <= len(d) <= 19 and sum(
        v if i % 2 == 0 else (v * 2 - 9 if v > 4 else v * 2) for i, v in enumerate(d)) % 10 == 0

def _phone(x):
    d = re.sub(r"\D", "", x)
    if not 10 <= len(d) <= 15 or re.fullmatch(r"\d+\.\d+", x): return False  # skip short IDs, decimals
    return (not x.isdigit() or len(d) == 10 or (len(d) == 11 and d[0] in "01")
            or (len(d) == 12 and d[:2] == "91"))  # bare digit runs: common phone lengths only

_OK = {"CARD": _luhn, "PHONE": _phone}

def _mask(s, v, known=None, kinds=None):
    rev = {r: t for t, r in v.items()}
    def tok(kind, real):
        if real not in rev:
            t = f"[{kind}_{sum(k.startswith(f'[{kind}_') for k in v) + 1}]"
            v[t] = real; rev[real] = t
        return rev[real]
    for kind, vals in (known or {}).items():
        vals = sorted({str(x).strip() for x in vals if x is not None and x == x and str(x).strip()},
                      key=len, reverse=True)
        if vals:
            rx = re.compile(r"(?<!\w)(?:" + "|".join(map(re.escape, vals)) + r")(?!\w)")
            s = rx.sub(lambda m, k=kind: tok(k, m.group(0)), s)
    for kind, rx in _RX.items():
        if kinds is None or kind in kinds:
            s = rx.sub(lambda m, k=kind: tok(k, m.group(0)) if _OK.get(k, bool)(m.group(0))
                       else m.group(0), s)
    return s

def _vault_save(v):
    _wj(VAULT, v)
    try: os.chmod(VAULT, 0o600)
    except OSError: pass

def mask(text, known=None, kinds=None):
    """PII -> stable tokens ([EMAIL_1], [PHONE_2], [NAME_3]). Real values stay in the vault.
    known={"NAME": df["name"]} also masks exact known values (names, roll numbers)."""
    v = _rj(VAULT); out = _mask(str(text), v, known, kinds); _vault_save(v); return out

def mask_df(df, cols=None, **kw):
    """Masked copy of a SMALL frame. Mask what you print, not the whole file."""
    v, out = _rj(VAULT), df.copy()
    for c in (cols if cols is not None else out.select_dtypes(include="object").columns):
        out[c] = out[c].map(lambda x: _mask(x, v, **kw) if isinstance(x, str) else x)
    _vault_save(v); return out

def unmask(text, _v=None):
    """Tokens -> real values. Use only in code that WRITES the final output; never print it."""
    v = _v if _v is not None else _rj(VAULT)
    return re.sub(r"\[[A-Z]+_\d+\]", lambda m: v.get(m.group(0), m.group(0)), str(text))

def unmask_df(df):
    """Real values back into a frame right before df.to_excel / to_csv / upload."""
    v = _rj(VAULT)
    return df.apply(lambda col: col.map(lambda x: unmask(x, v) if isinstance(x, str) else x))

def unmask_file(src, dst=None):
    """Restore real values in a text file (csv/json/md/txt) without printing them."""
    dst = Path(dst or src); dst.write_text(unmask(Path(src).read_text())); return f"wrote {dst}"

def wipe_pii():
    """Delete the vault after the final files are written."""
    VAULT.unlink(missing_ok=True); return "vault deleted"

# ---------- loops, memory, reuse ----------
def poll(check, every=5, timeout=300, backoff=1.0):
    """Run check() until truthy or timeout. Errors count as 'not yet'. Returns result or None."""
    end, wait, last = time.time() + timeout, every, None
    while time.time() < end:
        try:
            r = check()
            if r: return r
        except Exception as e:
            last = e
        time.sleep(max(0, min(wait, end - time.time()))); wait *= backoff
    if last: print(cap(f"poll timed out; last error: {last!r}", 500))
    return None

def note(key=None, text=None):
    """Scratch memory so nothing gets re-read. note('auth', 'login: api/auth.py:40-88') saves,
    note('auth') reads one, note() lists keys."""
    d = _rj(NOTES)
    if key is None: return list(d)
    if text is None: return d.get(key)
    d[key] = cap(text, 600); _wj(NOTES, d); return "saved"

def changed(path):
    """True if the file is new or edited since the last check. Re-read only when True."""
    p = str(Path(path).resolve()); h = hashlib.md5(Path(p).read_bytes()).hexdigest()
    d = _rj(SEEN)
    if d.get(p) == h: return False
    d[p] = h; _wj(SEEN, d); return True

def keep(name, code, doc):
    """Save a working script as a reusable skill: <LEAN>/skills/<name>.py + one line in SKILLS.md."""
    d = LEAN / "skills"; d.mkdir(exist_ok=True)
    f = d / f"{name}.py"; f.write_text(code)
    idx = d / "SKILLS.md"
    rows = [r for r in (idx.read_text().splitlines() if idx.exists() else ["# Saved skills"])
            if not r.startswith(f"- {name}:")]
    idx.write_text("\n".join(rows + [f"- {name}: {doc}"]) + "\n"); return str(f)
```
===== END FILE: lean-context/ctx.py =====

===== FILE: skills/INDEX.md =====
# Skill library: index (load only what the task needs)

Built Dec 2026 from 38 user-shared sources + 7 stronger finds (about 1,100 upstream skills triaged).
**Status:** distilled from the sources and adapted to Tribe's stack. Not yet proven in a build (inferred). Phase 1 is the first real test.

## Which skill for which job
| Job | Load | Lines |
|---|---|---|
| Any session (token discipline + quality floor) | `../lean-context/SKILL.md` (+ `ctx.py` for data work) | 60 |
| Clarify, spec, brief, judge a handback, debug loops | `build-method/SKILL.md` | 75 |
| Any Tribe screen, component, copy or motion | `tribe-design/SKILL.md` | 138 |
| Expo / React Native code | `expo-engineering/SKILL.md` | 101 |
| React web mirror | `react-web/SKILL.md` (+ tribe-design) | 65 |
| Auth, permissions, uploads, DMs, moderation, config | `app-security/SKILL.md` | 73 |
| UI sign-off or "looks AI-made" | `design-review/SKILL.md` | 46 |
| User video or a launch video | `media-video/SKILL.md` | 34 |
| Saving a new reusable skill | `skill-authoring/SKILL.md` | 34 |
| Any third-party model, texture, sprite, animation, sound or music (app, game or test fixture) | `free-assets/SKILL.md` (+ `../research/free-game-assets-2026-12.md`) | 120 |
| Picking a UI library, component, animation, chart, toast or test tool; the "advisor" second-opinion method | `ui-libraries/SKILL.md` | 50 |
| How the team applies all this | `../lean-context/team-rules.md` | 31 |

## Source catalog (verdict for every repo reviewed)
**Distilled into the skills above**
| Source | Into |
|---|---|
| pbakaus/impeccable (Operate mode, craft-floor, ios, android, audit.native) | tribe-design, design-review |
| kosta4a/tactile-design (4hands.dev) | tribe-design (tokens, controls, surfaces, motion, mobile) |
| emilkowalski/skill (animate-expo, gestures, mobile-native, emil-design-eng, review-animations) | tribe-design, design-review |
| heydamir/unslop | tribe-design (direction, 9 passes, copy, details) |
| Nutlope/hallmark (Floor) | tribe-design §10-11 |
| Leonxlnx/taste-skill (House rules, Never) | tribe-design §10; marketing site later |
| samber/cc-skills frontend-design-deslop (slop checklist) + tone-of-voice | design-review, tribe-design §9 |
| anthropics/skills frontend-design, webapp-testing, skill-creator | tribe-design, react-web, skill-authoring |
| MengTo/Skills audit-ai-design-slop | design-review |
| nexu-io/open-design (mobile-onboarding, critique) | tribe-design §8, design-review |
| expo/skills (official) | expo-engineering |
| callstackincubator/agent-skills (RN best practices, RN Testing Library) | expo-engineering |
| vercel-labs/agent-skills (react-native-skills, react-best-practices, composition-patterns) + web-interface-guidelines | expo-engineering, react-web |
| obra/superpowers | build-method, skill-authoring |
| trailofbits/skills (insecure-defaults, sharp-edges, differential-review, variant-analysis, supply-chain) | app-security |
| remotion-dev/remotion + skills, heygen-com/hyperframes, browser-use/video-use, Leonxlnx/cinetic, motion-canvas, FFmpeg | media-video |

**Reviewed and parked for later** (not needed for the core build)
- **taste-skill / hallmark full flows:** marketing websites with Node + Chrome gates. Use them for Tribe's public landing page, if one is requested.
- **excalidraw/excalidraw:** an embeddable React whiteboard (MIT). A possible Tribe study-group feature, web-first. Needs approval.
- **mrdoob/three.js:** 3D on the web. Only if a 3D campus map is ever requested.
- **Forward-Future/scarlet:** a desktop video editor app for people, not an agent skill.
- **samber site-launch-checklist, deep-research, copywriting-hooks:** launch and marketing stage.
- **anthropics mcp-builder:** only if Tribe ever exposes an MCP server.

**Reviewed and skipped** (no fit for a college social app)
- **Blender:** ahujasid/blender-mcp, arjun988/blender-skills, EL4CTEO/blender-skills, Nyxera0x/blueprint, viettranx/3dviz-pro-max,
  achimala/dream-loop, princeton-vl/infinigen, agmmnn/awesome-blender.
- **Game dev:** OpenDCAI/GameFactory-3A, IvanMurzak/Unity-MCP, scenario-labs/skills, hi-godot/godot-ai, chongdashu/unreal-mcp,
  TokisanGames/Terrain3D, jrouwe/JoltPhysics, guillaumeblanc/ozz-animation, recastnavigation, zeux/meshoptimizer.
- **Everything else:** MengTo's ~240 3D/WebGL effect skills; open-design's ~560 templates (slides, posters, dashboards);
  anthropics brand-guidelines (Anthropic's own brand), theme-factory; browser-use manim-video.

## Known gaps (no source covers these; handle in phase specs)
- Feed-specific UX numbers, optimistic-update recipes for social actions, real-time chat transport, push notifications in Expo Go,
  NoSQL injection, rate limiting, upload hardening. Our rules there are marked "inferred" or [general].
===== END FILE: skills/INDEX.md =====

===== FILE: skills/build-method/SKILL.md =====
---
name: build-method
description: Use when clarifying requirements, writing phase specs and plans, briefing the builder or tester, judging a handback, debugging a failed fix, or handling review feedback on Tribe.
---

# Build method (orchestrator + builder)

Source: obra/superpowers (brainstorming, writing-plans, subagent-driven-development, dispatching-parallel-agents,
systematic-debugging, test-driven-development, verification-before-completion, receiving-code-review).
Adapted to Emergent: E3 orchestrates and never writes app code; the builder (mobile_dev / web_app_dev) writes code;
e2e_tester verifies. Pairs with lean-context.

## 1. Clarify before building
- Read what the user shared first. Never ask what they already answered.
- Ask only if the answer changes what gets built. Otherwise state the default as a correctable proposal.
- **Ruling:** batch <= 5 independent questions per ask (our tool renders a form); ask follow-ups one at a time.
- Play the request back in plain words and ask what's wrong or missing.
- Offer 2-3 real approaches with trade-offs and a recommendation, and get a pick.
- Write down as the user's only what they said; mark everything else as our call.
- **Hard gate:** nothing gets built until the user approves the plan. "Sounds good" covers only what they were shown.
- **Red flags:** "I'll fill in sensible defaults" (say them out loud) · "The spike works, keep building on it" (keeping it is a new request).

## 2. Specs and plans
- Write for a builder who has never seen the product: Goal, constraints copied verbatim, files/areas, interfaces (API shapes).
- A task is the smallest unit with its own test cycle and an independently checkable result.
- Every step has an `Expected:` outcome. Banned words: "TBD", "handle edge cases", "add appropriate validation", "write tests later".
- Add a **Review focus** line: the failure modes the spec implies but no journey tests.
- Proportion check: a plan many times longer than its spec is a transcript, so cut it.
- Split multi-subsystem work into separate phases.

## 3. Delegating and judging
- A brief carries: where the task fits (one line), the spec paths ("read this first, it is your requirements"),
  interfaces from earlier phases, rulings on ambiguity, and the handback contract.
- Hand over files, not pasted history.
- **Handback contract:** status (DONE / DONE_WITH_CONCERNS / NEEDS_CONTEXT / BLOCKED), files changed, how it was verified
  (measured / inferred / guessed), concerns, in <= 15 lines.
- Keep a rulings log in the phase docs: `Ruling: <what> — <why> — <cost if wrong>`. Don't pause the user for rulings unless
  the action is irreversible or destructive, security-sensitive, outside the project (publish, payments, emails to real people),
  or the plan is so broken that every path is a guess.
- One builder per surface at a time; parallel agents only for independent domains with no shared state.
  Afterwards, check for conflicts and run the full checks.
- Never pre-judge a reviewer or tester ("don't flag X", "at most minor"). Declare intended deviations up front instead.
- Severity: Critical = fix now; Important = fix before the next phase; Minor = log it.
- **Red flags:** "Close enough on spec" · "I'll fix it myself" · "The fix was small, skip the re-test" · "This finding is
  obviously wrong" (silent discards are forbidden; answer it with evidence).

## 4. Debugging (builder does it; orchestrator enforces it)
- **Iron law: no fixes without root-cause investigation first.**
- Read the full error, reproduce, check recent changes. At boundaries (app → API → DB), log what enters and leaves each layer.
- Trace the bad value back to its source and fix it there.
- One hypothesis ("X because Y"), one change at a time. Write a failing check before the fix. No "while I'm here" edits.
- **After 3 failed fixes:** stop, question the architecture, and take it to the user (matches lean-context's 3-tries rule).
- **Red flags:** "Quick fix for now" · "Just try X" · "It's probably X" · "One more attempt" (after 2+) ·
  each fix reveals a new problem elsewhere. All of these mean: back to root cause.

## 5. Tests first where it pays
- Backend logic and bug fixes get red-then-green proof: the check fails before the fix and passes after.
- A regression test is proven by reverting the fix and watching the test fail.
- **Red flags:** "Too simple to test" · "I'll test after" · "Already manually tested" (no record, can't be rerun).

## 6. Verification before "done"
- **Iron law: no completion claim without fresh evidence from this session.**
- Gate: identify the check, run it in full, read the whole output and exit code, then claim.
- Evidence per claim:
  - "Tests pass" = 0 failures in the output.
  - "Bug fixed" = the original symptom re-tested.
  - "Builder finished" = the changed files and a test run, not its success message.
  - "Phase done" = every journey checked line by line by the tester.
- **Red-flag words:** should, probably, seems to, "Done!" before checking, trusting agent reports, "just this once".

## 7. Review feedback
- Read, restate, verify against the code, evaluate, then respond. Implement one item at a time and test each.
- If any item is unclear, clarify all items before implementing any (they may be linked).
- Push back with evidence (code, tests). Escalate architecture conflicts to the user.
- No performative agreement ("You're absolutely right!"). State the fix.
===== END FILE: skills/build-method/SKILL.md =====

===== FILE: skills/tribe-design/SKILL.md =====
---
name: tribe-design
description: Use when building or changing any Tribe screen, component, copy or motion (Expo mobile or React web). Native-feeling, tactile, human-made social UI with exact numbers; bans the AI-generated look.
---

# Tribe design: native, tactile, human-made

Distilled (Dec 2026) from impeccable (Operate mode, craft floor, ios.md, android.md), tactile-design, emilkowalski
(animate-expo, gestures, mobile-native, emil-design-eng), unslop, hallmark floor, taste-skill "Never", deslop
slop-checklist, anthropic frontend-design, expo-design-system, open-design mobile-onboarding.
Numbers beat adjectives. **Ruling** = our call where sources disagree (cost if wrong noted where it matters).

## 0. Mode and direction
- App screens are **Operate** surfaces: people scroll, post, reply, DM. Familiar platform patterns win and the UI
  disappears into the task. Brand lives in precise details and in user content, not decoration.
- Landing or marketing pages are **Persuade**: more expressive. Then also read taste-skill/hallmark notes in INDEX.md.
- Quiet chrome, rich content: colour and richness go into photos, avatars, event art. Never into bars, buttons,
  borders. One bright element per screen.
- Before pixels, write the 5-line direction once in `/app/memory/product/DESIGN.md` with the user:
  Product (one sentence) · Character (2-3 concrete words; banned: clean, modern, sleek, minimal, premium) ·
  World (the campus material it belongs to) · Moments (1-2 rich places per screen) · Signature (one detail only Tribe has).

## 1. Platform structure (mobile)
- Tab bar: 3-5 top-level sections, never actions. Stack for hierarchy. Sheet/modal for self-contained tasks (compose, filters).
- Never disable iOS edge-swipe back or hijack Android Back. Content stays inside safe areas and above the keyboard.
- Large titles on top-level screens, collapsing on scroll; detail screens use inline titles.
- Platform controls (switch, segmented control, menus, action sheets, alerts, swipe actions). Never reinvented for flavour.
- Grouped/inset lists for settings; no bespoke card stacks.
- **Ruling:** one Expo codebase ships iOS, Android and web, and is tested on Expo web. Every native-only API needs a
  working web fallback (see expo-engineering §0).

## 2. Touch and controls
- Targets >= 44x44pt (48dp Android) via `hitSlop`, not bigger visuals; >= 8 between adjacent targets.
- Phone heights: buttons and fields 44 (primary CTA 48-52), list rows >= 44, sheet rows 48, switch 51x31.
- Input text >= 16 (iOS zoom). Never disable zoom on web.
- Press feedback on press-in, commit on press-out: scale 0.97 (icon buttons 0.92), 100-150ms, strong ease-out.
  Disabled = no scale. Use `pressRetentionOffset` so finger drift doesn't cancel.
- One primary action per surface. A loading spinner sits inside the pressed button and the label stays. Show the disabled reason as text.
- Every control has default, pressed/hover, focus (web: instant visible `:focus-visible`), disabled, loading, error, selected.

## 3. Tokens (exact)
- **Spacing:** 4px grid; ladder 2, 4, 6, 8, 12, 16, 20, 24, 32, 48, 64. In-control 4-8, between items 8-12,
  between fields 16-20, between sections 24-32. Same thing, same size. Space inside a group < space between groups.
- **Ruling, gutters:** 16 on feed screens (media can bleed edge to edge), 20 on forms and settings.
- **Type (phone):** post body 16/24, UI text 15/20, meta 13/18 (floor 11, never lower), titles 20-24, large title per platform.
  One display size per screen. Weights 400/500, 600 rarely; hierarchy from size and colour, never 700-900.
  Sentence case everywhere. No tracked ALL-CAPS labels, no italic emphasis, no negative tracking at <= 16px.
  `tabular-nums` for counts. Layouts survive Dynamic Type / font scale at 130%.
- **Radius:** controls 6-8, cards/media 12, sheet top 14, avatars/pills 999. Nested radius = outer - padding (min 4).
- **Colour:** one neutral ramp lightly tinted toward Tribe's world; three text roles (primary, secondary, muted);
  one accent for the primary action, selection and the one number that matters, <= 2 uses per screen. Semantic colours
  only carry meaning. Contrast: body >= 4.5:1, large >= 3:1, in both themes. Tokens only, no literal hex in components.
- **Hairlines:** 0.5px native / 1px web, ink at 6-10%.
- **Ruling, fonts:** the mobile UI uses the platform face (SF / Roboto) for body, labels and controls, plus one chosen brand face
  for the wordmark and rare display moments. Web: one deliberately chosen family (not Inter, Roboto, Space Grotesk
  or Geist by reflex) + at most one partner. The same brand face appears on both.

## 4. Surfaces, depth, dark mode
- **Light:** raised = surface + 1px ring ink/8% + `0 1px 2px` ink/12%. No big soft blurs, and never a border plus a wide shadow on one element.
- **Dark** is first-class, not an inversion. Ground #0a0a0a-#121212 (not #000), text off-white (not #FFF). Elevation = lighter
  surface steps + hairline. No glows or lit top edges. Accents are lighter, desaturated siblings that still pass contrast.
- Fields and toggle tracks sink: one step darker in light, one lighter in dark.
- Theme differences live in tokens. No animation on theme switch.

## 5. Motion
- **Gate by frequency.** 100+/day (tab switch, scroll, keyboard, typing): none. Tens/day (press, like, select): <= 150ms.
  Occasional (sheet, modal, toast): standard. Rare (first post, onboarding done): may delight.
- Name the purpose in one word (feedback, spatial, state, explain, delight) or don't build it.
- **Easing:** default ease-out `cubic-bezier(.23,1,.32,1)`; on-screen move `(.77,0,.175,1)`; sheet `(.32,.72,0,1)`.
  Never ease-in on UI; linear only for progress.
- **Durations:** press 100-150, toggle 150-200, popover 150, content swap 200, modal 240, sheet ~300. UI < 300ms. Exit faster than enter.
- **Springs** for finger-driven motion: default {duration 400, dampingRatio 1}; snap-back {400, 0.8, + velocity};
  sheet {300, 0.8, + velocity}. Bounce only when a gesture carried momentum, never on button-triggered closes.
- Enter from scale 0.95 + opacity, never scale(0). Transform-origin at the trigger. Transform and opacity only. Always interruptible.
- Stagger 30-80ms only on a list's first load, never while scrolling.
- Reduced motion: keep opacity and colour, drop translate, scale and overshoot.
- **Never:** looping pulse on non-live things, shimmer on text, parallax, scroll-jacking, fade-in on every section,
  `transition: all`, animating width/height/top/left/margins, blur intensity or Android elevation.

## 6. Gestures and haptics
- During a drag, map 1:1 (no easing). On release, spring with the release velocity. Rubber-band at edges (max ~32px).
  Dismiss on distance (min(64px, 15% of height)) or flick velocity, in the direction it entered.
- Every gesture has a visible tap alternative (and a keyboard one on web).
- **Haptics** (expo-haptics, no-op on web): selection = step/detent; light impact = commit (like, send); medium = destructive confirm;
  notification = success/error. Fire on the same frame as the visual, once per event, never on scroll, never as the only feedback.

## 7. States (every data screen)
- Four states: loading, error, empty, content. Never flash "empty" while loading.
- **Loading:** a skeleton that mirrors the final layout on a slow first load. Spinners only inside buttons or as a subtle refetch hint.
- **Empty:** one block, a 24 icon unboxed, two lines (what's missing, then the next action), one action. Never fake data.
- **Error:** what happened and how to recover. Keep cached content visible with a non-blocking retry. Form errors sit
  under their field, keep the input and focus the first error.
- **Mutations:** block resubmit while pending. On failure, keep the draft and show an inline error. Close only after success.
  Optimistic like/follow/join with rollback.
- **Destructive:** state the consequence ("Delete this post and its 12 comments?") or offer Undo.
- Preview with empty, short, long and worst-case data (long names, counts 0/1/9999, no avatar) in both themes.

## 8. Social patterns (inferred from the rules above + platform norms; no source covers feeds)
- **Feed:** virtualized list with whole-row press. Avatar 36-40 at 999 radius; name 15/500, meta 13 muted.
  **Ruling:** "@handle · 2h" may use one middle dot (platform convention); no other middle-dot chains.
- **Counts:** compact (1.2k, 38k) with tabular-nums. Relative time (now, 2m, 3h, Mon, 12 Mar).
- **Media:** reserve the aspect ratio before load (no layout shift), blurhash/thumb placeholder, resized images in the feed.
  Tap opens a fullscreen viewer with pinch and swipe-to-dismiss.
- **Like:** optimistic, light haptic, <= 150ms pop on the icon only, count tweens. Double-tap-to-like on media is optional.
- **Overflow / long-press menu** (native menu): Report, Block, Mute, Copy link. Destructive item last, in red.
- **Composer:** sheet or modal, autofocus, draft persisted. Counter only near the limit; Post disabled until valid. Toolbar tracks the keyboard.
- **Comments and DMs:** input pinned above the keyboard. DMs show newest at the bottom with grouped timestamps and quiet delivery state.
- **Notifications:** grouped by type and time. Unread = subtle surface tint + count. Tapping lands on the exact item.
- **Paging:** pull-to-refresh, cursor-based infinite scroll, and an explicit end-of-feed state.
- **Onboarding:** 0-3 intro frames, then auth + college verification as a short flow. Segmented 6px progress, one field per line,
  full-width Continue, Skip only where skipping is safe.

## 9. Copy
- Plain words that only fit Tribe. Actions are verb + object ("Post", "Join club", "Send request"). Keep the same name through
  a flow ("Publish" becomes "Published"). Use second person and numerals for counts.
- No exclamation marks, greeting headlines ("Welcome back 👋"), hype words (supercharge, seamless, unlock, magic,
  revolutionize, AI-powered), trailing periods on labels/buttons/headings, em-dash habits, or "..." (use "…").
- Errors name the problem and the fix, without apologising. Empty states invite action. Short labels ("Search").
- Never invent metrics, testimonials, logos, "trusted by" or fake activity. Seed/demo data is approved scope only: plausible, clearly demo.
- Brand voice: write `TONE.md` with the user (voice do/don't, lexicon, channel rules) before any marketing copy.

## 10. Never (AI-slop tells)
- Violet, indigo or purple-to-blue gradients; gradient text; glows and coloured shadows; decorative glass or blur; radial washes, blobs, orbs.
- Emoji as icons, mixed icon sets, or icons with their own colours. One set, one size (20-24 mobile, 16-18 web), one stroke, coloured by text role.
- Cards in cards; same-size icon+heading+text grids as structure; a side-tab accent border on rounded boxes; hero-metric
  triptychs; eyebrows/kickers above headings; 01/02/03 on non-sequences; a uniform 16px radius on everything.
- Arrows glued to link text, decorative status dots, "New ✨" or "PRO 🚀" badges.
- Web-shaped controls in the native app, custom modals where a sheet fits, hover-only affordances.
- **Template test:** swap "Tribe" for another app's name. If the screen still fits, push direction, copy and signature harder.

## 11. Web mirror extras
- Same tokens, vocabulary and states as mobile.
- Instant focus-visible ring everywhere; fully keyboard operable; navigation is `<a>`/`<Link>`, never `div onClick`.
- State in the URL; scroll restored on back.
- `color-scheme` and `theme-color` per theme; `overflow-x: clip` on html and body.
- Grid tracks `minmax(0,1fr)`; explicit image dimensions.
- Respect `prefers-reduced-motion`.
- Layout: feed column 600-680 max, side rails only at >= 1024, container capped and centred.
===== END FILE: skills/tribe-design/SKILL.md =====

===== FILE: skills/expo-engineering/SKILL.md =====
---
name: expo-engineering
description: Use when writing or reviewing Tribe's Expo / React Native code: routing, feeds and lists, images and video, data fetching, optimistic updates, animation, gestures, forms and keyboard, native UI, tests.
---

# Expo engineering for Tribe

Sources: expo/skills (official, 26 skills), callstack react-native-best-practices + RN Testing Library, vercel react-native-skills.
**Measured stack** (/app/mobile/package.json, Dec 2026): expo 58.0.17 · expo-router 58.0.25 · react-native 0.88 · react 19.3 ·
reanimated 4.7.1 · @tanstack/react-query 5.102 · expo-image 58. Re-check versions before relying on an API.

## 0. Environment rulings (Emergent)
- Preview and automated tests run on **Expo web**; people also test in Expo Go. Every screen must work on web, iOS and Android.
  Native-only APIs (Link.Preview, sheet detents, expo-symbols, haptics, glass, secure-store) need a `.web.tsx` file or an
  `process.env.EXPO_OS` branch.
- Only libraries that run in Expo Go and web. Install with `npx expo install <pkg>` for SDK-matched versions. A lib that needs a
  custom dev build is out of scope unless approved.
- Remote push is not available in Expo Go on Android (since SDK 53). Plan push as a later, approved phase with a dev build.

## 1. Structure and routing
- `app/` holds routes only. Screen bodies go in `src/screens/<name>/index.tsx`; components, hooks and utils live outside routes.
  kebab-case files, `@/` alias, platform files `.ios/.android/.web` (default file always present, same props).
- Stacks in `_layout.tsx`. **Ruling, tabs:** NativeTabs only if it renders correctly on the web preview at this SDK, else
  expo-router `Tabs`. Tabs never animate.
- Shared group routes such as `(feed,search)/` let tabs push common screens (post, profile).
- `presentation: 'modal' | 'formSheet'` for compose and filters instead of custom modals. Verify on web.
- Native header: `headerLargeTitleEnabled` (SDK 56+; `headerLargeTitle` is deprecated), a stack title not custom text, `Stack.SearchBar`.
- SDK 56+: import navigation from `expo-router/react-navigation`, never `@react-navigation/*`.
- The root layout holds the splash until auth and onboarding state have loaded. Protected groups redirect.
- Tokens in `src/theme/` (colors light/dark, spacing, type, radius). Components import tokens; screens import components.
  UI dependencies are re-exported from one design-system folder.

## 2. Feeds and lists
- Virtualize every list: FlashList v2 (`@shopify/flash-list`; v2 ignores `estimatedItemSize`) or LegendList. Never ScrollView + map. Verify web.
- `getItemType` for mixed rows (post, event, suggestion, header). Stable `keyExtractor` = id, never the index.
- Light rows: `memo`, primitive props, no queries or heavy work inside. No inline objects or functions in `renderItem`; hoist callbacks;
  never map/filter data inline into the list.
- Never keep scroll position in useState; use a shared value or ref.
- `ListEmptyComponent`, `RefreshControl`, `contentInsetAdjustmentBehavior="automatic"`.
  Cursor pagination: `useInfiniteQuery` + `onEndReached` + an end-of-feed row.
- Hoist `Intl.DateTimeFormat` / `NumberFormat`. Compact counts (1.2k).

## 3. Images and media
- `expo-image` everywhere: cache, `placeholder` (blurhash/thumbhash), `contentFit`, `transition` <= 200. Resized images in feeds; reserve the aspect ratio.
- `expo-video` (`useVideoPlayer` + `VideoView`) and `expo-audio`. Never expo-av.
- **Picking:** expo-image-picker. Ask permission lazily at first use, after an explainer. Resize/compress before upload
  (expo-image-manipulator). Multipart upload to the backend, which stores in Emergent Object Storage. Show progress and retry.

## 4. Data
- **TanStack Query v5.** Keys like `['feed', scope]`, `['post', id]`, `['profile', handle]`. staleTime ~5 min for profiles,
  shorter for feeds; retry 2.
- **States:** `isLoading` = first load only; `isFetching` = subtle indicator; on refetch error keep cached data (tribe-design §7).
- **Mutations:** `onMutate` (cancelQueries, snapshot, setQueryData), then `onError` rollback, then `onSettled` invalidate.
  Disable resubmit; keep drafts on failure.
- Base URL from `EXPO_PUBLIC_BACKEND_URL`. Everything `EXPO_PUBLIC_*` is public and build-time, so never put secrets there.
- **Tokens:** `expo-secure-store` on native, with a web fallback (secure-store doesn't run on web). Never AsyncStorage for tokens on native.
- **Offline:** NetInfo banner; AbortController on unmount and on superseded searches.
- **Real-time DMs:** no skill covers this. Decide in the phase spec (WebSocket, or polling with backoff), and keep it out of render.
- Derive state instead of storing it; one source of truth; functional updaters.

## 5. Animation and gestures
- Reanimated 4 + react-native-worklets + react-native-gesture-handler. No core `Animated`, no PanResponder.
- Animate transform and opacity only; never width, height, margin or top. Never setState in gesture or scroll handlers.
- Shared values via `.get()/.set()` (React Compiler safe) and never read during render. `useDerivedValue` over
  `useAnimatedReaction`; `scheduleOnRN` (not the deprecated runOnJS); `'worklet'` on functions called from worklets.
- `entering`/`exiting` layout animations for mount/unmount; CSS-style transitions for simple state changes.
- Use the numbers in tribe-design §5-6. Honour `useReducedMotion()`. Never animate BlurView intensity or Android elevation;
  crossfade a static layer instead. Judge feel on a real device.

## 6. Native feel
- Try `@expo/ui` first for native controls (needs `Host`). Verify it works in Expo Go and on web at SDK 58 before using it.
- `Pressable`, never TouchableOpacity; every control gives pressed feedback (GestureDetector for animated press).
- `process.env.EXPO_OS` over `Platform.OS`; `React.use` over `useContext`.
- **Ruling, styling:** tokens + inline styles, and don't mix with ad-hoc StyleSheets. Use `borderCurve: 'continuous'`,
  `boxShadow` strings (no legacy shadow*/elevation), `gap`, and `fontVariant: ['tabular-nums']` for counts.
- **Ruling, icons:** one cross-platform set (one of @expo/vector-icons or lucide-react-native) so web matches native. No emoji.
- `<Text selectable>` for copyable content (post text, handles). Fonts via the expo-font config plugin.

## 7. Forms, keyboard, safe areas
- `contentInsetAdjustmentBehavior="automatic"` on root scrollables. `useSafeAreaInsets` for specific edges. Never wrap the whole app in SafeAreaView.
- `keyboardShouldPersistTaps="handled"`. Use react-native-keyboard-controller (check Expo Go + web) or KeyboardAvoidingView for composer and DM input.
- Uncontrolled inputs (`defaultValue` + `onChangeText`) avoid flicker. Set `keyboardType`, `autoComplete`, `textContentType`, `returnKeyType`.
- `useWindowDimensions` + flexbox; never `Dimensions.get`.

## 8. Testing
- A stable `testID` on every interactive element and on each state container (feed, empty, error, skeleton). The tester drives Expo web with them.
- RN Testing Library v14 (React 19, async API): `screen`; `getByRole(role, {name})` first; `findBy*` for async; `queryBy*` only for absence.
  Prefer `userEvent`. No side effects inside `waitFor`, no manual `act()` or `cleanup()`.
- Performance: measure, optimize, re-measure. Feel needs a real device; say which device produced the evidence.

## 9. Anti-patterns
- ScrollView + map feeds; RN `Image`; full-resolution thumbnails; setState in scroll/gesture; animating layout props.
- `{count && <X/>}` (renders "0"); raw strings outside `<Text>`; components living in `app/`; stale route files.
- expo-av; AsyncStorage for tokens; a SafeAreaView wrapper; `Dimensions.get`; axios when fetch does the job.
- Custom JS sheets or menus where a native one works on all three targets.

## Source conflicts resolved
- **Sheets:** Expo Router `formSheet` first, then `@expo/ui` BottomSheet, then @gorhom/bottom-sheet only for custom snap UI
  (with Callstack's tuning). Web must render in every case.
- **Menus:** `Link.Menu` / `@expo/ui` Menu, or zeego for cross-platform context menus on non-link elements.
- **Navigation:** Expo Router over raw React Navigation 7. Use Callstack only for header, safe-area and tab details.
===== END FILE: skills/expo-engineering/SKILL.md =====

===== FILE: skills/react-web/SKILL.md =====
---
name: react-web
description: Use when building or reviewing Tribe's React web app (mirror of the Expo app): performance, component APIs, web interface guidelines, forms, accessibility, browser checks.
---

# React web for Tribe

Sources: vercel react-best-practices (ranked by impact), composition-patterns, web-interface-guidelines (AGENTS.md),
anthropic webapp-testing. **Measured stack** (/app/frontend/package.json): react ^19 · react-router-dom ^7.5 · react-scripts 5 (CRA) · tailwindcss ^3.4.
UI rules come from tribe-design; this file covers web engineering.

## 1. Performance, in impact order
1. **Waterfalls (critical):** start independent requests together (parallel queries / Promise.all), fetch at the route level
   rather than deep in the tree, await late, check cheap sync conditions before awaiting remote ones.
2. **Bundle (critical):**
   - No barrel imports (import icons by path).
   - `React.lazy` per route and for heavy parts (media viewer, emoji picker, editor).
   - Load features on activation; defer analytics until after first render; preload on hover/focus.
3. **Fetching:** TanStack Query for dedupe and cache; passive scroll listeners; one global listener per event; version and minimize localStorage.
4. **Re-renders:**
   - Derive state during render (no effect-syncing).
   - Primitive effect deps; functional setState; lazy useState init.
   - Never define components inside components.
   - Refs for high-frequency values; `startTransition` / `useDeferredValue` for search.
   - Memo expensive subtrees; hoist non-primitive default props.
5. **Rendering:** `cond ? <X/> : null`, never `&&` with numbers; virtualize lists > 50 items (or `content-visibility`); hoist static JSX.
6. **JS:** Map/Set for repeated lookups; one pass over arrays; `toSorted()`; `requestIdleCallback` for non-critical work.
- Server/RSC/Next.js rules exist upstream but don't apply to this client SPA.

## 2. Component APIs
- No boolean mode props. Build explicit variants (`<PostComposer/>`, `<ReplyComposer/>`) instead.
- Compound components over shared context; `children` over `renderX` props.
- The provider owns state behind a `{state, actions, meta}` interface; lift state into providers when siblings need it.
- React 19: `use()` instead of `useContext`; `ref` is a prop (no `forwardRef`).

## 3. Interface guidelines
- **Keyboard and focus:**
  - Full keyboard support per WAI-ARIA APG; an instant `:focus-visible` ring and never `outline: none` without a replacement.
  - Dialogs trap focus, move it in and return it on close; Esc closes.
- **Targets:** >= 24px (>= 44px on touch); mobile input font >= 16px; never disable zoom; `touch-action: manipulation`.
- **Forms:**
  - Never block paste. Enter submits (Cmd/Ctrl+Enter in a textarea).
  - Submit stays enabled until the request starts, then shows a spinner next to the same label.
  - Validate after typing; errors inline; focus the first error.
  - Set `autocomplete`, `name`, `type`, `inputmode`. Trim values. Warn on unsaved changes. The label and its control are one hit target.
- **Navigation:** state in the URL (tab, filter, open post); scroll restored on Back/Forward; `<a>`/`<Link>` for navigation, never `div onClick`.
- **Feedback:** optimistic UI with rollback or Undo; confirm destructive actions; toasts in a polite `aria-live` region.
- **Touch and drag:** `overscroll-behavior: contain` in modals and sheets; every gesture has a tap and a keyboard alternative.
- **Motion:** honour `prefers-reduced-motion`; transform/opacity only; never `transition: all`; interruptible.
- **Accessibility and content:**
  - Native semantics before ARIA; `aria-label` on icon-only buttons; never colour alone for status.
  - Heading levels in order + a skip link; `<title>` per route; skeletons mirror the content.
  - `line-clamp` and `min-w-0` on flex children; `Intl.*` for dates and numbers; `…` not `...`; non-breaking space in "10 MB".
- **Performance:** explicit image dimensions (no CLS); preload above-the-fold images and lazy-load the rest; mutations feel < 500ms;
  profile with CPU/network throttling.
- **Theming:** `color-scheme` on `<html>`, `theme-color` per theme, more contrast on hover/active/focus, safe-area insets.

## 4. Browser checks (webapp-testing pattern)
- Look first, then act: wait for `networkidle`, take a full-page screenshot, read the rendered DOM, then choose selectors
  (role/text/`data-testid`). Use explicit waits; capture console errors (a JS error is a bug before any taste call); close the browser.
- A `data-testid` on every interactive element and every state container, matching the mobile `testID` names where screens match.

## 5. Parity with mobile
- One token source shared by both apps. Same copy, same states, same API contracts.
- Web-only additions: hover states, wider layouts (feed column 600-680, rails at >= 1024), keyboard shortcuts only if approved.
===== END FILE: skills/react-web/SKILL.md =====

===== FILE: skills/app-security/SKILL.md =====
---
name: app-security
description: Use when designing or reviewing Tribe's auth, permissions, uploads, DMs, moderation, config or dependencies (FastAPI + MongoDB + Expo + React), and before each phase sign-off.
---

# App security for Tribe

Source: trailofbits/skills (insecure-defaults, sharp-edges, differential-review, variant-analysis, supply-chain-risk-auditor,
static-analysis/semgrep, modern-python security-setup, firebase-apk-scanner). No source covers FastAPI, Mongo, Expo,
uploads, rate limits or NoSQL injection directly; those items are marked [general].
A full security audit is a separate step, run only when the user asks.

## 1. Checklist (every phase that touches the area)
**Secrets and config**
- No fallback secrets: `os.environ["JWT_SECRET"]` so the app crashes when it's missing. Never `.get("X", "dev")`. Same for the Mongo URL and API keys.
- No seeded admin or moderator with a known password in production. Test credentials live only in `/app/memory/test_credentials.md`.
- Validate settings at startup and reject dangerous combinations, such as a token lifetime <= 0.
- Debug off in production; no stack traces or driver errors in API responses; generic user-facing errors.

**Auth and sessions**
- Pin the JWT algorithm server-side; never trust the header's `alg`.
- Reject zero or negative lifetimes for access tokens, OTPs and college-email verification links. Make OTPs and links single-use.
- Hash passwords with bcrypt or argon2, never MD5/SHA1.
- Auth, verification and moderation switches fail closed (default = enforced).
- Never swallow a failed check silently, such as an email-domain verification error.
- Tokens go in SecureStore on native and never in logs. Rotate refresh tokens. [general]

**Authorization (IDOR), the biggest risk in a social app**
- Every read or write checks: is this user allowed to see or change this object?
  - Edit/delete post or comment: author only (or moderator).
  - DM thread: participants only.
  - Club admin actions: club admins only.
  - Reports queue: moderators only.
  - Private or college-only content: same college only.
- Respect blocks: a blocked user can't see the blocker's profile, posts or DMs, or message them.
- After any authorization bug, hunt the same missing check in every sibling route (variant analysis).

**Input**
- Pydantic models with explicit types on every body and query. Reject `dict` or `$`-prefixed values in query fields (NoSQL injection). [general]
- Cap lengths (post, comment, bio, DM) and page sizes server-side. [general]
- Removing or loosening validation needs a stated reason and a replacement.

**Uploads** [general except storage]
- Check type by magic bytes, enforce a size cap, re-encode images, strip EXIF/GPS, use random object names.
- Storage isn't public-write. Serve through the backend or signed URLs as the object-storage integration specifies.

**Abuse**
- Rate limit login, OTP, signup, post, comment, DM, report and follow. Report + block + mute exist before launch. [general]
- CORS: an explicit origin list; never `*` with credentials.

**Privacy**
- Never log tokens, passwords, emails, phone numbers or DM content. Mask PII in debug output (lean-context `mask`).
- Return the minimum fields: no email or phone in public profile payloads unless the user opted in.

**Dependencies**
- Lockfiles committed. Run `pip-audit` (backend) and `npm audit` / `yarn audit` (apps) before release; flag install scripts and abandoned packages.
- Add new dependencies only with a reason; prefer SDK-matched Expo installs.

## 2. Diff review procedure (for risky changes: auth, permissions, uploads, DMs, moderation)
1. Classify by risk, not size. Auth, crypto, removed validation and external calls are HIGH; new public endpoints are MEDIUM.
2. Read the touched modules for context before the diff.
3. List the changed files; look for removed checks (`Depends(`, owner/role checks, validators).
4. Ask for each endpoint: who can call it now? Did a check move to the caller?
5. Check that tests cover the change; missing tests raise severity.
6. Count callers (blast radius) for HIGH items.
7. Adversarial pass on HIGH items: attacker, concrete exploit steps, how easy it is.
8. Report findings with file:line and severity; run a variant hunt for each finding.

## 3. When
- Phase spec: list the permission matrix (role x action) as acceptance criteria.
- Builder: follow §1 for touched areas; report which items were verified and how.
- Tester: include IDOR attempts (user A touching B's post or DM) and blocked-user checks in backend tests.
- Before launch: dependency audit, config/secrets sweep, rate-limit check. A full audit only on request.
===== END FILE: skills/app-security/SKILL.md =====

===== FILE: skills/design-review/SKILL.md =====
---
name: design-review
description: Use when judging whether a built Tribe screen or flow looks native, crafted and human-made: after a UI phase, before sign-off, or when something "looks AI-made". Produces scored, prioritized findings, not edits.
---

# Design review for Tribe

Sources: impeccable audit.native (5 dimensions, 0-4), deslop slop-checklist, MengTo audit-ai-design-slop,
open-design critique, emilkowalski review-animations. Rules being checked: tribe-design.

## 1. Inputs (state them; everything not inspected is "unknown")
- Screenshots at 390x844 (mobile web preview) and, for web, 1440x900. Light and dark. States: loading, empty, error, content, long data.
- Say which device produced the evidence. Feel (gestures, haptics, scroll at 120Hz) needs real hardware, so mark it unverified otherwise.

## 2. Native audit: score each 0-4
| Dimension | Checks |
|---|---|
| Accessibility | labels/roles on controls, focus order, 130% text scaling, targets >= 44pt/48dp, reduced motion, contrast both themes |
| Performance | virtualized lists, no jank in scroll/gesture paths, thumbnails not full images, no wasted re-renders, fast first screen |
| Theming | tokens not raw hex, dark mode first-class, one accent, no off-platform materials |
| Platform conformance | system back works, safe areas, tab bar = sections, native sheets/menus/switches, one icon set, no web-shaped controls |
| Adaptivity | keyboard never hides inputs, landscape and tablet don't break, web layout at 1024+ uses the width |
Bands (total /20): 18-20 excellent · 14-17 good · 10-13 acceptable · 6-9 poor · 0-5 critical. **Bar for Tribe sign-off: >= 16, no P0/P1.**
Start with the verdict: does this read as a native app or a ported website?

## 3. Slop scan (any hit = finding)
- **Colour:** violet/indigo, gradient text, glows, coloured shadows, radial washes, cream-by-reflex, grey text on colour.
- **Type:** tracked caps labels, eyebrows, one italic/colour word in a heading, 700-900 weights, negative tracking on small text, unformatted numbers.
- **Structure:** cards in cards, identical card grids, side-tab borders, hero-metric triptych, 01/02/03 non-sequences, everything centred.
- **Detail:** emoji icons, mixed icon sets, uniform 16px radius, border + wide shadow, decorative dots, "New ✨" badges.
- **Motion:** looping pulses, fade-in on everything, ease-in, > 300ms UI motion, scale(0) entrances, animated layout props, no reduced motion.
- **Copy:** exclamation marks, greetings, hype words, trailing periods on labels, invented numbers or activity, the same message repeated across slots.
- **States:** missing empty/error/loading, "empty" flashing during load, drafts lost on failure.
- **Template test:** rename the app. Does it still fit? Then it lacks direction.

## 4. Animation check (per moving thing)
Justified? · frequency-appropriate? · ease-out / spring? · < 300ms? · origin at trigger? · interruptible? · transform/opacity only? ·
reduced-motion variant? · exit faster than enter? · consistent with the rest?
Remedy order: delete, shorten, fix easing, fix origin, make interruptible, GPU-only, asymmetric, then polish.

## 5. Report (5-8 findings, grouped by root cause)
- For each finding: `[P0-P3] name — screen/file:line — rule broken (tribe-design §) — user impact — exact fix (values)`.
- P0 blocks a task · P1 platform or a11y violation, fix before sign-off · P2 annoyance · P3 polish. Keep P3s few.
- Apply the removal test to decoration: what job does it do? If none, delete it.
- End with the single biggest fix, then the score table, then what was not verified.
- The review documents; it does not edit. Fixes go to the builder as a targeted list. Re-review only the fixed items.
===== END FILE: skills/design-review/SKILL.md =====

===== FILE: skills/media-video/SKILL.md =====
---
name: media-video
description: Use when Tribe needs user video (upload, transcode, captions) or a launch/promo video. Not needed for the core app build.
---

# Media and video for Tribe

Sources: remotion-dev/skills, heygen-com/hyperframes, browser-use/video-use, Leonxlnx/cinetic, FFmpeg. Load only when a phase needs video.

## In-app user video (a later phase, if approved)
- Client: expo-video for playback; pick with expo-image-picker; enforce a max duration and size before upload.
- Backend: FFmpeg transcodes to H.264/AAC MP4 (720p), writes a poster frame and duration, and stores everything in object storage.
  Run it as a background job, never in the request. [general]
- Feed: autoplay muted only when >= 50% visible and not on reduced-data; tap for sound; pause off-screen. [general]
- Captions: the Remotion `Caption` JSON shape `{text, startMs, endMs, timestampMs, confidence}` is a good storage format.
  Transcription needs an STT integration (e.g. OpenAI Whisper via the Emergent key), and that needs user approval.

## Launch and promo video (marketing stage)
| Tool | Strength | Licence and needs |
|---|---|---|
| **HyperFrames** (recommended) | HTML + GSAP rendered to video; `check --json` then `snapshot` as quality gates | Apache-2.0, no per-render fee; Node; cloud render is paid |
| Remotion + remotion skills | React to video, `<Player>` embed | Free for individuals and small teams; companies need a paid licence (check remotion.dev/license) |
| cinetic | Director-style launch films on Remotion | MIT skill but Remotion licence applies; Node 22+, ffmpeg 6+ |
| video-use | Edits real footage by conversation | Needs a paid ElevenLabs key + ffmpeg |
| Motion Canvas | Code-driven explainer animations | MIT; Node |

## Rules worth keeping
- **Story:** a story, not a feature list. A new beat every 0.8-2.2s, 2-6 words on screen at once, one palette and one type voice.
- **Determinism:** in HyperFrames, every timed element has `class="clip"` + `data-start` + `data-duration`. No `Date.now()`,
  unseeded random, network fetches or infinite repeats.
- **Safe zones:** content inside the 90% action-safe box, captions inside the 80% title-safe box.
- **Footage edits:** never cut inside a word; pad cuts 30-200ms; 30ms audio fades at every cut; subtitles last in the filter chain.
- **Captions:** an overlay, not a reserved band; drop filler words.
- Confirm the edit plan with the user before rendering. Licensed music and SFX only.
===== END FILE: skills/media-video/SKILL.md =====

===== FILE: skills/skill-authoring/SKILL.md =====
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
===== END FILE: skills/skill-authoring/SKILL.md =====

===== FILE: skills/free-assets/SKILL.md =====
---
name: free-assets
description: Use when any third-party 3D model, texture, HDRI, sprite, icon pack, animation, sound effect or music file is considered for Tribe or AItools (shipped in the app, used in a game, or used as a test fixture), or when someone says "it's free" about an asset site.
---

# Third-party assets (free game-asset sites)

- **Sources:** `../../research/free-game-assets-2026-12.md`. It holds 20 sites with licences checked on 2026-12-03.
- **Status:** inferred, not yet proven in a build.
- **Ruling:** decision D-30 in `plan/02-decision-register.md`.

## 1. The rule
**"Free to download" never means "free to ship".**
- **Licence is per file, not per site.** Read the licence on the asset's own page on the day you download it. That version governs.
- **Default: Green only** (CC0 or public domain) for anything Tribe or AItools ships, shows or stores.
  - The reason: Tribe runs on the web and in Expo, so every shipped file can be downloaded or extracted. Embedded-only licences cannot be honoured there.
- **Amber** (commercial use, but embedded-only or credit-required) is allowed only when:
  - no Green alternative exists,
  - the use cannot hand the raw file to users, and
  - it has its own decision record.
  - Credit-required assets also need an in-app **Credits** entry.
- **Red, never:** NC, Editorial, ND, SA, GPL, "personal use only", unknown or missing licence, real people's likeness, brand logos or trademarks. Red also covers any asset whose terms ban AI/ML use when the feature is AI-backed (Unity, Mixamo, Sonniss, and Freesound files that opted out).

## 2. Quick tiers by site (re-check the page each time)
- **Green:** Kenney · Poly Haven · ambientCG · cgbookcase · KayKit free packs.
- **Green or Amber, per pack or asset:** Quaternius (CC0 or QAL) · Poly Pizza (CC0 or CC BY) · BlenderKit (CC0 or Royalty-Free).
- **Amber:**
  - Fab/Megascans (Fab Standard License)
  - Amazon Berkeley Objects (CC BY 4.0, credit Amazon.com and the ABO authors)
  - ShareTextures (no automated downloads, no bundling)
  - CraftPix · Pixabay · Sonniss GDC · Unity Asset Store · Mixamo
- **Per asset (Green only if CC0):** itch.io · OpenGameArt · Sketchfab · Freesound.
- **Accounts:** Epic, Unity, Adobe, BlenderKit, Sketchfab and Freesound-originals need an **owner-held account**.
  - Agents never sign in.
  - The owner downloads; the builder records and optimises.

## 3. Provenance manifest (REQUIRED for every file)
- **One canonical file:** `assets/third-party/manifest.json` at the root of the package that uses it (for example `mobile/`, or the AItools fixtures).
- **Record shape:** one record per file, sorted by `id`:
```json
{"id": "kenney-interface-sounds/click_002", "source_url": "https://kenney.nl/assets/interface-sounds",
 "author": "Kenney", "license": "CC0-1.0", "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
 "tier": "green", "retrieved_utc": "2026-12-03T00:00:00Z", "sha256_original": "…", "sha256_shipped": "…",
 "modified": "trimmed 40 ms, -6 dB, OGG 48 kbps", "credit_text": null, "used_in": ["mobile/src/sound/"], "decision": null}
```
- **Field rules:**
  - `license` is an SPDX ID where one exists; otherwise `LicenseRef-<site>-<version>`.
  - Times are UTC.
  - Amber files set `decision` to their decision-record ID, and credit-required files set `credit_text`.
- **A test fails** when a file under `assets/third-party/` has no record, a hash mismatches, or a Red licence appears.
- **Keep the licence text next to the files:** `assets/third-party/LICENSES/<license>.txt`.

## 4. Pipeline (one asset pocket)
1. **Find:** the need comes first (a journey or a fixture row), not the site.
2. **Check:** open the asset page and save the licence name, URL and date.
3. **Download:** manually or through an official API only.
   - Poly Haven: unique `User-Agent`, and credit Poly Haven to users.
   - ambientCG: read-only `api/v3`.
   - ShareTextures: no scripts, no hotlinks.
4. **Hash** the original.
5. **Optimise** within the budget (§5).
6. **Hash** the shipped file and write the manifest record.
7. **Review:** design review for anything visible; the licence test for everything.
- **Never hotlink.** Ship the optimised file in the bundle, or in public Emergent Object Store for permanent, non-personal brand assets (D-27).

## 5. Budgets (Expo / React Native)
- **UI sound:**
  - Format and length: OGG/AAC, at most 400 ms, at most 30 KB each, at most 3 moments product-wide. Candidates: message sent, post published (the "stamp"), game result.
  - Playback: `expo-audio` with `setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' })`.
  - Respect the silent switch; give users a setting to switch sounds off; never play on scroll or tap.
  - Haptics stay the primary feedback (`tribe-design` §6).
- **Texture or grain:**
  - Size: at most 256 px tileable WebP, at most 12 KB, at most 4% opacity, large surfaces only, never behind body text.
  - The contrast check (44 pairs, floor unchanged) must still pass, and it is off in high-contrast mode.
- **3D (only if a phase needs it; none does today):**
  - Rendering: `@react-three/fiber/native` + `expo-gl`; `glb` and `ktx2` in Metro `assetExts`.
  - Compression: meshopt, not Draco; Draco and KTX2 workers often fail on native. Test on a real device.
  - Limits: props at most 5k triangles, textures at most 1024 px, scene download at most 2 MB on mobile.
  - Process: `gltf-transform inspect`, then optimise. It ships as its own lazy-loaded chunk and never enters the main bundle.
- **Fixtures (AItools tests):**
  - Kept outside every app bundle, in the AItools test-fixture store.
  - Green only, even though they are never shipped, so fixture sets can be shared freely.

## 6. Where these fit (E3 ruling, 2026-12-03)
- **Use:**
  - **AItools fixtures:**
    - image families L/M: Poly Haven, ambientCG, cgbookcase, including 8K, 16-bit, alpha, EXR/HDR
    - CAD families Q/R: Kenney and Quaternius CC0 GLB/OBJ/FBX, Poly Haven models
    - zip family: real many-file asset-pack zips
  - **Tribe 60–61 Games:** Kenney Interface Sounds; recoloured CC0 2D pieces only after design review.
- **Candidate:** a CC0 paper or cork grain for the notice-board feel (§5 limits, design review).
- **No:**
  - UI icons (Lucide only).
  - Brand, onboarding and empty-state art (it reads as stock).
  - Photoreal or 3D scenes in the social app.
  - Any asset used to train a model.

## 7. Excuses → reality
| Excuse | Reality |
|---|---|
| "The site says free / CC0" | The ruling licence is on each file's page. Quaternius, ShareTextures and Poly Pizza each have exceptions. |
| "It's only embedded in the app" | Web and Expo bundles are extractable. Embedded-only licences need a decision record, and Green comes first. |
| "It's just a test fixture" | Fixtures get shared and exported. Still Green only, still in the manifest. |
| "Credit later" | Credit-required files without `credit_text` fail the licence test now. |
| "A script can grab the whole pack" | Only official APIs on sites that allow it. ShareTextures bans automation, and the account sites need the owner. |
| "It's a cool icon pack" | Tribe has one icon set (Lucide, `icons.ts`). A second set fails design review. |
===== END FILE: skills/free-assets/SKILL.md =====

===== FILE: skills/ui-libraries/SKILL.md =====
---
name: ui-libraries
description: Use when choosing or reviewing a UI library, component, animation, chart, toast, command menu, carousel, drag-and-drop, design-system generator or UI test tool for Tribe web, Tribe Expo or AItools. Also covers the "advisor" second-opinion method.
---

# UI libraries for Tribe (from the owner's list of 17 GitHub repos, 2026-12-03)

- **Status:** a stack fact (measured) plus research (inferred).
- **Stack fact:** `/app/frontend` already ships shadcn/ui, Radix, Tailwind 3.4, Lucide, Sonner, cmdk, Embla and input-otp (`src/components/ui/*`).
- **The rule:** the existing Tribe tokens come first.
  - A library supplies **behaviour** (focus, keyboard, positioning, gestures), never a new look.
  - Every visual passes `tribe-design` (warm paper, ink green, no purple, gradients or glow).

## 1. The 17, mapped (web → Expo equivalent → verdict)
| # | Repo | Use for | Web | Expo / React Native | Verdict |
|---|---|---|---|---|---|
| 01 | nextlevelbuilder/ui-ux-pro-max-skill | generating a design system (style, palette, type, anti-patterns, tokens as DTCG/CSS) | — | — | **Reference only.** Tribe's system is decided (`DESIGN.md`, D-tokens). Use its anti-pattern and pre-delivery checklists in review, and for the AItools brand if needed. |
| 02 | excalidraw | hand-drawn wireframes | yes | — | **Use for planning** wireframes, and as an AItools "whiteboard" candidate (MIT). |
| 03 | shadcn/ui | copy-in components | **in use** | — | **Use.** Restyle with Tribe tokens. |
| 04 | Radix Primitives | accessible headless primitives | **in use** | — | **Use** (dialogs, menus, popovers). |
| 05 | Tailwind CSS | responsive layout | **in use** (3.4) | NativeWind possible | **Web yes.** Mobile keeps `src/design/tokens.ts` StyleSheet, with one token source exported to both. |
| 06 | Lucide | icons | yes | `lucide-react-native` **in use** | **The only icon set** (1.75 px, 22 px, `icons.ts`). |
| 07 | Motion (framer) | layout and interaction animation | yes | Reanimated (already used by the sheet) | **Use**, honouring reduced motion; 150–250 ms. |
| 08 | Magic UI | glowing borders, shimmer | — | — | **Don't use for Tribe** (no-glow rule). AItools marketing only, after review. |
| 09 | Floating UI | tooltip and popover positioning | via Radix | — | Already inside Radix; no direct dependency. |
| 10 | cmdk | command or search menu | **in use** | custom list + `TextInput` | **Use** for web search (⌘K) and an AItools tool finder. |
| 11 | Sonner | toasts | **in use** | `sonner-native` (needs Reanimated 4) or `react-native-toast-message` | **Use.** One toast API per platform; copy from i18n. |
| 12 | Embla | swipeable gallery | **in use** | `react-native-reanimated-carousel` | **Use** for media galleries (Tribe 16+). |
| 13 | dnd kit | drag to reorder | yes | gesture-handler + Reanimated (no direct port) | **Use when needed** (pin order, AItools PDF page order). Always offer a keyboard path. |
| 14 | Recharts | charts | yes | `victory-native` (Skia, Reanimated 4) | **Use** for creator and admin stats and AItools reports. |
| 15 | Storybook | every component state in one place | yes | Storybook RN | **Candidate:** a component-state gallery covering the AItools showcase and design-review evidence. |
| 16 | axe-core | accessibility scan | yes | — | **Use.** Every web route has 0 serious/critical results in CI and in e2e checks. |
| 17 | Playwright | cross-browser tests | yes | — (Expo web only) | **Use** (the tester's tool already). Add WebKit and Firefox runs for the web mirror. |

## 2. Showcase patterns worth stealing (Muse UI Lab grid)
- **A11y check, Type pairing, Color tokens, Button states, Focus ring:** a living "design system" page.
  - Candidate for an internal `/design` route (preview-only) and the AItools tool showcase.
- **Count up, Progress ring, Donut, Line chart:** AItools result screens (saved size, progress). They respect reduced motion.
- **Quick search, Confirm dialog, Toast stack, Checklist, Accordion:** standard Tribe patterns built on Radix/cmdk/Sonner.
- **Not for Tribe:** Glow border, Bounce loader, Marquee (they break the no-glow and calm-motion rules).

## 3. The "advisor" method (from Claude Code `/advisor`, docs code.claude.com/docs/en/advisor)
- **What it is:** in Claude Code, a stronger model (for example Fable) reviews the conversation at key points.
- **Here:** E3 cannot switch its own model, so the **method** is adopted instead. A fresh, independent reviewer gets the full context at three points:
  1. **Before committing to an approach on a big phase:** a written plan with options and the reason for the choice.
  2. **When the same error repeats twice:** stop, write down the root cause, and change the approach rather than retrying.
  3. **Before declaring done or deploy-safe:** an independent tester run (`e2e_tester`). Run a code or security review only when the owner asks for one, per platform rules.
- **Unavailable or timed-out reviewer:** that means **unverified**, never a pass. Retry it with a smaller scope.
===== END FILE: skills/ui-libraries/SKILL.md =====

===== FILE: research/college-social-practices.md =====
# Research: social media practices for college students worldwide (Dec 2026)

Method: 6 web searches across US, Korea, Europe, China, India + store policies + Gen Z wellbeing studies. Sources at the end.
Labels: **fact** (sourced) / **inference** (our read for Tribe, needs the user's confirmation).

## 1. What wins (facts)
| Pattern | Who does it | Why it works |
|---|---|---|
| **Campus-gated trust:** verify with a college email or student ID before joining | Everytime (KR, ~398 campuses; student ID or acceptance letter), Fizz/Sidechat/Yik Yak (US, .edu), Indian campus apps (college email/ID) | Students trust a space that only their peers can enter |
| **Utility + social in one app** | Everytime: timetable builder, lecture reviews, GPA, used-book market, anonymous school boards, department chats. YourTJ (Tongji): course reviews, schedule, campus wiki, forums | Daily utility brings daily opens; social rides on it |
| **Hyperlocal, real-time campus news** | Jodel (EU, geofenced, karma), Yik Yak, Fizz | Often the first place campus news breaks |
| **Small rooms over big feeds** | Gen Z prefers group chats, Discord servers, close-friend circles, interest rooms (study, hobbies) | Safer, deeper, less performance pressure |
| **Clubs and events** | Indian apps: communities/"hives", fest and workshop RSVP, waitlists, QR tickets | Campus life is organized around clubs and fests |
| **Authenticity** | BeReal model; studies show stress from likes/follower counts and heavy filters | Less vanity pressure, more real connection |
| **User control** | Students want opt-in time limits and fine-grained notification control | Avoids the "always on" feeling; wellbeing is tied to control |
| **Privacy tiers** | Profile visibility public / campus / private; redact phone and exact location | Students share more when they control the audience |
| **Multi-language** | YourTJ (zh, en, ja, de) | Exchange and international students |

## 2. What failed (facts)
- **Yik Yak (2017 shutdown):** anonymity led to bullying. Forced handles and geofencing then removed the appeal and the app died.
- **Fizz:** student moderators with inconsistent enforcement, cyberbullying reports, campus pushback. The UNC system moved to block
  anonymous apps (2024). Campus bans are easy to bypass and legally shaky, so safety has to be designed into the product.
- **Lesson:** anonymity without accountability breaks communities. Everytime's model (verified identity behind anonymous posts,
  accountable to the platform) is the surviving pattern.

## 3. Non-negotiables to ship in the stores (facts)
**Apple 1.2 (UGC)**
- Filter objectionable content before posting.
- Report one tap from the content, with timely action (reviewers expect about 24h).
- Block abusive users; publish contact info.
- Explicitly covers non-consensual intimate imagery, including AI-generated.

**Google Play UGC**
- Users accept terms and community guidelines before posting; those terms define objectionable content.
- In-app report and block (block is mandatory for 1:1 messaging).
- Incidental sexual content hidden by default (2 actions to reveal).
- Social apps self-certify child safety and name a child-safety contact.

**Both:** report and block are separate actions; moderation is ongoing; content ratings and age gating are accurate.

## 4. Law, flagged for the user (not legal advice)
**India DPDP Act 2023**
- Consent must be withdrawable as easily as it was given.
- **Under 18 = child, so verifiable parental consent is needed.** First-year students can be 17.
- A grievance officer is required; data rights (access, correction, erasure) become enforceable on 13 May 2027.
- Be transparent about what is collected.

**Elsewhere:** if Tribe opens to EU students, GDPR applies.

**Practice:** keep moderation and verification logs for lawful requests.

## 5. What this suggests for Tribe (inference, to confirm with the user)
- **Trust first:** college-email OTP verification at signup; one college = one community, with cross-college spaces as an option.
- **Core loop:** campus feed + clubs/communities + events (RSVP) + DMs + notifications. Utilities (timetable, course reviews,
  marketplace) are strong later pockets for daily opens.
- **Safety baseline before any public launch:** terms acceptance, keyword filter, one-tap report, block, mute, a moderation queue
  with a 24h target, rate limits, published contact.
- **Anonymity:** a big decision. If wanted, use Everytime's model (anonymous to peers, verified to the platform), never true anonymity.
- **Wellbeing by design:** granular notification controls, quiet hours, an optional hide-like-counts setting, no streaks or dark patterns.
- **Privacy:** visibility tiers; no email or phone on profiles; EXIF stripped from photos.
- **Age:** decide 18+ only, or handle under-18 consent (DPDP).

## Sources
thequad.news (campus anonymous apps), bookingminds.app (Yik Yak/Fizz/Sidechat), donggukmedia.com + koreajoongangdaily.com +
asiae.co.kr (Everytime), techcrunch.com 2024-03-07 (UNC bans), fire.org + josieahlquist.com + Stanford ethics case study (Fizz),
developer.apple.com/app-store/review/guidelines, support.google.com/googleplay/android-developer/answer/9876937,
campusbuzz.in, loopn.in, dpdpr.in, europeanstack.com (Jodel), github.com/YourTongji/YourTJ-Hub, digitalwellnesslab.org
(Gallup Digital Life report), link.springer.com 10.1007/s10676-026-09889-y, arxiv.org/abs/2502.06696.
===== END FILE: research/college-social-practices.md =====
