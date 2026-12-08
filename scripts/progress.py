#!/usr/bin/env python3
"""P001-A.PROG: the build's progress in percent, from the ledger plan/progress.csv (CLAUDE.md, the owner's rule of 8 Dec 2026).

Commands: seed, add, status, mark, record, update (`python3 scripts/progress.py -h`).
The percent is floor(done x 10000 / total) / 100: two decimals, never rounded up. Only this script's output is ever reported.
Anti-hallucination checks: (1) the ledger's commit exists, is in this branch's history and touches the pocket's own folders;
(2) evidence/<id>/tests.txt holds the command, a pass and exit code 0, plus committed images in previews/<id>/ when the spec
says it changes a screen; (3) every test named in the spec exists, is not skipped and passed in that run; (4) `update`
re-runs 3 random done pockets. Evidence, specs and tests count only when committed: they are read at HEAD.
Exit codes: 0 fine; 1 a pocket fails a check (status, mark); 2 bad input or an invalid ledger; 4 record refused the output;
otherwise `record` exits with its command's code.
"""
import argparse
import csv
import json
import os
import random
import re
import shlex
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")
SCANNER = Path(__file__).resolve().parent / "scan-logs.mjs"
PHASES_DIR = "memory/product/TRIBE-BUILD-GUIDE/phases"
LEDGER = "plan/progress.csv"
PROGRESS_MD = "PROGRESS.md"
FIELDS = ["id", "phase", "title", "status", "commit", "evidence"]
STATUSES = ("todo", "doing", "done", "blocked")
PROVE = ("Benchmark run", "Design gate", "Independent review", "Device regression")    # the prove pockets B.1 to B.4
POCKET = re.compile(r"^- \*\*([0-9]?[A-Z])\.\*\*\s*(.*)$")       # a pocket line in a guide phase file
FEATURE = re.compile(r"^### (\S+) · ")                            # "### C13 · Creator statements and fees"
ID = re.compile(r"^(P\d{3})-([AB])\.([A-Za-z0-9]+)$")
TEST_FILE = re.compile(r"(\.test\.(mjs|cjs|js|ts|tsx)|Tests?\.kt|(^|/)test_[^/]*\.py|_test\.py)$")
SKIPPED = re.compile(r"\b(test|it|describe)\.(skip|todo)\(|\{\s*(skip|todo):\s*(true|[\"'])|@Ignore\b|@Disabled\b"
                     r"|@pytest\.mark\.skip|\bx(it|test|describe)\(")
WARNING = re.compile(r"^(# )?\(node:\d+\) \[?\w*Warning|^\s*(# )?(Warning|DeprecationWarning|ExperimentalWarning):")  # TAP adds "# "
PASS_MARK = re.compile(r"^BUILD SUCCESSFUL|\b[1-9]\d* passed\b", re.M)          # Gradle, pytest
IMAGE = re.compile(r"\.(png|webp|jpe?g)$", re.I)
PROGRESS_HEADER = ("# PROGRESS\n\nThe newest update is first. Every percent here is the output of "
                   "`python3 scripts/progress.py update`, pasted unchanged (CLAUDE.md, the owner's progress rule). "
                   "Ledger: `plan/progress.csv`.\n")


class Refused(Exception):
    """Bad input or an invalid ledger: exit code 2."""


def now():
    fixed = os.environ.get("PROGRESS_NOW")             # tests only: a fixed clock
    return datetime.fromisoformat(fixed).astimezone(IST) if fixed else datetime.now(IST)


def git(root, *args):
    return subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True, check=False)


def pct(bp):
    """Basis points (hundredths of a percent) as '12.34'."""
    return f"{bp // 100}.{bp % 100:02d}"


def basis_points(done, total):
    return done * 10000 // total if total else 0


def one_line(text):
    return " ".join(str(text).split())


# ---------------------------------------------------------------- the guide and the ledger

def title_of(rest):
    bold = re.match(r"\*\*(.+?)\*\*", rest.strip())
    title = bold.group(1) if bold else re.split(r"(?<=[.:])\s", rest.strip(), maxsplit=1)[0]
    return title.replace("`", "").strip().rstrip(".:").strip()[:120]


