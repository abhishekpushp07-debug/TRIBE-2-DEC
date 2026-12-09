# P001-A.PROG planted defects (version 4). Each defect is one or more text replacements in scripts/progress.py. For each one the
# script is changed, the whole test file runs, and the script is restored before the next. CAUGHT means a test failed on an
# assertion (D-173), read from the run's own JUnit XML. Run it only in a throwaway git worktree: it edits the script in place.
#   python3 evidence/P001-A.PROG/mutations.py --check        every replacement is found once and every mutant compiles
#   python3 evidence/P001-A.PROG/mutations.py <output file>  run every defect and write one line per defect
import os
import re
import signal
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts/progress.py"
TEST = "scripts/test/p001-progress.test.mjs"
LOCK = 'open(root / git(root, "rev-parse", "--git-common-dir") / "progress.lock", "a")'

# (name, requirement, [(old, new), ...]); "review" marks a defect that a review of an earlier version showed surviving.
M: list[tuple[str, str, list[tuple[str, str]]]] = [
    ("ledger: another header accepted", "R1",
     [("if not records or records[0] != FIELDS or any(", "if not records or any(")]),
    ("ledger: written with a fifth column", "R1",
     [("writerows([FIELDS, *([r.id, r.title, r.status, r.commit] for",
       'writerows([FIELDS + ["evidence"], *([r.id, r.title, r.status, r.commit, ""] for')]),
    ("ledger: a bent id accepted", "R2", [("if not ID.fullmatch(r.id) or", "if not ID.match(r.id) or")]),
    ("ledger: a missing guide or prove pocket accepted", "R2",
     [('problems += [f"missing {pid!r}" for pid in pockets if pid not in count]', "problems += []")]),
    ("ledger: a repeated id accepted", "R2", [("for pid, n in count.items() if n > 1]", "for pid, n in count.items() if n > 2]")]),
    ("ledger: an unknown status accepted", "R2", [(" or r.status not in STATUSES]", "]")]),
    ("ledger: an unknown phase accepted", "R2", [(" or r.id[:4] not in phases or", " or")]),
    ("ledger: a row with five fields read as four", "R2",
     [(" or any(len(r) != len(FIELDS) for r in records[1:])", ""), ("[Row(*r) for r in records[1:]]", "[Row(*r[:4]) for r in records[1:]]")]),
    ("add: the title keeps its line breaks", "R2", [("Row(a.id, one_line(a.title),", "Row(a.id, a.title,")]),
    ("add: the new row not checked", "R2", [("for r in valid(rows, guide(root)))])", "for r in rows)])")]),
    ("percent: rounded, not floored", "R3",
     [("    bp = len(verified) * 10000 // len(rows)\n", "    bp = round(len(verified) * 10000 / len(rows))\n")]),
    ("status: exit 0 while a pocket fails", "R3", [("    return 1 if failing else 0", "    return 0")]),
    ("status --json: no failing pockets", "R3", [('"total": len(rows), "failing": failing}', '"total": len(rows), "failing": {}}')]),
    ("percent: a done pocket counts without its checks", "R3",
     [("if found := problems_of(tree, row, k, log):", "if (found := problems_of(tree, row, k, log)) and False:")]),
    ("status: counts without thousands separators", "R3", [("({done:,} / {total:,} pockets)", "({done} / {total} pockets)")]),
    ("kind: a guide pocket's title read from the ledger", "R4", [("RUN_TITLE.fullmatch(pockets.get(row.id, row.title))", "RUN_TITLE.fullmatch(row.title)")]),
    ("kind: a prove pocket is a document", "R4", [('return "run" if "-B." in row.id or RUN_TITLE', 'return "run" if RUN_TITLE')]),
    ("kind: a red log does not make a code pocket", "R4",
     [('CODE = ("apps/", "packages/", "db/", "scripts/", "evidence/redlogs/")', 'CODE = ("apps/", "packages/", "db/", "scripts/")')]),
    ("kind: every pocket with a commit is a code pocket", "R4",
     [("for files in log.values() if any(f.startswith(CODE) for f in files) for f", "for files in log.values() for f")]),
    ("run pocket: its output need not be linked", "R4", [('return [] if linked and (tree / f"evidence/{row.id}").is_dir() else [',
                                                          "return [] if True else ["),]),
    ("run pocket: its output need not exist at HEAD", "R4",
     [('return [] if linked and (tree / f"evidence/{row.id}").is_dir() else [', "return [] if linked else [")]),
    ("check 1: a commit outside HEAD's history counts", "R5", [('"--name-only", "HEAD", "--", "evidence"', '"--name-only", "--all", "--", "evidence"')]),
    ("check 1: a short hash counts", "R5",
     [("for f in log.get(row.commit, [])):",
       "for f in next((fs for h, fs in log.items() if row.commit and h.startswith(row.commit)), [])):")]),
    ("check 1: a commit off the proof path counts", "R5",
     [("if not any(f.startswith(paths) for f in log.get(row.commit, [])):", "if row.commit not in log:")]),
    ("check 1: a shallow clone is read", "R5", [('if git(root, "rev-parse", "--is-shallow-repository") == "true":', "if False:")]),
    ("check 1: a code pocket's proof is its whole evidence folder", "R5",
     [('{"code": (f"evidence/{pid}/tests/",),', '{"code": (f"evidence/{pid}/",),')]),
    ("check 1: a doc pocket's evidence folder does not count", "R5", [('"doc": (f"specs/{pid}/", f"evidence/{pid}/")', '"doc": (f"specs/{pid}/",)')]),
    ("check 1: a commit that came in through a merge left out (no --full-history)", "R5",
     [('git(root, "log", "--full-history", "--full-diff",', 'git(root, "log", "--full-diff",')]),
    ("judge: a failure without an assertion counts as an assertion failure", "R6",
     [('if failure is not None and not re.search("AssertionError|ERR_ASSERTION", failure.text or ""):', "if False:")]),
    ("judge: a skipped or todo test passes", "R6", [('        if case.find("skipped") is not None:', "        if False:")]),
    ("judge: a failed test passes", "R6", [("return Failed(failed) if failed else Passed(", "return Passed(")]),
    ("judge: an XML without a test case passes", "R6", [('    if not cases:\n        return Rejected("it holds no test case")\n', "")]),
    ("check 2: a non-zero exit code accepted", "R6",
     [('problems = [f"check 2: the run exited with {code}"] if code else []', "problems: list[str] = []")]),
    ("check 2: run.txt's command not checked against the whitelist", "R6",
     [("return (m[1], int(m[2])) if m and whitelisted(m[1], pid) else", "return (m[1], int(m[2])) if m else")]),
    ("check 2: run.txt's start time not required", "R6",
     [(r'RUN_TXT = re.compile(r"\$ (.+)\nstarted \d{4}-\d\d-\d\d \d\d:\d\d IST\nexit code: (-?\d+)\n")',
       r'RUN_TXT = re.compile(r"\$ (.+)\n(?:started \d{4}-\d\d-\d\d \d\d:\d\d IST\n)?exit code: (-?\d+)\n")')]),
    ("checks 1 to 3: read from the working tree, not from HEAD", "R6", [("            yield tree\n", "            yield root\n")]),
    ("check 3: a longer test name counts", "R7",
     [("for name in listed if name not in found]", "for name in listed if not any(n.startswith(name) for n in found)]")]),
    ("check 3: names read from the whole spec, not its Tests section", "R7",
     [('items = re.findall(r"^\\s*(?:[-*+]|\\d+\\.) .*", section[1] if section else "", re.M)',
       'items = re.findall(r"^\\s*(?:[-*+]|\\d+\\.) .*", text(spec), re.M)')]),
    ("check 3: only - bullets name tests", "R7", [('r"^\\s*(?:[-*+]|\\d+\\.) .*"', 'r"^\\s*- .*"')]),
    ("check 3: only the first name of a list item", "R7",
     [('return [name for item in items for name in re.findall(r"`([^`]+)`", item)]',
       'return [m[1] for item in items if (m := re.search(r"`([^`]+)`", item))]')]),
    ("check 3: a test with subtests counts as a test case", "R7",
     [('cases = list(ET.parse(xml).getroot().iter("testcase"))',
       'cases = [e for e in ET.parse(xml).getroot().iter() if e.tag in ("testcase", "testsuite")]')]),
    ("check 3: the expectFailure marker allowed", "review",
     [(r'MARKER = re.compile(r"\b(skip|todo|only|expectFailure)\s*[(:]")', r'MARKER = re.compile(r"\b(skip|todo|only)\s*[(:]")')]),
    ("check 3: the todo marker allowed", "R7",
     [(r'MARKER = re.compile(r"\b(skip|todo|only|expectFailure)\s*[(:]")', r'MARKER = re.compile(r"\b(skip|only|expectFailure)\s*[(:]")')]),
    ("check 3: a marker given as an option allowed", "review",
     [(r'MARKER = re.compile(r"\b(skip|todo|only|expectFailure)\s*[(:]")', r'MARKER = re.compile(r"\b(skip|todo|only|expectFailure)\s*\(")')]),
    ("check 3: a test file missing at HEAD accepted", "R7",
     [('problems += [f"check 3: {f} is not committed" for f in files if not (tree / f).is_file()]', "problems += []")]),
    ("check 3: a spec that names no test accepted", "R7",
     [('problems += [] if listed else [f"check 3: specs/{pid}/spec.md names no test"]', "problems += []")]),
    ("mark: done without the checks", "R8", [('        if found:\n            print(*(f"{row.id}: {p}"', '        if False:\n            print(*(f"{row.id}: {p}"')]),
    ("mark: the oldest proof commit, not the newest", "R8",
     [("commit = next((h for h, files in log.items() if", "commit = next((h for h, files in reversed(log.items()) if")]),
    ("mark: another status clears the commit", "R8", [("r.status, r.commit = a.status, commit or r.commit", "r.status, r.commit = a.status, commit")]),
    ("record: a forged command runs", "R9", [("    if not whitelisted(a.command, a.id):\n", "    if False:\n")]),
    ("record: the XML may go to another pocket's folder", "R9",
     [('xml = rf"evidence/{re.escape(pid)}/tests/[\\w.-]+\\.xml"', 'xml = r"evidence/[\\w.-]+/tests/[\\w.-]+\\.xml"')]),
    ("record: an unknown pocket recorded", "R9", [("    find(load(root), a.id)\n    if not whitelisted", "    load(root)\n    if not whitelisted")]),
    ("record: the whole environment reaches the command", "R9",
     [('env={"PATH": os.environ.get("PATH", ""), "HOME": home}', 'env={**os.environ, "HOME": home}')]),
    ("record: the caller's HOME reaches the command", "R9", [('"HOME": home},', '"HOME": os.environ.get("HOME", home)},')]),
    ("record: stdin left open, so bash may read its startup files", "R9", [("stdin=subprocess.DEVNULL, ", "")]),
    ("record: no secret scan", "R9", [('    if not clean("".join(text(p) for p in sorted(tests.iterdir()))):', "    if False:")]),
    ("record: a scanner that starts and fails counts as clean", "R9",
     [("fh.name], capture_output=True, check=False).returncode == 0", "fh.name], capture_output=True, check=False).returncode != 1")]),
    ("record: the printed output scanned instead of the XML", "R9",
     [('    if not clean("".join(text(p) for p in sorted(tests.iterdir()))):', "    if not clean(out):")]),
    ("record: a scanner that cannot start counts as clean", "review", [("        except OSError:\n            return False", "        except OSError:\n            return True")]),
    ("record: the folder not emptied before the run", "R9",
     [("    empty(tests)\n    start = now()", "    tests.mkdir(parents=True, exist_ok=True)\n    start = now()")]),
    ("record: a refused run's XML kept", "R9", [('        empty(tests)\n        print("record refused', '        print("record refused')]),
    ("record: the timeout kills bash only", "R9",
     [('            os.killpg(p.pid, signal.SIGKILL)\n            return 124, p.communicate()[0].decode("utf-8", "replace")',
       '            p.kill()\n            return 124, ""')]),
    ("record: run.txt without the start time", "R9", [("started {start:%Y-%m-%d %H:%M} IST\\n", "")]),
    ("re-check: only the exit code read", "review",
     [("        return run_problems(tree, pid, command, run(command, tree, TIMEOUT)[0])",
       '        return [f"exit code {c}"] if (c := run(command, tree, TIMEOUT)[0]) else []')]),
    ("re-check: run in the working tree, not a worktree of HEAD", "review",
     [("    with worktree(root) as tree:\n        command = recorded(tree, pid)[0]", "    for tree in [root]:\n        command = recorded(tree, pid)[0]")]),
    ("re-check: every done code pocket, not 3", "review", [("random.sample(pool, min(3, len(pool)))", "random.sample(pool, len(pool))")]),
    ("re-check: document and run pockets re-run too", "R10", [('pool += [row.id] if k == "code" else []', "pool += [row.id]")]),
    ("re-check: the first 3, not 3 at random", "R10", [("picked = random.sample(pool, min(3, len(pool)))", "picked = pool[:3]")]),
    ("update: a failed re-check not moved back", "R10",
     [("back = [r.id for r in rows if r.id in failing or r.id in failed]", "back = [r.id for r in rows if r.id in failing]")]),
    ("update: a pocket failing its checks not moved back", "review",
     [("back = [r.id for r in rows if r.id in failing or r.id in failed]", "back = [r.id for r in rows if r.id in failed]")]),
    ("re-check: node_modules not linked", "R10",
     [('            if (root / "node_modules").exists():\n                (tree / "node_modules").symlink_to(root / "node_modules")\n', "")]),
    ("re-check: the worktree left registered", "R10", [('            git(root, "worktree", "remove", "--force", str(tree))', "            pass")]),
    ("update: the entry at the end of PROGRESS.md", "R11", [("    cut = heading.start() if heading else len(old)", "    cut = len(old)")]),
    ("update: the status line not first", "R11",
     [("lines = [status_line(len(done), total, bp, at), since(prev, at, bp, done, total),",
       "lines = [since(prev, at, bp, done, total), status_line(len(done), total, bp, at),")]),
    ("update: the pockets done since the last update not named", "R11", [('    line += (": " + ", ".join(new)) * bool(new) + ', "    line += ")]),
    ("update: a changed total not reported", "R11", [("if prev.total != total else", "if False else")]),
    ("update: older machine comments kept", "R11",
     [('old = re.sub(r"^<!-- progress .* -->\\n", "", text(root / PROGRESS_MD) or "# PROGRESS\\n\\n", flags=re.M)',
       'old = text(root / PROGRESS_MD) or "# PROGRESS\\n\\n"')]),
    ("update: times in UTC", "R11", [("datetime.fromisoformat(fixed).astimezone(IST)", 'datetime.fromisoformat(fixed).astimezone(ZoneInfo("UTC"))')]),
    ("update: a damaged comment read as no comment", "R11",
     [('        raise Refused(f"{PROGRESS_MD}: the newest progress comment cannot be read ({e!r})") from e', "        return None")]),
    ("update: the comment read after the ledger is written", "R11",
     [("    at, prev = now(), previous(root)", "    at, prev = now(), None"), ("since(prev, at, bp, done, total)", "since(previous(root), at, bp, done, total)")]),
    ("update: a text option keeps its line breaks", "R11", [("f\"Abhi chal raha: {one_line(a.now) or 'kuch nahi'}\"", "f\"Abhi chal raha: {a.now or 'kuch nahi'}\"")]),
    ("lock: none", "review", [("        fcntl.flock(lock, fcntl.LOCK_EX)\n", "")]),
    ("lock: in the worktree's own git directory, not the common one", "R12", [('"rev-parse", "--git-common-dir"', '"rev-parse", "--git-dir"')]),
    ("lock: the ledger read before the lock", "R12",
     [(f"    with {LOCK} as lock:\n        fcntl.flock(lock, fcntl.LOCK_EX)\n        rows = load(root)",
       f"    rows = load(root)\n    with {LOCK} as lock:\n        fcntl.flock(lock, fcntl.LOCK_EX)")]),
    ("lock: the ledger's mode not kept", "R12", [("        os.chmod(tmp, path.stat().st_mode & 0o7777)\n", "")]),
    ("update: a pocket that left done during the re-check moved back", "R12",
     [('r.status = "doing" if r.id in back and r.status == "done" else r.status', 'r.status = "doing" if r.id in back else r.status')]),
    ("update: the lock held through the re-check", "R12",
     [("    rows = load(root)\n    failing, verified, pool = summarize(root, rows)",
       f"    held = {LOCK}\n    fcntl.flock(held, fcntl.LOCK_EX)\n    rows = load(root)\n    failing, verified, pool = summarize(root, rows)"),
      ("    back = [r.id for r in rows if", "    held.close()\n    back = [r.id for r in rows if")]),
]


