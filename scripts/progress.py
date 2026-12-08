#!/usr/bin/env python3
"""P001-A.PROG: the build's progress in percent, from the ledger plan/progress.csv (CLAUDE.md, the owner's rule of 8 Dec 2026).

  python3 scripts/progress.py seed                          add a row for every guide pocket and prove pocket that has none
  python3 scripts/progress.py add <id> --title <text>       add a pocket that a converge step found (the total grows)
  python3 scripts/progress.py status [--json]               the percent, read-only; every done pocket is verified (checks 1-3)
  python3 scripts/progress.py mark <id> <status> [--commit <hash>]
                                                            set a status; done is refused unless checks 1-3 pass
  python3 scripts/progress.py record <id> -- <command>      run a pocket's tests and save evidence/<id>/tests.txt
  python3 scripts/progress.py update --now T --blocked T --next T
                                                            checks 1-4, then the 6-line update at the top of PROGRESS.md

The percent is floor(done x 10000 / total) / 100: two decimals, never rounded up. Only this script's output is ever reported.
Anti-hallucination checks: (1) the ledger's commit exists, is in this branch's history and touches the pocket's own folders;
(2) evidence/<id>/tests.txt holds the command, a pass and exit code 0, plus committed images in previews/<id>/ when the spec
says it changes a screen; (3) every test named in the spec exists, is not skipped and passed in that run; (4) `update`
re-runs 3 random done pockets. Evidence, specs and tests count only when committed: they are read at HEAD.
Exit codes: 0 fine; 1 a pocket fails a check (status, mark); 2 bad input or an invalid ledger; 4 record refused the output.
`record` and `update` exit with other codes only as stated in their help.
"""
import argparse
import csv
import io
import json
import os
import random
import re
import shlex
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")
TOOLS = Path(__file__).resolve().parent            # scan-logs.mjs sits next to this script
PHASES_DIR = "memory/product/TRIBE-BUILD-GUIDE/phases"
LEDGER = "plan/progress.csv"
PROGRESS_MD = "PROGRESS.md"
FIELDS = ["id", "phase", "title", "status", "commit", "evidence"]
STATUSES = ("todo", "doing", "done", "blocked")
PROVE = (("1", "Benchmark run"), ("2", "Design gate"), ("3", "Independent review"), ("4", "Device regression"))
POCKET = re.compile(r"^- \*\*([0-9]?[A-Z])\.\*\*\s*(.*)$")       # a pocket line in a guide phase file
FEATURE = re.compile(r"^### (\S+) · ")                            # "### C13 · Creator statements and fees"
ID = re.compile(r"^(P\d{3})-([AB])\.([A-Za-z0-9]+)$")
TEST_FILE = re.compile(r"(\.test\.(mjs|cjs|js|ts|tsx)|Tests?\.kt|(^|/)test_[^/]*\.py|_test\.py)$")
NOT_SEARCHED = ("memory/", "legacy/")
SKIPPED = re.compile(r"\b(test|it|describe)\.(skip|todo)\(|\{\s*(skip|todo):\s*(true|[\"'])|@Ignore\b|@Disabled\b"
                     r"|@pytest\.mark\.skip|\bx(it|test|describe)\(")
WARNING = re.compile(r"^\(node:\d+\) \[?\w*Warning|^\s*(Warning|DeprecationWarning|ExperimentalWarning):")
PASS_MARK = re.compile(r"^BUILD SUCCESSFUL|\b[1-9]\d* passed\b|^# pass [1-9]", re.M)
IMAGE = re.compile(r"\.(png|webp|jpe?g)$", re.I)
PROGRESS_HEADER = ("# PROGRESS\n\nThe newest update is first. Every percent here is the output of "
                   "`python3 scripts/progress.py update`, pasted unchanged (CLAUDE.md, the owner's progress rule). "
                   "Ledger: `plan/progress.csv`.\n")