def guide(root):
    """{'P001': [(label, title), ...]} in file order: lines `- **A.**` or `- **1A.**` before 'Done means proven'."""
    folder = root / PHASES_DIR
    if not folder.is_dir():
        raise Refused(f"no guide phases at {PHASES_DIR}")
    phases = {}
    for f in sorted(folder.glob("P[0-9][0-9][0-9].md")):
        text = re.split(r"^## Done means proven", f.read_text(encoding="utf-8"), maxsplit=1, flags=re.M)[0]
        pockets, feature = [], ""
        for line in text.splitlines():
            if m := FEATURE.match(line):
                feature = m.group(1) + ": "
            elif m := POCKET.match(line):
                pockets.append((m.group(1), feature + title_of(m.group(2))))
        phases[f.stem] = pockets
    return phases


def expected(phases):
    """[(id, title)] in guide order: each phase's build pockets, then its 4 prove pockets."""
    rows = []
    for p, pockets in phases.items():
        rows += [(f"{p}-A.{label}", title) for label, title in pockets]
        rows += [(f"{p}-B.{n}", title) for n, title in enumerate(PROVE, 1)]
    return rows


def new_row(pid, title):
    return dict(id=pid, phase=pid.split(".")[0], title=title, status="todo", commit="", evidence="")


def read_ledger(root):
    path = root / LEDGER
    if not path.exists():
        raise Refused(f"no ledger at {LEDGER}; run: python3 scripts/progress.py seed")
    with path.open(newline="", encoding="utf-8") as fh:
        header, *records = list(csv.reader(fh)) or [[]]
    if header != FIELDS:
        raise Refused(f"{LEDGER}: the header must be {','.join(FIELDS)}")
    for n, rec in enumerate(records, start=2):
        if rec and len(rec) != len(FIELDS):
            raise Refused(f"{LEDGER} line {n}: {len(rec)} fields, expected {len(FIELDS)}")
    return [dict(zip(FIELDS, rec, strict=True)) for rec in records if rec]


def validate(rows, phases, complete=True):
    """The total cannot shrink: every guide and prove pocket has a row, ids are unique, statuses are known."""
    problems, seen = [], set()
    for r in rows:
        pid, m = r["id"], ID.match(r["id"])
        if not m:
            problems.append(f"bad id {pid!r} (expected like P001-A.A, P050-A.1A or P001-B.1)")
            continue
        if pid in seen:
            problems.append(f"duplicate id {pid}")
        seen.add(pid)
        if m.group(1) not in phases:
            problems.append(f"{pid}: phase {m.group(1)} is not in the guide")
        if r["phase"] != f"{m.group(1)}-{m.group(2)}":
            problems.append(f"{pid}: the phase column says {r['phase']!r}")
        if r["status"] not in STATUSES:
            problems.append(f"{pid} has unknown status {r['status']!r} (allowed: {', '.join(STATUSES)})")
    missing = [pid for pid, _ in expected(phases) if pid not in seen] if complete else []
    if missing:
        problems.append(f"{len(missing)} guide or prove pocket(s) missing, so the total would shrink: "
                        f"{', '.join(missing[:10])}{' …' if len(missing) > 10 else ''}")
    if problems:
        raise Refused(f"the ledger {LEDGER} must be valid:\n  " + "\n  ".join(problems))


def load(root):
    phases, rows = guide(root), read_ledger(root)
    validate(rows, phases)
    return phases, rows


def write_ledger(root, rows, phases):
    """In guide order: in each phase half (A, then B), its guide pockets, then the pockets added to it, as added."""
    rank = {pid: n for n, (pid, _) in enumerate(expected(phases))}
    path = root / LEDGER
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    with tmp.open("w", newline="", encoding="utf-8") as fh:
        out = csv.DictWriter(fh, FIELDS, lineterminator="\n")
        out.writeheader()
        out.writerows(sorted(rows, key=lambda r: (r["phase"], rank.get(r["id"], len(rank)))))
    tmp.replace(path)


