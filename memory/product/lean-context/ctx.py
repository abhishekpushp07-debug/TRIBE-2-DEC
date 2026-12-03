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