class Refused(Exception):
    def __init__(self, message, code=2):
        super().__init__(message)
        self.code = code


def now():
    fixed = os.environ.get("PROGRESS_NOW")             # tests only: a fixed clock
    return datetime.fromisoformat(fixed).astimezone(IST) if fixed else datetime.now(IST)


def git(root, *args, check=True):
    r = subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True)
    if check and r.returncode != 0:
        raise Refused(f"git {args[0]} failed: {r.stderr.strip()}")
    return r


def pct(bp):
    """Basis points (hundredths of a percent) as '12.34'."""
    return f"{bp // 100}.{bp % 100:02d}"


def one_line(text):
    return " ".join(str(text).split())


# ---------------------------------------------------------------- the guide and the ledger

def title_of(rest):
    rest = rest.strip()
    bold = re.match(r"\*\*(.+?)\*\*", rest)
    title = bold.group(1) if bold else re.split(r"(?<=[.:])\s", rest, maxsplit=1)[0]
    return title.replace("`", "").strip().rstrip(".:").strip()[:120]


def guide(root):
    """{'P001': [(label, title), ...]} in file order: lines `- **A.**` or `- **1A.**` before 'Done means proven'."""
    folder = root / PHASES_DIR
    if not folder.is_dir():
        raise Refused(f"no guide phases at {PHASES_DIR}")
    phases = {}
    for f in sorted(folder.glob("P[0-9][0-9][0-9].md")):
        pockets, feature = [], None
        for line in f.read_text(encoding="utf-8").splitlines():
            if line.startswith("## Done means proven"):
                break
            m = FEATURE.match(line)
            if m:
                feature = m.group(1)
                continue
            m = POCKET.match(line)
            if m:
                pockets.append((m.group(1), (f"{feature}: " if feature else "") + title_of(m.group(2))))
        phases[f.stem] = pockets
    return phases


def expected(phases):
    """[(id, phase, title)]: every build pocket of the guide, then the 4 prove pockets of each phase."""
    rows = []
    for p, pockets in phases.items():
        rows += [(f"{p}-A.{label}", f"{p}-A", title) for label, title in pockets]
        rows += [(f"{p}-B.{n}", f"{p}-B", title) for n, title in PROVE]
    return rows


def read_ledger(root, must_exist=True):
    path = root / LEDGER
    if not path.exists():
        if must_exist:
            raise Refused(f"no ledger at {LEDGER}; run: python3 scripts/progress.py seed")
        return []
    with path.open(newline="", encoding="utf-8") as fh:
        reader = csv.reader(fh)
        if next(reader, None) != FIELDS:
            raise Refused(f"{LEDGER}: the header must be {','.join(FIELDS)}")
        rows = []
        for n, rec in enumerate(reader, start=2):
            if not rec:
                continue
            if len(rec) != len(FIELDS):
                raise Refused(f"{LEDGER} line {n}: {len(rec)} fields, expected {len(FIELDS)}")
            rows.append(dict(zip(FIELDS, rec)))
    return rows


def ordered(rows, phases):
    """Guide order: each phase's build pockets, its added build pockets, its prove pockets, its added prove pockets."""
    by_id = {r["id"]: r for r in rows}
    guide_ids = {i for i, _, _ in expected(phases)}
    added = {}
    for r in rows:
        if r["id"] not in guide_ids:
            added.setdefault(r["phase"], []).append(r)
    out = []
    for p, pockets in phases.items():
        out += [by_id[f"{p}-A.{label}"] for label, _ in pockets if f"{p}-A.{label}" in by_id]
        out += added.get(f"{p}-A", [])
        out += [by_id[f"{p}-B.{n}"] for n, _ in PROVE if f"{p}-B.{n}" in by_id]
        out += added.get(f"{p}-B", [])
    return out