def row_of(rows, pid):
    row = next((r for r in rows if r["id"] == pid), None)
    if row is None:
        raise Refused(f"{pid} is not in the ledger")
    return row


# ---------------------------------------------------------------- checks 1 to 3, on what is committed at HEAD

class Head:
    """The files of the commit HEAD points to, read once per run."""

    def __init__(self, root):
        self.root, self.texts, self.test_texts = root, {}, None
        ls = git(root, "ls-tree", "-r", "-z", "--name-only", "HEAD")
        self.files = [f for f in ls.stdout.split("\0") if f] if ls.returncode == 0 else []
        self.committed = set(self.files)

    def read(self, paths):
        """{path: text, or None when it is not committed}; one `git cat-file --batch` for the paths not read yet."""
        todo = [p for p in paths if p not in self.texts]
        self.texts.update(dict.fromkeys(todo))
        todo = [p for p in todo if p in self.committed]
        if todo:
            out = subprocess.run(["git", "-C", str(self.root), "cat-file", "--batch"], capture_output=True, check=False,
                                 input="".join(f"HEAD:{p}\n" for p in todo).encode()).stdout
            i = 0
            for p in todo:                             # each answer: "<oid> <type> <size>\n<content>\n" or "<name> missing\n"
                nl = out.index(b"\n", i)
                size, i = out[i:nl].rsplit(b" ", 1)[-1], nl + 1
                if size.isdigit():
                    self.texts[p] = out[i:i + int(size)].decode("utf-8", "replace")
                    i += int(size) + 1
        return {p: self.texts[p] for p in paths}

    def text(self, path):
        return self.read([path])[path]

    def under(self, prefix):
        return [f for f in self.files if f.startswith(prefix)]

    def tests(self):
        """The committed test files, outside memory/, legacy/ and node_modules/."""
        if self.test_texts is None:
            self.test_texts = self.read([f for f in self.files if TEST_FILE.search(f)
                                         and not f.startswith(("memory/", "legacy/")) and "node_modules/" not in f])
        return self.test_texts


def run_problems(run):
    """Check 2 on a saved run: the command first, `exit code: 0` last, a pass, nothing failed, skipped or warned."""
    lines = run.rstrip("\n").splitlines() or [""]
    problems = [] if lines[0].startswith("$ ") else ["tests.txt must start with the command, as `$ <command>`"]
    code = re.fullmatch(r"exit code: (-?\d+)", lines[-1].strip())
    if not code:
        problems.append("tests.txt must end with `exit code: <n>`")
    elif code.group(1) != "0":
        problems.append(f"the run ended with exit code {code.group(1)}")
    body = "\n".join(lines[1:-1])
    node = re.search(r"^(ℹ|#) tests \d+", body, re.M)  # node's test runner: "ℹ" in its spec reporter, "#" in TAP
    if node:
        for kind in ("fail", "skipped", "todo", "cancelled"):
            n = sum(map(int, re.findall(rf"^{node.group(1)} {kind} (\d+)$", body, re.M)))
            if n:
                problems.append(f"the run shows {kind} {n}")
        if not re.search(rf"^{node.group(1)} pass [1-9]", body, re.M):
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
    """A skip marker on the test's own line, or on the blank or annotation lines just above it."""
    while True:
        if SKIPPED.search(lines[i]):
            return True
        i -= 1
        if i < 0 or lines[i].strip() and not lines[i].strip().startswith("@"):
            return False


def passed(run, name):
    """The test's own pass line: `✔ <name> (<time>)` in node's spec reporter, `ok <n> - <name>` in TAP (no SKIP or
    TODO after it), otherwise a line naming it without FAIL, ✖ or SKIP (Gradle, pytest)."""
    if re.search(r"^ℹ tests \d+", run, re.M):
        return re.search(rf"^\s*✔ {re.escape(name)} \(", run, re.M) is not None
    if re.search(r"^# tests \d+", run, re.M):
        return re.search(rf"^\s*ok \d+ - {re.escape(name)}$", run, re.M) is not None
    return any(name in line and not re.search(r"FAIL|✖|SKIP", line) for line in run.splitlines()[1:])


