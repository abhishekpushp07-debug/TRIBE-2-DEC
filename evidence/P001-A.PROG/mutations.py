# P001-A.PROG mutation check (version 2): plant one defect at a time in scripts/progress.py, run the whole test file,
# restore. A defect is caught when at least one test fails.   python3 evidence/P001-A.PROG/mutations.py <out.txt>
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts/progress.py"
TEST = "scripts/test/p001-progress.test.mjs"
M = [
    ("percent: rounded instead of floored", "return done * 10000 // total if total else 0",
     "return round(done * 10000 / total) if total else 0"),
    ("ledger: may lose guide pockets", "missing = [pid for pid, _ in expected(phases) if pid not in seen] if complete else []",
     "missing = []"),
    ("ledger: an added pocket sorted to the end, not after its phase's guide pockets",
     'key=lambda r: (r["phase"], rank.get(r["id"], len(rank)))', 'key=lambda r: rank.get(r["id"], len(rank))'),
    ("add: a duplicate id or an unknown phase accepted",
     "    validate(rows, phases)                             # refuses", "    pass  # validate(rows, phases)  # refuses"),
    ("check 1: a commit from another branch accepted",
     'if git(root, "merge-base", "--is-ancestor", commit, "HEAD").returncode:', "if False:"),
    ("check 1: a commit that touches other folders accepted",
     'if not any(f.startswith((f"evidence/{pid}/", f"specs/{pid}-", f"previews/{pid}/")) for f in files):', "if False:"),
    ("check 2: read from the working tree, not from HEAD",
     "        return self.read([path])[path]",
     "        return (self.root / path).read_text() if (self.root / path).is_file() else None"),
    ("check 2: the cat-file reader loses a byte between answers", "i += int(size) + 1", "i += int(size)"),
    ("check 2: the command line not required", 'problems = [] if lines[0].startswith("$ ") else', "problems = [] if True else"),
    ("check 2: a non-zero exit code accepted", 'elif code.group(1) != "0":', "elif False:"),
    ("check 2: TAP summary not read", r'node = re.search(r"^(ℹ|#) tests \d+", body, re.M)',
     r'node = re.search(r"^(ℹ) tests \d+", body, re.M)'),
    ("check 2: a run with no passing test accepted", 'if not re.search(rf"^{node.group(1)} pass [1-9]", body, re.M):',
     "if False:"),
    ("check 2: warnings ignored", "    if warnings:", "    if False:"),
    ("check 2: TAP warnings ignored", r'WARNING = re.compile(r"^(# )?\(node', r'WARNING = re.compile(r"^\(node'),
    ("check 2: JVM Picked up lines accepted", 'if any(line.startswith("Picked up ") for line in lines):', "if False:"),
    ("check 2: a missing screenshot accepted", "if screen and not any(", "if False and not any("),
    ("check 3: skipped tests in test files ignored", "        if SKIPPED.search(lines[i]):", "        if False:"),
    ("check 3: the spec reporter's pass line not required",
     r'return re.search(rf"^\s*✔ {re.escape(name)} \(", run, re.M) is not None', "return name in run"),
    ("check 3: in TAP, a longer name counts as the spec's name", r'rf"^\s*ok \d+ - {re.escape(name)}$"',
     r'rf"^\s*ok \d+ - {re.escape(name)}"'),
    ("check 3: a spec-named test absent from the run accepted", "if run is not None and not passed(run, name):", "if False:"),
    ("check 3: a missing spec not reported", "    if len(specs) != 1:\n        return problems + [",
     "    if len(specs) > 1:\n        return problems + ["),
    ("check 3: a spec that names no test accepted", "    if not listed:\n        problems.append", "    if False:\n        problems.append"),
    ("mark: done without checks", '        if problems:\n            print("\\n".join(f"{args.id}: {p}"',
     '        if False:\n            print("\\n".join(f"{args.id}: {p}"'),
    ("record: JVM Picked up lines kept", 'kept = [line for line in output.splitlines() if not line.startswith("Picked up ")]',
     "kept = output.splitlines()"),
    ("record: no secret scan", "hits = secret_hits(text)", "hits = []"),
    ("update: a failed re-check not acted on", "        if code:\n            failed.append(pid)",
     "        if False:\n            failed.append(pid)"),
    ("update: failing pockets not moved back to doing", "for pid in moved + failed:", "for pid in []:"),
    ("update: the pockets done since the last update not named", 'text += ": " + names(new) if new else ""', 'text += ""'),
    ("update: a changed total not reported", 'if prev["total"] != total:', "if False:"),
]

orig = SCRIPT.read_text(encoding="utf-8")
lines = []
try:
    for name, old, new in M:
        assert orig.count(old) == 1, f"not found once: {name}"
        SCRIPT.write_text(orig.replace(old, new), encoding="utf-8")
        r = subprocess.run(["node", "--test", "--test-reporter=spec", TEST], cwd=ROOT, capture_output=True, text=True,
                           timeout=1200, check=False)
        passed, failed = (int(re.search(rf"^ℹ {k} (\d+)$", r.stdout, re.M).group(1)) for k in ("pass", "fail"))
        failing = sorted({line.strip()[2:].rsplit(" (", 1)[0][:48] for line in r.stdout.splitlines()
                          if line.startswith("✖ R")})
        lines.append(f"{'CAUGHT  ' if failed else 'SURVIVED'} pass {passed:2} fail {failed}  {name}  <- {'; '.join(failing)}")
        print(lines[-1], flush=True)
finally:
    SCRIPT.write_text(orig, encoding="utf-8")
r = subprocess.run(["node", "--test", "--test-reporter=spec", TEST], cwd=ROOT, capture_output=True, text=True, timeout=1200,
                   check=False)
lines.append("restored: " + " ".join(re.findall(r"^ℹ (?:pass|fail) \d+$", r.stdout, re.M)))
caught = sum(line.startswith("CAUGHT") for line in lines)
header = (f"# P001-A.PROG planted defects (version 2): {caught} of {len(M)} caught. Each line: one defect, the whole test "
          f"file run with node --test --test-reporter=spec ({TEST}), then restored.")
Path(sys.argv[1]).write_text("\n".join([header, *lines]) + "\n", encoding="utf-8")
print(lines[-1])