def write_ledger(root, rows, phases):
    rows = ordered(rows, phases)
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(FIELDS)
    for r in rows:
        w.writerow([r[f] for f in FIELDS])
    path = root / LEDGER
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(buf.getvalue(), encoding="utf-8")
    tmp.replace(path)


def validate(rows, phases, allow_missing=False):
    """The total cannot shrink: every guide and prove pocket has a row, ids are unique, statuses are known."""
    seen, problems = set(), []
    for r in rows:
        m = ID.match(r["id"])
        if not m:
            problems.append(f"bad id {r['id']!r} (expected like P001-A.A, P050-A.1A or P001-B.1)")
            continue
        if r["id"] in seen:
            problems.append(f"duplicate id {r['id']}")
        seen.add(r["id"])
        if m.group(1) not in phases:
            problems.append(f"{r['id']}: phase {m.group(1)} is not in the guide")
        if r["phase"] != f"{m.group(1)}-{m.group(2)}":
            problems.append(f"{r['id']}: the phase column says {r['phase']!r}")
        if r["status"] not in STATUSES:
            problems.append(f"{r['id']} has unknown status {r['status']!r} (allowed: {', '.join(STATUSES)})")
    if not allow_missing:
        missing = [i for i, _, _ in expected(phases) if i not in seen]
        if missing:
            more = " …" if len(missing) > 10 else ""
            problems.append(f"{len(missing)} guide or prove pocket(s) missing, so the total would shrink: "
                            f"{', '.join(missing[:10])}{more}")
    if problems:
        raise Refused(f"{LEDGER} is invalid:\n  " + "\n  ".join(problems))


def row_of(rows, pid):
    for r in rows:
        if r["id"] == pid:
            return r
    raise Refused(f"{pid} is not in the ledger")


# ---------------------------------------------------------------- what is committed at HEAD

class Head:
    """Files of the commit HEAD points to, read once per run. Evidence, specs and tests count only when committed."""

    def __init__(self, root):
        self.root = root
        r = git(root, "ls-tree", "-r", "-z", "--name-only", "HEAD", check=False)
        self.files = [f for f in r.stdout.split("\0") if f] if r.returncode == 0 else []
        self.cache = {}
        self.test_texts = None

    def read(self, paths):
        todo = [p for p in paths if p not in self.cache]
        if todo:
            data = "".join(f"HEAD:{p}\n" for p in todo).encode()
            out = subprocess.run(["git", "-C", str(self.root), "cat-file", "--batch"], input=data, capture_output=True).stdout
            i = 0
            for p in todo:
                nl = out.index(b"\n", i)
                header = out[i:nl].decode("utf-8", "replace")
                i = nl + 1
                if header.endswith((" missing", " ambiguous")):
                    self.cache[p] = None
                    continue
                size = int(header.rsplit(" ", 1)[1])
                self.cache[p] = out[i:i + size].decode("utf-8", "replace")
                i += size + 1
        return {p: self.cache[p] for p in paths}

    def text(self, path):
        return self.read([path])[path]

    def under(self, prefix):
        return [f for f in self.files if f.startswith(prefix)]

    def tests(self):
        if self.test_texts is None:
            paths = [f for f in self.files if TEST_FILE.search(f) and not f.startswith(NOT_SEARCHED) and "node_modules/" not in f]
            self.test_texts = self.read(paths)
        return self.test_texts