def test_problems(head, pid, run, name):
    """Check 3 for one test the spec names: it is in a committed test file, not skipped there, and passed in the run."""
    quoted = (f'"{name}"', f"'{name}'", f"`{name}`")
    found = [(path, lines, i) for path, text in head.tests().items() if text and name in text
             for lines in [text.splitlines()] for i, line in enumerate(lines) if any(q in line for q in quoted)]
    if not found:
        return [f"check 3: `{name}` is in no committed test file"]
    skipped = sorted({path for path, lines, i in found if is_skipped(lines, i)})
    problems = [f"check 3: `{name}` is skipped or disabled in {', '.join(skipped)}"] if skipped else []
    if run is not None and not passed(run, name):
        problems.append(f"check 3: `{name}` did not pass in evidence/{pid}/tests.txt")
    return problems


def commit_problems(root, pid, commit):
    """Check 1: the commit exists, is in the current branch's history and touches the pocket's own folders."""
    if not commit:
        return [f"check 1: no commit is recorded (mark takes the last one that touched evidence/{pid}/)"]
    if git(root, "cat-file", "-e", f"{commit}^{{commit}}").returncode:
        return [f"check 1: commit {commit[:12]} is not in this repository"]
    if git(root, "merge-base", "--is-ancestor", commit, "HEAD").returncode:
        return [f"check 1: commit {commit[:12]} is not in the current branch's history"]
    files = git(root, "diff-tree", "--root", "--no-commit-id", "--name-only", "-r", commit).stdout.splitlines()
    if not any(f.startswith((f"evidence/{pid}/", f"specs/{pid}-", f"previews/{pid}/")) for f in files):
        return [f"check 1: commit {commit[:12]} touches none of evidence/{pid}/, specs/{pid}-*/, previews/{pid}/"]
    return []


def verify(root, head, row):
    """Checks 1 to 3 for a pocket claimed done. Returns the problems; none means it counts."""
    pid = row["id"]
    problems = commit_problems(root, pid, row["commit"].strip())
    if row["evidence"] != f"evidence/{pid}/":
        problems.append(f"check 2: the evidence column must say evidence/{pid}/")
    run = head.text(f"evidence/{pid}/tests.txt")
    problems += [f"check 2: {p}" for p in run_problems(run)] if run is not None else [
        f"check 2: evidence/{pid}/tests.txt is not committed"]
    specs = [f for f in head.under("specs/") if re.fullmatch(rf"specs/{re.escape(pid)}-[^/]+/spec\.md", f)]
    if len(specs) != 1:
        return problems + [f"check 3: expected one committed spec at specs/{pid}-*/spec.md, found {len(specs)}"]
    spec = head.text(specs[0])
    screen = re.search(r"^Changes a screen:\s*yes\b", spec, re.I | re.M)
    if screen and not any(map(IMAGE.search, head.under(f"previews/{pid}/"))):
        problems.append(f"check 2: the spec says it changes a screen, but previews/{pid}/ holds no committed image")
    listed = spec_tests(spec)
    if not listed:
        problems.append(f"check 3: {specs[0]} names no test in its '## Tests' section")
    return problems + [p for name in listed for p in test_problems(head, pid, run, name)]


def summarize(root, rows):
    """The pockets claimed done that pass checks 1 to 3 (verified), those that do not (failing), and the percent."""
    head = Head(root)
    checked = [(r["id"], verify(root, head, r)) for r in rows if r["status"] == "done"]
    verified = [pid for pid, problems in checked if not problems]
    return {"head": head, "total": len(rows), "verified": verified, "bp": basis_points(len(verified), len(rows)),
            "failing": [(pid, problems) for pid, problems in checked if problems],
            "counts": {k: sum(r["status"] == k for r in rows) for k in STATUSES}}


def progress_line(done, total, bp, at):
    return f"PROGRESS {pct(bp)}%  ({done:,} / {total:,} pockets)   scripts/progress.py at {at:%H:%M} IST"