def mutant(original: str, edits: list[tuple[str, str]]) -> str:
    text = original
    for old, new in edits:
        if text.count(old) != 1:
            raise SystemExit(f"found {text.count(old)} times, not once: {old[:80]}")
        text = text.replace(old, new)
    return text


def check(original: str) -> None:
    for name, _, edits in M:
        compile(mutant(original, edits), "progress.py", "exec")
        print(f"compiles  {name}")
    print(f"{len(M)} defects, each replacement found once, every mutant compiles")


def run_tests() -> tuple[int, int, list[str]]:
    """The whole test file, its process group killed after 20 minutes; the passed count, and the tests that failed on an assertion."""
    env = {k: v for k, v in os.environ.items() if k != "NODE_TEST_CONTEXT"}
    with tempfile.TemporaryDirectory() as tmp:
        xml = Path(tmp) / "run.xml"
        p = subprocess.Popen(["node", "--test", "--test-reporter=junit", f"--test-reporter-destination={xml}", TEST], cwd=ROOT, env=env,
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
        try:
            p.wait(timeout=1200)
        except subprocess.TimeoutExpired:
            os.killpg(p.pid, signal.SIGKILL)
            p.wait()
        try:
            cases = list(ET.parse(xml).getroot().iter("testcase"))
        except (OSError, ET.ParseError):
            return 0, 0, []
    failures = [(c.get("name", ""), c.find("failure")) for c in cases]
    asserted = [n for n, f in failures if f is not None and re.search("AssertionError|ERR_ASSERTION", f.text or "")]
    return sum(f is None for _, f in failures), len(cases) - sum(f is None for _, f in failures), asserted


def run_all(original: str, out_file: str) -> None:
    lines = []
    try:
        for name, req, edits in M:
            SCRIPT.write_text(mutant(original, edits), encoding="utf-8")
            passed, failed, asserted = run_tests()
            verdict = "CAUGHT  " if asserted else "SURVIVED"
            lines.append(f"{verdict} pass {passed:2} fail {failed:2}  [{req}] {name}  <- {'; '.join(n[:60] for n in asserted)}")
            print(lines[-1], flush=True)
    finally:
        SCRIPT.write_text(original, encoding="utf-8")
    passed, failed, _ = run_tests()
    lines.append(f"restored: pass {passed} fail {failed}")
    lines.append(f"{sum(line.startswith('CAUGHT') for line in lines)} of {len(M)} caught")
    Path(out_file).write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines[-2:]))


if __name__ == "__main__":
    source = SCRIPT.read_text(encoding="utf-8")
    if sys.argv[1:] == ["--check"]:
        check(source)
    elif len(sys.argv) == 2:
        run_all(source, sys.argv[1])
    else:
        raise SystemExit("usage: python3 evidence/P001-A.PROG/mutations.py --check | <output file>")