def run_problems(run):
    """Check 2 on a saved run: the command first, `exit code: 0` last, a pass, nothing failed, skipped or warned."""
    lines = run.rstrip("\n").splitlines()
    problems = []
    if not lines or not lines[0].startswith("$ "):
        problems.append("tests.txt must start with the command, as `$ <command>`")
    last = lines[-1].strip() if lines else ""
    code = re.fullmatch(r"exit code: (-?\d+)", last)
    if not code:
        problems.append("tests.txt must end with `exit code: <n>`")
    elif code.group(1) != "0":
        problems.append(f"the run ended with exit code {code.group(1)}")
    body = "\n".join(lines[1:-1])
    if re.search(r"^ℹ tests \d+", body, re.M):          # node's test runner (the rule of scripts/suite-check.mjs)
        for kind in ("fail", "skipped", "todo", "cancelled"):
            n = sum(int(x) for x in re.findall(rf"^ℹ {kind} (\d+)$", body, re.M))
            if n:
                problems.append(f"the run shows {kind} {n}")
        if not re.search(r"^ℹ pass [1-9]", body, re.M):
            problems.append("the run shows no passing test")
    elif not PASS_MARK.search(body):
        problems.append("the run shows no pass (node's `ℹ pass N`, Gradle's `BUILD SUCCESSFUL` or `N passed`)")
    warnings = sum(1 for line in lines if WARNING.search(line))
    if warnings:
        problems.append(f"the run printed {warnings} warning(s)")
    if any(line.startswith("Picked up ") for line in lines):
        problems.append("the run still holds JVM `Picked up` lines")
    return problems


def spec_tests(spec):
    """The test names listed as `- \\`name\\`` in the spec's '## Tests' section."""
    section = re.search(r"^## Tests\s*$(.*?)(?=^## |\Z)", spec, re.M | re.S)
    return re.findall(r"^\s*- `([^`]+)`", section.group(1), re.M) if section else []


def is_skipped(lines, i):
    """The test's own line, and the annotation or decorator lines just above it, carry no skip marker."""
    if SKIPPED.search(lines[i]):
        return True
    j = i - 1
    while j >= 0 and (not lines[j].strip() or lines[j].strip().startswith("@")):
        if SKIPPED.search(lines[j]):
            return True
        j -= 1
    return False


def passed(run, name):
    if re.search(r"^ℹ tests \d+", run, re.M):            # node prints "✔ <name> (<time>)" for a passing test
        return re.search(rf"^\s*✔ {re.escape(name)} \(", run, re.M) is not None
    return any(name in line and not re.search(r"FAIL|✖|SKIP", line) for line in run.splitlines()[1:])


def verify(root, head, row):
    """Checks 1 to 3 for a pocket claimed done. Returns the problems; none means it counts."""
    pid, problems = row["id"], []
    commit = row["commit"].strip()
    own = (f"evidence/{pid}/", f"specs/{pid}-", f"previews/{pid}/")
    if not commit:
        problems.append("check 1: the ledger has no commit")
    elif git(root, "cat-file", "-e", f"{commit}^{{commit}}", check=False).returncode != 0:
        problems.append(f"check 1: commit {commit[:12]} is not in this repository")
    elif git(root, "merge-base", "--is-ancestor", commit, "HEAD", check=False).returncode != 0:
        problems.append(f"check 1: commit {commit[:12]} is not in the current branch's history")
    else:
        files = git(root, "diff-tree", "--root", "--no-commit-id", "--name-only", "-r", commit).stdout.splitlines()
        if not any(f.startswith(own) for f in files):
            problems.append(f"check 1: commit {commit[:12]} touches none of evidence/{pid}/, specs/{pid}-*/, previews/{pid}/")

    if row["evidence"] != f"evidence/{pid}/":
        problems.append(f"check 2: the evidence column must say evidence/{pid}/")
    run = head.text(f"evidence/{pid}/tests.txt")
    if run is None:
        problems.append(f"check 2: evidence/{pid}/tests.txt is not committed")
    else:
        problems += [f"check 2: {p}" for p in run_problems(run)]

    specs = [f for f in head.under("specs/") if re.fullmatch(rf"specs/{re.escape(pid)}-[^/]+/spec\.md", f)]
    if len(specs) != 1:
        problems.append(f"check 3: expected one committed spec at specs/{pid}-*/spec.md, found {len(specs)}")
        return problems
    spec = head.text(specs[0])
    if re.search(r"^Changes a screen:\s*yes\b", spec, re.I | re.M):
        if not any(IMAGE.search(f) for f in head.under(f"previews/{pid}/")):
            problems.append(f"check 2: the spec says it changes a screen, but previews/{pid}/ holds no committed image")
    names = spec_tests(spec)
    if not names:
        problems.append(f"check 3: {specs[0]} names no test in its '## Tests' section")
    for name in names:
        quoted = (f'"{name}"', f"'{name}'", f"`{name}`")
        found = [(path, lines, i) for path, text in head.tests().items() if text and name in text
                 for lines in [text.splitlines()] for i, line in enumerate(lines) if any(q in line for q in quoted)]
        if not found:
            problems.append(f"check 3: `{name}` is in no committed test file")
            continue
        skipped = sorted({path for path, lines, i in found if is_skipped(lines, i)})
        if skipped:
            problems.append(f"check 3: `{name}` is skipped or disabled in {', '.join(skipped)}")
        if run is not None and not passed(run, name):
            problems.append(f"check 3: `{name}` did not pass in evidence/{pid}/tests.txt")
    return problems