def run_command(root, command, timeout):
    """Run a saved test command in the repository, stdout and stderr together, in the order they were written."""
    env = {k: v for k, v in os.environ.items() if k != "NODE_TEST_CONTEXT"}   # a test runner's own context is not passed on
    try:
        p = subprocess.run(["bash", "-c", command], cwd=root, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                           timeout=timeout, check=False)
        return p.returncode, p.stdout.decode("utf-8", "replace")
    except subprocess.TimeoutExpired as e:
        return 124, (e.stdout or b"").decode("utf-8", "replace") + f"\n(timed out after {timeout} s)\n"


# ---------------------------------------------------------------- commands

def cmd_seed(root, args):
    phases = guide(root)
    rows = read_ledger(root) if (root / LEDGER).exists() else []
    validate(rows, phases, complete=False)
    have = {r["id"] for r in rows}
    added = [new_row(pid, title) for pid, title in expected(phases) if pid not in have]
    write_ledger(root, rows + added, phases)
    print(f"seed: added {len(added)} rows ({len(rows) + len(added):,} pockets in all)")
    return 0


def cmd_add(root, args):
    phases, rows = load(root)
    if not one_line(args.title):
        raise Refused("a title is needed")
    rows.append(new_row(args.id, one_line(args.title)))
    validate(rows, phases)                             # refuses a bad id, an id already there and a phase not in the guide
    write_ledger(root, rows, phases)
    print(f"added {args.id} ({len(rows):,} pockets in all; the percent can go down)")
    return 0


def cmd_status(root, args):
    _, rows = load(root)
    at, s = now(), summarize(root, rows)
    if args.json:
        print(json.dumps({"percent": pct(s["bp"]), "done": len(s["verified"]), "total": s["total"],
                          "at": at.isoformat(timespec="minutes"), "counts": s["counts"], "verified": s["verified"],
                          "failing": [{"id": i, "problems": p} for i, p in s["failing"]]}, indent=1, ensure_ascii=False))
        return 1 if s["failing"] else 0
    c = s["counts"]
    print(progress_line(len(s["verified"]), s["total"], s["bp"], at))
    print(f"done (verified) {len(s['verified']):,} · claimed done but failing a check {len(s['failing']):,} · "
          f"doing {c['doing']:,} · todo {c['todo']:,} · blocked {c['blocked']:,}")
    for pid, problems in s["failing"]:
        print("\n".join(f"{pid}: {p}" for p in problems))
    return 1 if s["failing"] else 0


def cmd_mark(root, args):
    phases, rows = load(root)
    row = row_of(rows, args.id)
    if args.status == "done":
        commit = args.commit or git(root, "log", "-1", "--format=%H", "--", f"evidence/{args.id}/").stdout.strip()
        full = git(root, "rev-parse", "--verify", "--quiet", f"{commit}^{{commit}}").stdout.strip() if commit else ""
        candidate = dict(row, status="done", commit=full or commit, evidence=f"evidence/{args.id}/")
        problems = verify(root, Head(root), candidate)
        if problems:
            print("\n".join(f"{args.id}: {p}" for p in problems + ["not marked done"]), file=sys.stderr)
            return 1
        row.update(candidate)
    row["status"] = args.status
    write_ledger(root, rows, phases)
    print(f"{args.id}: {args.status}" + (f" (commit {row['commit'][:12]})" if args.status == "done" else ""))
    return 0


def secret_hits(text):
    """What scripts/scan-logs.mjs finds in the text (secrets, personal data); a scanner that cannot run is a hit too."""
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "tests.txt"
        path.write_text(text, encoding="utf-8")
        try:
            scan = subprocess.run(["node", str(SCANNER), str(path)], capture_output=True, text=True, check=False)
            return [] if scan.returncode == 0 else [h.replace(str(path), "tests.txt") for h in json.loads(scan.stdout)["hits"]]
        except (OSError, ValueError, KeyError):
            return ["the scanner could not run, so the output was not scanned"]


def cmd_record(root, args):
    if not ID.match(args.id):
        raise Refused(f"bad id {args.id!r}")
    row_of(read_ledger(root), args.id)
    command = args.command[0] if len(args.command) == 1 else shlex.join(args.command)
    if not command.strip():
        raise Refused("no command given after --")
    head = git(root, "rev-parse", "--short=7", "HEAD").stdout.strip() or "no commit yet"
    code, output = run_command(root, command, args.timeout)
    kept = [line for line in output.splitlines() if not line.startswith("Picked up ")]
    text = "\n".join([f"$ {command}",
                      f"# recorded {now():%Y-%m-%d %H:%M} IST at {head} by scripts/progress.py record; lines starting with "
                      "\"Picked up \" (the JVM's proxy banner) are left out, nothing else (NOTES.md)",
                      *kept, f"exit code: {code}"]) + "\n"
    hits = secret_hits(text)
    if hits:
        print(f"record refused: the output holds secret-looking or personal data; nothing saved ({len(hits)} hit(s))",
              *["  " + h for h in hits[:10]], sep="\n", file=sys.stderr)
        return 4
    folder = root / "evidence" / args.id
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "tests.txt").write_text(text, encoding="utf-8")
    print(f"recorded evidence/{args.id}/tests.txt (exit code {code})", *["  " + line for line in kept[-10:]], sep="\n")
    return code


# ---------------------------------------------------------------- update: check 4 and the entry in PROGRESS.md

def recheck(root, head, pool, seed, timeout):
    """Check 4: run the saved command of 3 random done pockets again. Returns (picked, failed)."""
    rng = random.Random(seed) if seed is not None else random.SystemRandom()
    picked, failed = rng.sample(pool, min(3, len(pool))), []
    for pid in picked:
        command = head.text(f"evidence/{pid}/tests.txt").splitlines()[0][2:]
        code, output = run_command(root, command, timeout)
        if code:
            failed.append(pid)
            shown = [x for x in output.splitlines() if x.lstrip().startswith(("✖", "not ok")) or "FAILED" in x][:10]
            print(f"{pid}: re-check failed (exit code {code}): {command}", *["  " + x for x in shown], sep="\n", file=sys.stderr)
    return picked, failed


def names(ids):
    return ", ".join(ids[:8]) + (f" aur {len(ids) - 8}" if len(ids) > 8 else "")


def check_line(done, picked, failed, moved):
    """Line 5: what checks 1 to 4 found."""
    n = len(picked)
    if not n:
        line = "Jaanch: abhi koi done pocket nahi, dobara test karne ko kuch nahi"
    else:
        lead = "3 random done pockets" if done >= 3 else f"sabhi {n} done pocket{'' if n == 1 else 's'}"
        line = f"Jaanch: {lead} dobara test kiye: {n - len(failed)}/{n} pass"
        line += f" (fail, wapas doing: {', '.join(failed)})" if failed else ""
    return line + (f" · check fail, wapas doing: {names(moved)}" if moved else "")