def summarize(root, rows):
    head = Head(root)
    verified, failing = [], []
    for r in rows:
        if r["status"] == "done":
            problems = verify(root, head, r)
            if problems:
                failing.append((r["id"], problems))
            else:
                verified.append(r["id"])
    total = len(rows)
    return {"head": head, "total": total, "verified": verified, "failing": failing,
            "counts": {k: sum(1 for r in rows if r["status"] == k) for k in STATUSES},
            "bp": len(verified) * 10000 // total if total else 0}


def progress_line(done, total, bp, at):
    return f"PROGRESS {pct(bp)}%  ({done:,} / {total:,} pockets)   scripts/progress.py at {at:%H:%M} IST"


def run_command(root, command, timeout):
    """Run a saved test command in the repository, stdout and stderr together, in the order they were written."""
    env = {k: v for k, v in os.environ.items() if k != "NODE_TEST_CONTEXT"}   # a test runner's own context is not passed on
    try:
        p = subprocess.run(["bash", "-c", command], cwd=root, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                           timeout=timeout)
        return p.returncode, p.stdout.decode("utf-8", "replace")
    except subprocess.TimeoutExpired as e:
        return 124, (e.stdout or b"").decode("utf-8", "replace") + f"\n(timed out after {timeout} s)\n"


# ---------------------------------------------------------------- commands

def cmd_seed(root, args):
    phases = guide(root)
    rows = read_ledger(root, must_exist=False)
    validate(rows, phases, allow_missing=True)
    have = {r["id"] for r in rows}
    added = [dict(id=i, phase=p, title=t, status="todo", commit="", evidence="") for i, p, t in expected(phases) if i not in have]
    write_ledger(root, rows + added, phases)
    print(f"seed: added {len(added)} rows ({len(rows) + len(added):,} pockets in all)")
    return 0


def cmd_add(root, args):
    phases = guide(root)
    rows = read_ledger(root)
    validate(rows, phases)
    m = ID.match(args.id)
    if not m:
        raise Refused(f"bad id {args.id!r} (expected like P001-A.S4 or P012-B.5)")
    if m.group(1) not in phases:
        raise Refused(f"phase {m.group(1)} is not in the guide")
    if any(r["id"] == args.id for r in rows):
        raise Refused(f"{args.id} is already in the ledger")
    title = one_line(args.title)
    if not title:
        raise Refused("a title is needed")
    rows.append(dict(id=args.id, phase=f"{m.group(1)}-{m.group(2)}", title=title, status="todo", commit="", evidence=""))
    write_ledger(root, rows, phases)
    print(f"added {args.id} ({len(rows):,} pockets in all; the percent can go down)")
    return 0


def cmd_status(root, args):
    phases = guide(root)
    rows = read_ledger(root)
    validate(rows, phases)
    at = now()
    s = summarize(root, rows)
    if args.json:
        print(json.dumps({"percent": pct(s["bp"]), "done": len(s["verified"]), "total": s["total"],
                          "at": at.isoformat(timespec="minutes"), "counts": s["counts"], "verified": s["verified"],
                          "failing": [{"id": i, "problems": p} for i, p in s["failing"]]}, indent=1, ensure_ascii=False))
    else:
        print(progress_line(len(s["verified"]), s["total"], s["bp"], at))
        c = s["counts"]
        print(f"done (verified) {len(s['verified']):,} · claimed done but failing a check {len(s['failing']):,} · "
              f"doing {c['doing']:,} · todo {c['todo']:,} · blocked {c['blocked']:,}")
        for pid, problems in s["failing"]:
            for p in problems:
                print(f"{pid}: {p}")
    return 1 if s["failing"] else 0


def cmd_mark(root, args):
    phases = guide(root)
    rows = read_ledger(root)
    validate(rows, phases)
    if args.status not in STATUSES:
        raise Refused(f"unknown status {args.status!r} (allowed: {', '.join(STATUSES)})")
    row = row_of(rows, args.id)
    if args.status == "done":
        commit = args.commit or git(root, "log", "-1", "--format=%H", "--", f"evidence/{args.id}/", check=False).stdout.strip()
        if not commit:
            print(f"{args.id}: no commit touches evidence/{args.id}/; record its tests and commit them first", file=sys.stderr)
            return 1
        full = git(root, "rev-parse", "--verify", "--quiet", f"{commit}^{{commit}}", check=False).stdout.strip()
        candidate = dict(row, status="done", commit=full or commit, evidence=f"evidence/{args.id}/")
        problems = verify(root, Head(root), candidate)
        if problems:
            for p in problems:
                print(f"{args.id}: {p}", file=sys.stderr)
            print(f"{args.id}: not marked done", file=sys.stderr)
            return 1
        row.update(candidate)
    else:
        row["status"] = args.status
    write_ledger(root, rows, phases)
    print(f"{args.id}: {row['status']}" + (f" (commit {row['commit'][:12]})" if row["status"] == "done" else ""))
    return 0


def cmd_record(root, args, command):
    rows = read_ledger(root)
    row_of(rows, args.id)
    if not ID.match(args.id):
        raise Refused(f"bad id {args.id!r}")
    command = command[0] if len(command) == 1 else shlex.join(command)
    if not command.strip():
        raise Refused("no command given after --")
    head = git(root, "rev-parse", "--short=7", "HEAD", check=False).stdout.strip() or "no commit yet"
    code, output = run_command(root, command, args.timeout)
    kept = [line for line in output.splitlines() if not line.startswith("Picked up ")]
    text = "\n".join([f"$ {command}",
                      f"# recorded {now():%Y-%m-%d %H:%M} IST at {head} by scripts/progress.py record; lines starting with "
                      "\"Picked up \" (the JVM's proxy banner) are left out, nothing else (NOTES.md)",
                      *kept, f"exit code: {code}"]) + "\n"
    folder = root / "evidence" / args.id
    made = not folder.exists()
    folder.mkdir(parents=True, exist_ok=True)
    pending = folder / ".tests.pending.txt"
    pending.write_text(text, encoding="utf-8")
    try:
        scan = subprocess.run(["node", str(TOOLS / "scan-logs.mjs"), str(pending)], capture_output=True, text=True)
        clean = scan.returncode == 0
    except FileNotFoundError:
        scan, clean = None, False
    if not clean:
        pending.unlink()
        if made:
            folder.rmdir()
        try:
            hits = json.loads(scan.stdout).get("hits", []) if scan else ["node is not installed, so the output was not scanned"]
        except ValueError:
            hits = ["the scanner gave no result"]
        print(f"record refused: the output holds secret-looking or personal data; nothing saved ({len(hits)} hit(s))",
              file=sys.stderr)
        for h in hits[:10]:
            print("  " + h.replace(str(pending), f"evidence/{args.id}/tests.txt"), file=sys.stderr)
        return 4
    pending.replace(folder / "tests.txt")
    print(f"recorded evidence/{args.id}/tests.txt (exit code {code})")
    for line in kept[-10:]:
        print("  " + line)
    return code


def previous_entry(root):
    path = root / PROGRESS_MD
    if not path.exists():
        return None
    m = re.search(r"^<!-- progress (\{.*?\}) -->$", path.read_text(encoding="utf-8"), re.M)
    return json.loads(m.group(1)) if m else None


def since_line(prev, at, bp, done_ids, total):
    if prev is None:
        return "Pichhle 3 ghante: yeh pehla update hai, isse pehle ka record nahi"
    then = datetime.fromisoformat(prev["at"]).astimezone(IST)
    h, m = divmod(max(0, int((at - then).total_seconds() // 60)), 60)
    span = " ".join(x for x in ((f"{h} ghanta" if h == 1 else f"{h} ghante") if h else "", f"{m} min" if m or not h else "") if x)
    before = set(prev.get("done", []))
    new = [p for p in done_ids if p not in before]
    lost = sorted(before - set(done_ids))
    delta = bp - prev["bp"]
    text = (f"Pichhle {span} ({then:%H:%M} IST se): {'+' if delta >= 0 else '-'}{pct(abs(delta))}% "
            f"({len(new)} pocket{'' if len(new) == 1 else 's'})")
    if new:
        text += ": " + ", ".join(new[:8]) + (f" aur {len(new) - 8}" if len(new) > 8 else "")
    if lost:
        text += " · wapas doing: " + ", ".join(lost[:8])
    if prev["total"] != total:
        why = "naye pockets jude, isliye percent ghat sakta hai" if total > prev["total"] else "pockets kam hue"
        text += f" · total badla: {prev['total']:,} → {total:,} ({why})"
    return text


def write_progress(root, at, lines, meta):
    path = root / PROGRESS_MD
    old = path.read_text(encoding="utf-8") if path.exists() else PROGRESS_HEADER
    # Only the newest entry keeps the list of done pockets (the next update compares against it).
    old = re.sub(r"^<!-- progress (\{.*?\}) -->$",
                 lambda m: "<!-- progress " + json.dumps({k: v for k, v in json.loads(m.group(1)).items() if k != "done"},
                                                         separators=(",", ":")) + " -->", old, count=1, flags=re.M)
    entry = (f"## {at:%Y-%m-%d %H:%M} IST\n<!-- progress {json.dumps(meta, separators=(',', ':'))} -->\n"
             "```text\n" + "\n".join(lines) + "\n```\n")
    head, sep, rest = old.partition("\n## ")
    new = head.rstrip("\n") + "\n\n" + entry + ("\n## " + rest if sep else "")
    path.write_text(new, encoding="utf-8")


def cmd_update(root, args):
    phases = guide(root)
    rows = read_ledger(root)
    validate(rows, phases)
    at = now()
    s = summarize(root, rows)
    moved = []
    for pid, problems in s["failing"]:                 # claimed done, but a check fails: back to doing
        row_of(rows, pid)["status"] = "doing"
        moved.append(pid)
        for p in problems:
            print(f"{pid}: {p}", file=sys.stderr)
    pool = sorted(s["verified"])
    rng = random.Random(args.seed) if args.seed is not None else random.SystemRandom()
    picked = rng.sample(pool, min(3, len(pool)))
    failed = []
    for pid in picked:                                 # check 4: run the saved command again
        command = s["head"].text(f"evidence/{pid}/tests.txt").splitlines()[0][2:]
        code, output = run_command(root, command, args.timeout)
        if code != 0:
            failed.append(pid)
            row_of(rows, pid)["status"] = "doing"
            print(f"{pid}: re-check failed (exit code {code}): {command}", file=sys.stderr)
            for line in [x for x in output.splitlines() if x.lstrip().startswith("✖") or "FAILED" in x][:10]:
                print("  " + line, file=sys.stderr)
    if moved or failed:
        write_ledger(root, rows, phases)
    done_ids = [p for p in s["verified"] if p not in failed]
    total = s["total"]
    bp = len(done_ids) * 10000 // total if total else 0
    if not picked:
        check = "Jaanch: abhi koi done pocket nahi, dobara test karne ko kuch nahi"
    else:
        n = len(picked)
        lead = "3 random done pockets" if len(pool) >= 3 else f"sabhi {n} done pocket{'' if n == 1 else 's'}"
        check = f"Jaanch: {lead} dobara test kiye: {n - len(failed)}/{n} pass"
        if failed:
            check += f" (fail, wapas doing: {', '.join(failed)})"
    if moved:
        check += f" · check fail, wapas doing: {', '.join(moved[:8])}"
    lines = [progress_line(len(done_ids), total, bp, at),
             since_line(previous_entry(root), at, bp, done_ids, total),
             f"Abhi chal raha: {one_line(args.now) or 'kuch nahi'}",
             f"Atka hua: {one_line(args.blocked) or 'kuch nahi'}",
             check,
             f"Agla: {one_line(args.next) or 'tay nahi'}"]
    write_progress(root, at, lines, {"at": at.isoformat(timespec="minutes"), "bp": bp, "total": total, "done": done_ids})
    print("\n".join(lines))
    print(f"(written at the top of {PROGRESS_MD})")
    return 0


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    command = None
    if "--" in argv:                                   # only `record` takes a command, after --
        i = argv.index("--")
        argv, command = argv[:i], argv[i + 1:]
    ap = argparse.ArgumentParser(prog="scripts/progress.py", description="Progress in percent, from plan/progress.csv.")
    ap.add_argument("--root", default=str(Path(__file__).resolve().parents[1]), help="the repository (default: this one)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("seed", help="add a row for every guide and prove pocket that has none")
    a = sub.add_parser("add", help="add a pocket found by a converge step")
    a.add_argument("id")
    a.add_argument("--title", required=True)
    st = sub.add_parser("status", help="the percent; read-only")
    st.add_argument("--json", action="store_true")
    mk = sub.add_parser("mark", help="set a status; done needs checks 1-3")
    mk.add_argument("id")
    mk.add_argument("status")
    mk.add_argument("--commit", help="default: the last commit that touched evidence/<id>/")
    rc = sub.add_parser("record", help="run a pocket's tests: record <id> -- <command>; exits with the command's code")
    rc.add_argument("id")
    rc.add_argument("--timeout", type=int, default=3600)
    up = sub.add_parser("update", help="checks 1-4 and the 6-line entry at the top of PROGRESS.md")
    up.add_argument("--now", default="", help="what is running now")
    up.add_argument("--blocked", default="", help="what is stuck (empty: kuch nahi)")
    up.add_argument("--next", default="", help="the next pocket")
    up.add_argument("--seed", type=int, help="tests only: a fixed choice of pockets to re-check")
    up.add_argument("--timeout", type=int, default=3600)
    args = ap.parse_args(argv)
    root = Path(args.root).resolve()
    try:
        if args.cmd == "record":
            if not command:
                raise Refused("record needs the test command after --")
            return cmd_record(root, args, command)
        if command is not None:
            raise Refused("only record takes a command after --")
        return {"seed": cmd_seed, "add": cmd_add, "status": cmd_status, "mark": cmd_mark, "update": cmd_update}[args.cmd](root, args)
    except Refused as e:
        print(f"progress: {e}", file=sys.stderr)
        return e.code


if __name__ == "__main__":
    sys.exit(main())