def since_line(prev, at, bp, done_ids, total):
    """Line 2: the time since the last update, the change in percent, the pockets done since then, a changed total."""
    if prev is None:
        return "Pichhle 3 ghante: yeh pehla update hai, isse pehle ka record nahi"
    then = datetime.fromisoformat(prev["at"]).astimezone(IST)
    h, m = divmod(max(0, int((at - then).total_seconds() // 60)), 60)
    span = " ".join([f"{h} {'ghanta' if h == 1 else 'ghante'}"] * bool(h) + [f"{m} min"] * bool(m or not h))
    before = set(prev.get("done", []))
    new, lost = [p for p in done_ids if p not in before], sorted(before - set(done_ids))
    delta = bp - prev["bp"]
    text = (f"Pichhle {span} ({then:%H:%M} IST se): {'+' if delta >= 0 else '-'}{pct(abs(delta))}% "
            f"({len(new)} pocket{'' if len(new) == 1 else 's'})")
    text += ": " + names(new) if new else ""
    text += " · wapas doing: " + names(lost) if lost else ""
    if prev["total"] != total:
        why = "naye pockets jude, isliye percent ghat sakta hai" if total > prev["total"] else "pockets kam hue"
        text += f" · total badla: {prev['total']:,} → {total:,} ({why})"
    return text


def previous_entry(root):
    path = root / PROGRESS_MD
    m = path.exists() and re.search(r"^<!-- progress (\{.*?\}) -->$", path.read_text(encoding="utf-8"), re.M)
    return json.loads(m.group(1)) if m else None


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
    path.write_text(head.rstrip("\n") + "\n\n" + entry + ("\n## " + rest if sep else ""), encoding="utf-8")


def cmd_update(root, args):
    phases, rows = load(root)
    at, s = now(), summarize(root, rows)
    moved = [pid for pid, _ in s["failing"]]          # claimed done, but a check fails: back to doing
    for pid, problems in s["failing"]:
        print("\n".join(f"{pid}: {p}" for p in problems), file=sys.stderr)
    picked, failed = recheck(root, s["head"], sorted(s["verified"]), args.seed, args.timeout)
    for pid in moved + failed:
        row_of(rows, pid)["status"] = "doing"
    if moved or failed:
        write_ledger(root, rows, phases)
    done_ids = [p for p in s["verified"] if p not in failed]
    bp = basis_points(len(done_ids), s["total"])
    lines = [progress_line(len(done_ids), s["total"], bp, at),
             since_line(previous_entry(root), at, bp, done_ids, s["total"]),
             f"Abhi chal raha: {one_line(args.now) or 'kuch nahi'}",
             f"Atka hua: {one_line(args.blocked) or 'kuch nahi'}",
             check_line(len(s["verified"]), picked, failed, moved),
             f"Agla: {one_line(args.next) or 'tay nahi'}"]
    write_progress(root, at, lines, {"at": at.isoformat(timespec="minutes"), "bp": bp, "total": s["total"], "done": done_ids})
    print(*lines, f"(written at the top of {PROGRESS_MD})", sep="\n")
    return 0


def parser():
    ap = argparse.ArgumentParser(prog="scripts/progress.py", description="Progress in percent, from plan/progress.csv.")
    ap.add_argument("--root", default=str(Path(__file__).resolve().parents[1]), help="the repository (default: this one)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("seed", help="add a row for every guide and prove pocket that has none")
    p = sub.add_parser("add", help="add a pocket found by a converge step (the total grows)")
    p.add_argument("id")
    p.add_argument("--title", required=True)
    sub.add_parser("status", help="the percent; read-only").add_argument("--json", action="store_true")
    p = sub.add_parser("mark", help="set a status; done needs checks 1-3")
    p.add_argument("id")
    p.add_argument("status", choices=STATUSES)
    p.add_argument("--commit", help="default: the last commit that touched evidence/<id>/")
    p = sub.add_parser("record", help="run a pocket's tests: record <id> -- <command>; exits with the command's code")
    p.add_argument("id")
    p.add_argument("--timeout", type=int, default=3600)
    p = sub.add_parser("update", help="checks 1-4 and the 6-line entry at the top of PROGRESS.md")
    p.add_argument("--now", default="", help="what is running now")
    p.add_argument("--blocked", default="", help="what is stuck (empty: kuch nahi)")
    p.add_argument("--next", default="", help="the next pocket")
    p.add_argument("--seed", type=int, help="tests only: a fixed choice of pockets to re-check")
    p.add_argument("--timeout", type=int, default=3600)
    return ap


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    cut = argv.index("--") if "--" in argv else len(argv)       # only `record` takes a command, after --
    args = parser().parse_args(argv[:cut])
    args.command = argv[cut + 1:]
    try:
        if (args.cmd == "record") != bool(args.command):
            raise Refused("record needs the test command after --, and only record takes one")
        commands = {"seed": cmd_seed, "add": cmd_add, "status": cmd_status, "mark": cmd_mark, "record": cmd_record,
                    "update": cmd_update}
        return commands[args.cmd](Path(args.root).resolve(), args)
    except Refused as e:
        print(f"progress: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
