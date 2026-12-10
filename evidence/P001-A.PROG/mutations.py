# P001-A.PROG planted defects (version 4j). Each defect is one or more text replacements in scripts/progress.py. For each one a
# copy of the script is changed, the whole test file runs, and the copy is restored. CAUGHT means a test failed on an assertion
# (D-173), read from the run's own JUnit XML. Run it only in a throwaway git worktree at a commit: with --jobs N it runs N defects at
# once, each in its own detached worktree of HEAD, and removes them afterwards.
#   python3 evidence/P001-A.PROG/mutations.py --check                    every replacement is found once and every mutant compiles
#   python3 evidence/P001-A.PROG/mutations.py [--jobs N] <output file>   run every defect and write one line per defect
import os
import queue
import re
import signal
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = "scripts/progress.py"
TEST = "scripts/test/p001-progress.test.mjs"
LOCK = 'open(root / git(root, "rev-parse", "--git-common-dir") / "progress.lock", "a")'
SCAN = '        if not clean(out + "".join(text(p) for p in sorted(tests.rglob("*")))):'
RERUN = "        code = run(command, tree, TIMEOUT)[0]\n"
FINALLY = "        finally:\n            with suppress(ProcessLookupError):\n                os.killpg(p.pid, signal.SIGKILL)\n"
CHECKED = 'checked = (".", f":(exclude)evidence/{a.id}/tests")'
TAGGED = ' or any(t.islower() or t == "S" for t in tags.values()):'
LINKED = "    if any(os.path.relpath((root / f).resolve(), root) not in tags for f in test_files(a.command)):"
BACK = "back, moved = {r.id: r.commit for r in rows if r.id in failing or r.id in failed}, []"
UNROOTED = 'return words.replace(f"{root.as_uri()}/", "").replace(f"file://{root}/", "").replace(f"{root}/", "")'
OUT = "        out = unrooted(unrooted(out, where), root)"
XML = """xml.write_text(unrooted(unrooted(re.sub(r' hostname="[^"]*"', ' hostname=""', text(xml)), where), root), encoding="utf-8")"""
WORKTREE = "            unfiltered(tree)\n            exact(tree, head)\n"
GIT = ('GIT = ("git", "--no-replace-objects", "-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", "-c", "core.commitGraph=false",\n'
       '       "-c", "core.attributesFile=/dev/null")')
GIT_ENV = ('GIT_ENV = {"GIT_NO_REPLACE_OBJECTS": "1", "GIT_GRAFT_FILE": "/dev/null", "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": "/dev/null",\n'
           '           "GIT_ATTR_NOSYSTEM": "1"}')
SOUND = '            sound(tree, "--no-walk", head)\n'
LOG = '"--no-renames", "--root", "--no-show-signature", "--ignore-submodules=none",'
RESOLVED = "    head = resolved(root)  # after the checks above, which compare the main checkout with its HEAD (PG16)\n"
BAD = '        bad += [] if hashed(kind, out[m.end():at - 1], oid) == oid else [f"{oid} ({kind})"]'
KEEP = 'if not k.startswith("GIT_")} | GIT_ENV'
ELIF = '        elif mode in ("100644", "100755") and os.path.isfile(path) and not os.path.islink(path):\n'
CHECKED_ARGS = "if bad := [k for k, v in vars(a).items() if isinstance(v, str) and SURROGATE.search(v)]:"
MODE = "        os.chmod(tmp, path.stat().st_mode & 0o7777 if path.exists() else 0o644)\n"
FIN = ("        saved = True\n    finally:\n        if not saved:  # a hit, a failed scan, an error or a SIGTERM leaves nothing unscanned behind\n"
       "            empty(tests)\n")

# (name, requirement, [(old, new), ...]); "review" marks a defect that a review of an earlier version showed surviving, "review 4"
# one that the first review of version 4 showed surviving, "review 4c" one that the fix check of version 4c planted (M1 to M16 in
# its report; it showed all but M1 and M13 surviving), "review 4d" one that the fix check of version 4d planted (P1 to P12 in its
# report; it showed P2, P4, P5, P7 and P9 surviving), "review 4f" one that the fix check of versions 4e and 4f planted (F1 to F9 in
# its report; it showed F1, F2, F4 and F8 surviving), "review 4g" one that the fix check of version 4g planted (Q1 to Q10 in its
# report; it showed Q1 to Q6 surviving; its Q11 to Q13 are its spot-runs S1 to S3 of three defects listed here since version 4g:
# 'git: an fsmonitor command run (no core.fsmonitor=false)', 'worktree of HEAD: a path not C-quoted for hash-object (a quote or a
# line break in a name)' and 'worktree of HEAD: a missing file accepted (a sparse checkout)'), "review 4h" one that the fix check of
# version 4h planted (H1 to H10 in its report; it showed H1 to H5 surviving; H2 is not listed: it is equivalent, see below), "review
# 4i" one that the narrow check of version 4i planted (p1 to p11 in its plants; its findings name p6 and p5, tasks T074 and T075; p5 is
# not listed, see below). Each is caught here by the test named in its line of mutations.txt.
M: list[tuple[str, str, list[tuple[str, str]]]] = [
    ("ledger: another header accepted", "R1", [("if not records or records[0] != FIELDS or widths:", "if not records or widths:")]),
    ("ledger: written with a fifth column", "R1",
     [("lines = root / LEDGER, [[r.id, r.title, r.status, r.commit] for", 'lines = root / LEDGER, [[r.id, r.title, r.status, r.commit, ""] for'),
      ("writerows([FIELDS, *lines])", 'writerows([FIELDS + ["evidence"], *lines])')]),
    ("ledger: written sorted by id, not in the order read", "review 4",
     [("for r in valid(rows, guide(root))]", "for r in sorted(valid(rows, guide(root)), key=lambda r: r.id)]")]),
    ("ledger: a bent id accepted", "R2", [("if not ID.fullmatch(r.id) or", "if not ID.match(r.id) or")]),
    ("ledger: a missing guide or prove pocket accepted", "R2",
     [('problems += [f"missing {pid!r}" for pid in pockets if pid not in count]', "problems += []")]),
    ("ledger: a repeated id accepted", "R2", [("for pid, n in count.items() if n > 1]", "for pid, n in count.items() if n > 2]")]),
    ("ledger: an unknown status accepted", "R2", [(" or r.status not in STATUSES]", "]")]),
    ("ledger: an unknown phase accepted", "R2", [(" or r.id[:4] not in phases or", " or")]),
    ("ledger: a row with five fields read as four", "R2",
     [("widths = [f\": row {n}\" for n, r in enumerate(records, 1) if len(r) != len(FIELDS)]", "widths: list[str] = []"),
      ("[Row(*r) for r in records[1:]]", "[Row(*r[:4]) for r in records[1:]]")]),
    ("ledger: a row with another number of fields not named", "review 4", [('"".join(widths[:1])', '""')]),
    ("add: the title keeps its line breaks", "R2", [("Row(a.id, one_line(a.title),", "Row(a.id, a.title,")]),
    ("add: the new row not checked", "R2", [("for r in valid(rows, guide(root))]", "for r in rows]")]),
    ("write: a refused edit leaves its temporary file", "review 4",
     [("        path, lines = root / LEDGER, [[r.id, r.title, r.status, r.commit] for r in valid(rows, guide(root))]\n"
       '        fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".progress.", suffix=".tmp")\n',
       '        path = root / LEDGER\n        fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".progress.", suffix=".tmp")\n'
       "        lines = [[r.id, r.title, r.status, r.commit] for r in valid(rows, guide(root))]\n")]),
    ("percent: rounded, not floored", "R3",
     [("    bp = len(verified) * 10000 // len(rows)\n", "    bp = round(len(verified) * 10000 / len(rows))\n")]),
    ("status: exit 0 while a pocket fails", "R3", [("    return 1 if failing else 0", "    return 0")]),
    ("status --json: no failing pockets", "R3", [('"total": len(rows), "failing": failing}', '"total": len(rows), "failing": {}}')]),
    ("status --json: the failing ids without their problems", "review 4",
     [('"total": len(rows), "failing": failing}', '"total": len(rows), "failing": {p: [] for p in failing}}')]),
    ("percent: a done pocket counts without its checks", "R3",
     [("if found := problems_of(tree, row, k, log):", "if (found := problems_of(tree, row, k, log)) and False:")]),
    ("status: counts without thousands separators", "R3", [("({done:,} / {total:,} pockets)", "({done} / {total} pockets)")]),
    ("kind: a guide pocket's title read from the ledger", "R4", [("RUN_TITLE.fullmatch(pockets.get(row.id, row.title))", "RUN_TITLE.fullmatch(row.title)")]),
    ("kind: a prove pocket is a document", "R4", [('    if "-B." in row.id or RUN_TITLE', "    if RUN_TITLE")]),
    ("kind: only Converge titles make a run pocket", "review 4",
     [('RUN_TITLE = re.compile(r"(\\S+: )?(Converge|Evidence and close|Speed and lightness)")', 'RUN_TITLE = re.compile(r"(\\S+: )?(Converge)")')]),
    ("kind: a red log does not make a code pocket", "R4",
     [('CODE = ("apps/", "packages/", "db/", "scripts/", "evidence/redlogs/")', 'CODE = ("apps/", "packages/", "db/", "scripts/")')]),
    ("kind: every pocket with a commit is a code pocket", "R4",
     [("for files in log.values() if any(f.startswith(CODE) for f in files) for f", "for files in log.values() for f")]),
    ("kind: a commit of the spec and scripts/ does not make a code pocket", "review 4",
     [('OWN = re.compile(r"(?:evidence/redlogs/|evidence/|specs/)(', 'OWN = re.compile(r"(?:evidence/redlogs/|evidence/)(')]),
    ("kind: code and spec committed apart make a document", "review 4",
     [('    return "code" if spec_tests(tree / f"specs/{row.id}/spec.md") else "doc"', '    return "doc"')]),
    ("kind: a non-ASCII name read quoted, as git log without -z gives it", "review 4",
     [('{h: [f for f in files.split("\\0") if f]', "{h: [f if f.isascii() else f'\"{f}\"' for f in files.split(\"\\0\") if f]")]),
    ("run pocket: its output need not be linked", "R4", [('return [] if linked and (tree / f"evidence/{row.id}").is_dir() else [',
                                                          "return [] if True else [")]),
    ("run pocket: its output need not exist at HEAD", "R4",
     [('return [] if linked and (tree / f"evidence/{row.id}").is_dir() else [', "return [] if linked else [")]),
    ("check 1: a commit outside HEAD's history counts", "R5", [('"--name-only", head, "--", "evidence"', '"--name-only", "--all", "--", "evidence"')]),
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
     [('git(root, "log", "-z", "--full-history", "--full-diff",', 'git(root, "log", "-z", "--full-diff",')]),
    ("judge: a failure without an assertion counts as an assertion failure", "R6",
     [('if failure is not None and not re.search("AssertionError|ERR_ASSERTION", failure.text or ""):', "if False:")]),
    ("judge: a skipped or todo test passes", "R6", [('        if case.find("skipped") is not None:', "        if False:")]),
    ("judge: a failed test passes", "R6", [("return Failed(failed) if failed else Passed(", "return Passed(")]),
    ("judge: an XML without a test case passes", "R6", [('    if not cases:\n        return Rejected("it holds no test case")\n', "")]),
    ("check 2: a non-zero exit code accepted", "R6",
     [('problems = [f"check 2: the run exited with {code}"] if code else []', "problems: list[str] = []")]),
    ("check 2: run.txt's command not checked against the whitelist", "R6", [("    if not m or not whitelisted(m[1], pid):", "    if not m:")]),
    ("check 2: run.txt's start time not required", "R6",
     [(r'RUN_TXT = re.compile(r"\$ (.+)\nstarted \d{4}-\d\d-\d\d \d\d:\d\d IST\nexit code: (-?\d+)\n")',
       r'RUN_TXT = re.compile(r"\$ (.+)\n(?:started \d{4}-\d\d-\d\d \d\d:\d\d IST\n)?exit code: (-?\d+)\n")')]),
    ("check 2: only the first XML of the command judged", "review 4", [("    for xml in xmls:\n", "    for xml in xmls[:1]:\n")]),
    ("checks 1 to 3: read from the working tree, not from HEAD", "R6", [("            yield tree\n", "            yield root\n")]),
    ("check 3: a longer test name counts", "R7",
     [("for name in listed if name not in found]", "for name in listed if not any(n.startswith(name) for n in found)]")]),
    ("check 3: names read from the whole spec, not its Tests section", "R7",
     [('items = re.findall(r"^\\s*(?:[-*+]|\\d+\\.) .*", section[1] if section else "", re.M)',
       'items = re.findall(r"^\\s*(?:[-*+]|\\d+\\.) .*", text(spec), re.M)')]),
    ("check 3: the Tests section runs to the end of the spec", "review 4", [('(?=^## |\\Z)", text(spec)', '(?=\\Z)", text(spec)')]),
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
     [("for f in files if not (tree / f).is_file() or not inside(tree, f)]", "for f in files if not inside(tree, f)]")]),
    ("check 3: only the first test file of the command read", "review 4",
     [("    files = test_files(command)\n", "    files = test_files(command)[:1]\n")]),
    ("check 3: a spec that names no test accepted", "R7",
     [('problems += [] if listed else [f"check 3: specs/{pid}/spec.md names no test"]', "problems += []")]),
    ("check 3: a test file that is not UTF-8 crashes the check", "review 4",
     [('path.read_text(encoding="utf-8", errors="replace")', 'path.read_text(encoding="utf-8")')]),
    ("mark: done without the checks", "R8", [('        if found:\n            print(*(f"{row.id}: {p}"', '        if False:\n            print(*(f"{row.id}: {p}"')]),
    ("mark: the oldest proof commit, not the newest", "R8",
     [("commit = next((h for h, files in log.items() if", "commit = next((h for h, files in reversed(log.items()) if")]),
    ("mark: another status clears the commit", "R8", [("r.status, r.commit = a.status, commit or r.commit", "r.status, r.commit = a.status, commit")]),
    ("record: a forged command runs", "R9", [("    if not whitelisted(a.command, a.id):\n", "    if False:\n")]),
    ("record: the XML may go to another pocket's folder", "R9",
     [('xml = rf"evidence/{re.escape(pid)}/tests/[\\w.-]+\\.xml"', 'xml = r"evidence/[\\w.-]+/tests/[\\w.-]+\\.xml"')]),
    ("record: a .test.js file accepted", "review 4", [("(/[\\w-][\\w.-]*)*\\.test\\.mjs)+", "(/[\\w-][\\w.-]*)*\\.test\\.m?js)+")]),
    ("record: --test-concurrency takes any word", "review 4", [('r"| --test-concurrency=\\d+|', 'r"| --test-concurrency=\\S+|')]),
    ("record: an unknown pocket recorded", "R9", [("    find(load(root), a.id)\n    if not whitelisted", "    load(root)\n    if not whitelisted")]),
    ("record: a checkout with uncommitted changes recorded", "review 4",
     [('    if git(root, "status", "--porcelain", "--untracked-files=all",', '    if False and git(root, "status", "--porcelain", "--untracked-files=all",')]),
    ("record: an untracked file outside the tests folder ignored", "review 4", [('"--untracked-files=all", "--", *checked)', '"--untracked-files=no", "--", *checked)')]),
    ("record: a stale file in the pocket's own tests folder refuses the run", "R9", [(CHECKED, 'checked = (".",)')]),
    ("record: the whole environment reaches the command", "R9",
     [('env={"PATH": os.environ.get("PATH", ""), "HOME": home}', 'env={**os.environ, "HOME": home}')]),
    ("record: the caller's HOME reaches the command", "R9", [('"HOME": home},', '"HOME": os.environ.get("HOME", home)},')]),
    ("record: stdin left open, so bash may read its startup files", "R9", [("stdin=subprocess.DEVNULL, ", "")]),
    ("record: no secret scan", "R9", [(SCAN, "        if False:")]),
    ("record: a scanner that starts and fails counts as clean", "R9",
     [("fh.name], capture_output=True, check=False).returncode == 0", "fh.name], capture_output=True, check=False).returncode != 1")]),
    ("record: only the printed output scanned, not the saved files", "R9", [(SCAN, "        if not clean(out):")]),
    ("record: the printed output not scanned", "review 4", [(SCAN, '        if not clean("".join(text(p) for p in sorted(tests.rglob("*")))):')]),
    ("record: a saved file in a subfolder not scanned", "review 4", [(SCAN, '        if not clean(out + "".join(text(p) for p in sorted(tests.glob("*")))):')]),
    ("record: the output printed before the scan", "R9", [(SCAN, '        print(out, end="")\n' + SCAN)]),
    ("record: a scanner that cannot start counts as clean", "review", [("        except OSError:\n            return False", "        except OSError:\n            return True")]),
    ("record: the folder not emptied before the run", "R9",
     [("    empty(tests)\n    try:\n", "    tests.mkdir(parents=True, exist_ok=True)\n    try:\n")]),
    ("record: a refused run's XML kept", "R9", [("            return 4\n", "            saved = True\n            return 4\n")]),
    ("record: the machine's name kept in the XML", "review 4", [("""re.sub(r' hostname="[^"]*"', ' hostname=""', text(xml))""", "text(xml)")]),
    ("record: absolute file paths kept in the XML", "review 4",
     [(XML, """xml.write_text(re.sub(r' hostname="[^"]*"', ' hostname=""', text(xml)), encoding="utf-8")""")]),
    ("record: its own timeout, not TIMEOUT", "review 4", [("code, out = run(a.command, tree, TIMEOUT)", "code, out = run(a.command, tree, 3600)")]),
    ("record: the timeout kills bash only, and nothing kills the group afterwards", "R9",
     [('            os.killpg(p.pid, signal.SIGKILL)\n            return 124, p.communicate()[0].decode("utf-8", "replace")\n' + FINALLY,
       '            p.kill()\n            return 124, ""\n')]),
    ("run: the process group not killed when the run ends", "review 4", [(FINALLY, "")]),
    ("SIGTERM: not turned into an exit, so no clean-up runs", "review 4",
     [("    signal.signal(signal.SIGTERM, lambda sig, _frame: sys.exit(128 + sig))", "    pass")]),
    ("record: run.txt without the start time", "R9", [("started {start:%Y-%m-%d %H:%M} IST\\n", "")]),
    ("re-check: only the exit code read", "review",
     [(RERUN, '        return [f"exit code {c}"] if (c := run(command, tree, TIMEOUT)[0]) else []\n')]),
    ("re-check: no timeout at all", "review 4", [(RERUN, "        code = run(command, tree, None)[0]\n")]),
    ("re-check: its own timeout of 60 s, not TIMEOUT", "review 4", [(RERUN, "        code = run(command, tree, 60)[0]\n")]),
    ("re-check: the re-run's exit code ignored", "review 4", [(RERUN, "        run(command, tree, TIMEOUT)\n")]),
    ("re-check: the committed XML judged when the re-run writes none", "review 4",
     [('        empty(tree / f"evidence/{pid}/tests")  # a re-run', '        pass  # a re-run')]),
    ("re-check: run in the working tree, not a worktree of HEAD", "review",
     [("    with worktree(root, head) as tree:\n        return run_problems(tree, pid, rerun=True)",
       "    for tree in [root]:\n        return run_problems(tree, pid, rerun=True)\n    return []")]),
    ("re-check: every done code pocket, not 3", "review", [("random.sample(pool, min(3, len(pool)))", "random.sample(pool, len(pool))")]),
    ("re-check: document and run pockets re-run too", "R10", [('pool += [row.id] if k == "code" else []', "pool += [row.id]")]),
    ("re-check: the first 3, not 3 at random", "R10", [("picked = random.sample(pool, min(3, len(pool)))", "picked = pool[:3]")]),
    ("update: a failed re-check not moved back", "R10", [(BACK, BACK.replace(" or r.id in failed}", "}"))]),
    ("update: a pocket failing its checks not moved back", "review", [(BACK, BACK.replace("if r.id in failing or r.id in failed}", "if r.id in failed}"))]),
    ("re-check: node_modules not linked", "R10", [("            if modules.exists():\n                (tree / \"node_modules\").symlink_to(modules)\n", "")]),
    ("re-check: node_modules linked from where update runs, not the main checkout", "review 4",
     [('modules = (root / git(root, "rev-parse", "--git-common-dir")).parent / "node_modules"', 'modules = root / "node_modules"')]),
    ("re-check: the worktree left registered", "R10", [('            git(root, "worktree", "remove", "--force", str(tree))', "            pass")]),
    ("update: the comment's done keeps pockets whose re-check failed", "review 4", [('"total": total, "done": done}', '"total": total, "done": verified}')]),
    ("update: the entry at the end of PROGRESS.md", "R11", [('    head, *rest = re.split(r"^(?=## )", old, maxsplit=1, flags=re.M)', "    head, rest = old, []")]),
    ("update: the status line not first", "R11",
     [("lines = [status_line(len(done), total, bp, at), since(prev, at, bp, done, total),",
       "lines = [since(prev, at, bp, done, total), status_line(len(done), total, bp, at),")]),
    ("update: the pockets done since the last update not named", "R11", [('    line += (": " + ", ".join(new)) * bool(new) + ', "    line += ")]),
    ("update: the pockets no longer done since the last update not named", "review",
     [(' + (" · wapas doing: " + ", ".join(lost)) * bool(lost)', "")]),
    ("update: a changed total not reported", "R11", [("if prev.total != total else", "if False else")]),
    ("update: older machine comments kept", "R11",
     [('old = re.sub(r"^<!-- progress .* -->\\n", "", text(root / PROGRESS_MD) or "# PROGRESS\\n\\n", flags=re.M)',
       'old = text(root / PROGRESS_MD) or "# PROGRESS\\n\\n"')]),
    ("update: times in UTC", "R11", [("datetime.fromisoformat(fixed).astimezone(IST)", 'datetime.fromisoformat(fixed).astimezone(ZoneInfo("UTC"))')]),
    ("update: a damaged comment read as no comment", "R11",
     [('        raise Refused(f"{PROGRESS_MD}: the newest progress comment cannot be read ({e!r})") from e', "        return None")]),
    ("update: a comment time without its UTC offset read", "review 4",
     [('datetime.strptime(meta["at"], "%Y-%m-%dT%H:%M%z")', 'datetime.fromisoformat(meta["at"])')]),
    ("update: a comment's done that is not a list of ids read", "review 4",
     [(" and type(done) is list and all(type(p) is str and ID.fullmatch(p) for p in done)):", "):")]),
    ("update: a comment's bp or total that is not an integer read", "review 4",
     [("if not (type(bp) is int and type(total) is int and ", "bp, total = int(bp), int(total)\n        if not (")]),
    ("update: the comment read after the ledger is written", "R11",
     [("    at, prev = now(), previous(root)", "    at, prev = now(), None"), ("since(prev, at, bp, done, total)", "since(previous(root), at, bp, done, total)")]),
    ("update: --now keeps its line breaks", "R11", [("f\"Abhi chal raha: {one_line(a.now) or 'kuch nahi'}\"", "f\"Abhi chal raha: {a.now or 'kuch nahi'}\"")]),
    ("update: --blocked keeps its line breaks", "review 4", [("f\"Atka hua: {one_line(a.blocked) or 'kuch nahi'}\"", "f\"Atka hua: {a.blocked or 'kuch nahi'}\"")]),
    ("update: --next keeps its line breaks", "review 4", [("f\"Agla: {one_line(a.next) or 'tay nahi'}\"", "f\"Agla: {a.next or 'tay nahi'}\"")]),
    ("update: line 5 lists every failing row, not the rows it moved back", "review 4",
     [('(" · wapas doing: " + ", ".join(moved)) * bool(moved)', '(" · wapas doing: " + ", ".join(back)) * bool(back)')]),
    ("lock: none", "review", [("        fcntl.flock(lock, fcntl.LOCK_EX)\n", "")]),
    ("lock: in the worktree's own git directory, not the common one", "R12", [(LOCK, LOCK.replace("--git-common-dir", "--git-dir"))]),
    ("lock: the ledger read before the lock", "R12",
     [(f"    with {LOCK} as lock:\n        fcntl.flock(lock, fcntl.LOCK_EX)\n        rows = load(root)",
       f"    rows = load(root)\n    with {LOCK} as lock:\n        fcntl.flock(lock, fcntl.LOCK_EX)")]),
    ("lock: the ledger's mode not kept", "R12", [("        os.chmod(tmp, path.stat().st_mode & 0o7777)\n", "")]),
    ("update: a pocket that left done during the re-check moved back", "R12",
     [('            if r.status == "done" and back.get(r.id) == r.commit:', "            if back.get(r.id) == r.commit:")]),
    ("update: a pocket marked done again during the re-check moved back", "review 4",
     [('            if r.status == "done" and back.get(r.id) == r.commit:', '            if r.status == "done" and r.id in back:')]),
    ("update: the lock held through the re-check", "R12",
     [("    rows, head = load(root), resolved(root)\n    failing, verified, pool = summarize(root, rows, head)",
       f"    held = {LOCK}\n    fcntl.flock(held, fcntl.LOCK_EX)\n    rows, head = load(root), resolved(root)\n    failing, verified, pool = summarize(root, rows, head)"),
      ("    " + BACK, "    held.close()\n    " + BACK)]),
    # version 4d: the fix check of version 4c planted M1 to M16
    ("load: a bad row numbered from the first data row (M1)", "review 4c",
     [("for n, r in enumerate(records, 1) if len(r) != len(FIELDS)]", "for n, r in enumerate(records[1:], 1) if len(r) != len(FIELDS)]")]),
    ("kind: a spec naming a test beats the run kind (M2)", "review 4c",
     [('    if "-B." in row.id or RUN_TITLE.fullmatch(pockets.get(row.id, row.title)):\n        return "run"\n'
       '    return "code" if spec_tests(tree / f"specs/{row.id}/spec.md") else "doc"\n',
       '    if spec_tests(tree / f"specs/{row.id}/spec.md"):\n        return "code"\n'
       '    return "run" if "-B." in row.id or RUN_TITLE.fullmatch(pockets.get(row.id, row.title)) else "doc"\n')]),
    ("mark: kind reads the spec from the working tree (M3)", "review 4c",
     [("k = kind(tree, row, guide(tree), coded(log))", "k = kind(root, row, guide(tree), coded(log))")]),
    ("status/update: kind reads the spec from the working tree (M4)", "review 4c",
     [("k = kind(tree, row, pockets, code_ids)", "k = kind(root, row, pockets, code_ids)")]),
    ("record: all of evidence/<id>/ excluded from the clean check (M5)", "review 4c",
     [(CHECKED, 'checked = (".", f":(exclude)evidence/{a.id}")')]),
    ("previous: done items not checked to be strings (M6)", "review 4c", [("all(type(p) is str and ID.fullmatch(p) for p in done)", "True")]),
    ("previous: a boolean bp read as an integer (M7)", "review 4c", [("if not (type(bp) is int and", "if not (isinstance(bp, int) and")]),
    ("previous: a comment that is not an object crashes (TypeError not refused) (M8)", "review 4c",
     [("except (ValueError, KeyError, TypeError) as e:", "except (ValueError, KeyError) as e:")]),
    ("update: PROGRESS.md split at every heading (M9)", "review 4c",
     [('re.split(r"^(?=## )", old, maxsplit=1, flags=re.M)', 're.split(r"^(?=## )", old, flags=re.M)')]),
    ("update: line 5 sorted, not in ledger order (M10)", "review 4c",
     [('(" · wapas doing: " + ", ".join(moved)) * bool(moved)', '(" · wapas doing: " + ", ".join(sorted(moved))) * bool(moved)')]),
    ("load: a row with fewer fields not refused (crash) (M11)", "review 4c",
     [("enumerate(records, 1) if len(r) != len(FIELDS)]", "enumerate(records, 1) if len(r) > len(FIELDS)]")]),
    ("whitelist: a .test.cjs file accepted (M12)", "review 4c", [("(/[\\w-][\\w.-]*)*\\.test\\.mjs)+", "(/[\\w-][\\w.-]*)*\\.test\\.[cm]js)+")]),
    ("update: line 5 lists only re-check failures (M13)", "review 4c",
     [("                moved.append(r.id)\n", "                moved.append(r.id) if r.id in failed else None\n")]),
    ("record: only scripts/ checked for uncommitted changes (M14)", "review 4c", [(CHECKED, CHECKED.replace('(".",', '("scripts",'))]),
    ("record: a failing run's printed output not scanned (M15)", "review 4c",
     [(SCAN, SCAN.replace("clean(out + ", 'clean((out if code == 0 else "") + '))]),
    ("record: only node.xml cleaned of hostname and paths (M16)", "review 4c", [('for xml in tests.rglob("*.xml"):', 'for xml in tests.glob("node.xml"):')]),
    # version 4d: one defect per new rule (PF1, PF4 to PF6, PF8, PF9)
    ("update: a pocket marked blocked during the re-check counted", "R11", [("if p not in failed and p in still]", "if p not in failed]")]),
    ("record: an assume-unchanged or skip-worktree flag accepted", "R9", [(TAGGED, ":")]),
    ("record: a skip-worktree flag accepted", "R9", [(TAGGED, TAGGED.replace(' or t == "S"', ""))]),
    ("record: a test file that is not a tracked file run", "R9", [(LINKED, "    if False:")]),
    ("record: a test file's links not followed", "R9", [("os.path.relpath((root / f).resolve(), root)", "os.path.relpath(root / f, root)")]),
    ("check 3: a test file that links outside the tree counted", "R7",
     [("for f in files if not (tree / f).is_file() or not inside(tree, f)]", "for f in files if not (tree / f).is_file()]")]),
    ("update: a comment's done item that only starts with an id read", "R11", [("ID.fullmatch(p) for p in done", "ID.match(p) for p in done")]),
    ("record: nothing empties the tests folder of a run that was not saved", "R9", [("        if not saved:  # a hit", "        if False:  # a hit")]),
    ("record: the printed output keeps the repository's path", "R9", [(OUT, "        out = out")]),
    ("record: only file:// URLs made relative", "R9", [(UNROOTED, 'return words.replace(f"{root.as_uri()}/", "").replace(f"file://{root}/", "")')]),
    ("record: the plain path removed before the file:// URL", "R9",
     [(UNROOTED, 'return words.replace(f"{root}/", "").replace(f"{root.as_uri()}/", "").replace(f"file://{root}/", "")')]),
    # version 4e: one defect per new rule (PG1, PG2)
    ("record: the percent-encoded file URL not removed", "R9", [(UNROOTED, 'return words.replace(f"file://{root}/", "").replace(f"{root}/", "")')]),
    ("record: the plain file:// URL not removed (a + that Node leaves and as_uri() encodes)", "R9",
     [(UNROOTED, 'return words.replace(f"{root.as_uri()}/", "").replace(f"{root}/", "")')]),
    ("record: a file with a filter attribute accepted", "R9", [("    unfiltered(root)\n", "")]),
    ("worktree of HEAD: a file with a filter attribute accepted (checks 1 to 4)", "R10", [("            unfiltered(tree)\n", "")]),
    ("worktree of HEAD: refused before the try, so the worktree is left registered", "R10",
     [("        try:\n" + SOUND + "            unfiltered(tree)\n", "        unfiltered(tree)\n        try:\n" + SOUND)]),
    ("filter: only the test files checked, not every tracked file", "R9",
     [('data=raw(root, "ls-files", "-z"))', 'data=raw(root, "ls-files", "-z", "--", "*.test.mjs"))')]),
    ("filter: an unset filter (-filter) refused too", "R9", [('not in (b"unspecified", b"unset")', '!= b"unspecified"')]),
    # version 4e: the fix check of version 4d planted P1 to P12, run with this file's runner (review/PROGd plants-d.py)
    ("record: ls-files -t, so an assume-unchanged file shows H (P1)", "review 4d", [('git(root, "ls-files", "-v", "-z",', 'git(root, "ls-files", "-t", "-z",')]),
    ("record: a file both assume-unchanged and skip-worktree (tag s) accepted (P2)", "review 4d",
     [('any(t.islower() or t == "S" for', 'any(t == "h" or t == "S" for')]),
    ("update: still read from the ledger before the re-check (P3)", "review 4d",
     [('still = {r.id for r in fresh if r.status == "done"}', 'still = {r.id for r in rows if r.status == "done"}')]),
    ("update: only blocked excluded, a pocket marked todo or doing during the re-check counted (P4)", "review 4d",
     [('still = {r.id for r in fresh if r.status == "done"}', 'still = {r.id for r in fresh if r.status != "blocked"}')]),
    ("update: total from the ledger read before the re-check (P5)", "review 4d", [("p in still], len(fresh)", "p in still], len(rows)")]),
    ("record: the plain path removed without its slash (P6)", "review 4d", [('.replace(f"{root}/", "")', '.replace(f"{root}", "")')]),
    ("record: only the first test file of the command checked to be tracked (P7)", "review 4d",
     [("not in tags for f in test_files(a.command)):", "not in tags for f in test_files(a.command)[:1]):")]),
    ("check 3: links not followed (absolute, not resolve) (P8)", "review 4d",
     [("return (tree / f).resolve().is_relative_to(tree.resolve())", "return (tree / f).absolute().is_relative_to(tree)")]),
    ("update: a done item read after strip(), so a trailing line break passes (P9)", "review 4d",
     [("ID.fullmatch(p) for p in done", "ID.fullmatch(p.strip()) for p in done")]),
    ("record: the clean-up catches Exception, not SIGTERM's SystemExit (P10)", "review 4d",
     [(FIN, "        saved = True\n    except Exception:\n        empty(tests)\n        raise\n"),
      ("                  file=sys.stderr)\n            return 4\n", "                  file=sys.stderr)\n            empty(tests)\n            return 4\n")]),
    ("update: the comment's done drops failed but keeps a pocket blocked during the re-check (P11)", "review 4d",
     [('"total": total, "done": done}', '"total": total, "done": [p for p in verified if p not in failed]}')]),
    ("record: the XML cleaned of the root only in file attributes, not stack traces (P12)", "review 4d",
     [(XML, """xml.write_text(re.sub(r' file="([^"]*)"', lambda m: f' file="{unrooted(unrooted(m[1], where), root)}"', """
            """re.sub(r' hostname="[^"]*"', ' hostname=""', text(xml))), encoding="utf-8")""")]),
    # version 4f: one defect per new rule (PG5: record runs a fresh worktree of HEAD)
    ("record: the command run in the working tree, not in the worktree of HEAD", "R9",
     [("code, out = run(a.command, tree, TIMEOUT)", "code, out = run(a.command, root, TIMEOUT)")]),
    ("record: the worktree's tests folder not emptied, so HEAD's committed files are copied back", "R9",
     [('            empty(tree / f"evidence/{a.id}/tests")\n', '            (tree / f"evidence/{a.id}/tests").mkdir(parents=True, exist_ok=True)\n')]),
    ("record: the run's files not copied into the repository's tests folder", "R9",
     [('            shutil.copytree(tree / f"evidence/{a.id}/tests", tests, dirs_exist_ok=True)\n', "")]),
    ("record: only the run's XML copied, not every file it saved", "R9",
     [('tests, dirs_exist_ok=True)', 'tests, dirs_exist_ok=True, ignore=lambda _, names: [n for n in names if not n.endswith(".xml")])')]),
    ("record: the printed output keeps the worktree's path", "R9", [(OUT, "        out = unrooted(out, root)")]),
    ("record: the XML keeps the worktree's path", "R9", [(XML, XML.replace("unrooted(unrooted(", "unrooted(").replace("text(xml)), where), root)", "text(xml)), root)"))]),
    ("record: the printed output keeps the repository's own path (the main checkout's node_modules)", "R9", [(OUT, "        out = unrooted(out, where)")]),
    ("record: the XML keeps the repository's own path (the main checkout's node_modules)", "R9",
     [(XML, XML.replace("unrooted(unrooted(", "unrooted(").replace("text(xml)), where), root)", "text(xml)), where)"))]),
    ("record: the repository's path removed before the worktree's", "R9",
     [(OUT, "        out = unrooted(unrooted(out, root), where)"), (XML, XML.replace("where), root)", "root), where)"))]),
    ("record: the worktree's path removed as given, not resolved (TMPDIR through a link)", "R9", [("            where = tree.resolve()\n", "            where = tree\n")]),
    # version 4g: the fix check of versions 4e and 4f planted F1 to F9 (review/PROGf plants-f.py); F2 and F6 re-texted, as the byte
    # check now follows the filter check in worktree()
    ("unfiltered skips the last tracked file (off by one) (F1)", "review 4f", [("for i in range(0, len(found) - 2, 3)", "for i in range(0, len(found) - 4, 3)")]),
    ("worktree() checks the main checkout's attributes, not the worktree's (F2)", "review 4f",
     [(WORKTREE, "            unfiltered(root)\n            exact(tree, head)\n")]),
    ("the percent-encoded URL removed without its slash (F3)", "review 4f", [('words.replace(f"{root.as_uri()}/", "")', 'words.replace(f"{root.as_uri()}", "")')]),
    ("the printed output masked with the worktree's path as given, not resolved, the XML still resolved (F4)", "review 4f",
     [(OUT, "        out = unrooted(unrooted(out, tree), root)")]),
    ("only the top-level files of the worktree's tests folder copied back (F5)", "review 4f",
     [('            shutil.copytree(tree / f"evidence/{a.id}/tests", tests, dirs_exist_ok=True)\n',
       '            [shutil.copy2(p, tests) for p in (tree / f"evidence/{a.id}/tests").iterdir() if p.is_file()]\n')]),
    ("worktree() checks filters only when node_modules is linked (F6)", "review 4f",
     [(WORKTREE + "            if modules.exists():\n                (tree",
       "            exact(tree, head)\n            if modules.exists():\n                unfiltered(tree)\n                (tree")]),
    ("the worktree's tests folder removed but not re-made (F7)", "review 4f",
     [('            empty(tree / f"evidence/{a.id}/tests")\n', '            shutil.rmtree(tree / f"evidence/{a.id}/tests", ignore_errors=True)\n')]),
    ("a filter on a file under evidence/ (a committed XML) accepted (F8)", "review 4f",
     [('if found[i + 2] not in (b"unspecified", b"unset")]', 'if found[i + 2] not in (b"unspecified", b"unset") and not found[i].startswith(b"evidence/")]')]),
    ("the worktree's path removed only in its plain forms, not as a percent-encoded URL (F9)", "review 4f",
     [(OUT, '        out = unrooted(out.replace(f"file://{where}/", "").replace(f"{where}/", ""), root)'),
      (XML, """xml.write_text(unrooted(re.sub(r' hostname="[^"]*"', ' hostname=""', text(xml)).replace(f"file://{where}/", "").replace(f"{where}/", ""), root), encoding="utf-8")""")]),
    # version 4g: one defect per new rule of PG6 (every git call runs no hook or fsmonitor command and reads no replaced object)
    ("git: hooks run (no core.hooksPath=/dev/null)", "R9", [(GIT, GIT.replace(' "-c", "core.hooksPath=/dev/null",', ""))]),
    ("git: replaced objects read (neither --no-replace-objects nor GIT_NO_REPLACE_OBJECTS)", "R9",
     [(GIT, GIT.replace(' "--no-replace-objects",', "")), (GIT_ENV, GIT_ENV.replace('"GIT_NO_REPLACE_OBJECTS": "1", ', ""))]),
    ("git: an fsmonitor command run (no core.fsmonitor=false)", "R9", [(GIT, GIT.replace(', "-c", "core.fsmonitor=false"', ""))]),
    # version 4g: one defect per new rule of PG7 (every file of HEAD in a worktree of HEAD is HEAD's blob byte for byte)
    ("worktree of HEAD: no byte check", "R10", [(WORKTREE, "            unfiltered(tree)\n")]),
    ("worktree of HEAD: files hashed through their attributes (no --no-filters)", "R10",
     [('"hash-object", "--no-filters", "--stdin-paths"', '"hash-object", "--stdin-paths"')]),
    ("worktree of HEAD: the byte check reads the main checkout, not the worktree", "R10", [(WORKTREE, "            unfiltered(tree)\n            exact(root, head)\n")]),
    ("worktree of HEAD: the last file of ls-tree not checked (off by one)", "R10", [('head).split(b"\\0")[:-1]:', 'head).split(b"\\0")[:-2]:')]),
    ("worktree of HEAD: every link refused, its text not compared", "R10", [('        if mode == "120000" and os.path.islink(path):', "        if False:")]),
    ("worktree of HEAD: a link checked out as a file holding its text accepted", "R10",
     [('mode in ("100644", "100755") and', 'mode in ("100644", "100755", "120000") and')]),
    ("worktree of HEAD: a gitlink accepted", "R10", [("            bad.append(name)\n", '            bad += [] if mode == "160000" else [name]\n')]),
    ("worktree of HEAD: a missing file accepted (a sparse checkout)", "R10",
     [("            bad.append(name)\n", "            bad += [name] if os.path.lexists(path) else []\n")]),
    ("worktree of HEAD: a path not C-quoted for hash-object (a quote or a line break in a name)", "R10",
     [("""b'"' + b"".join(b"\\\\%03o" % c for c in name) + b'"\\n'""", 'name + b"\\n"')]),
    ("worktree of HEAD: the refusal names no file", "R10", [("{', '.join(n.decode(errors='surrogateescape') for n in bad[:3])}", "some files")]),
    ("worktree of HEAD: the byte check before the try, so the worktree is left registered", "R10",
     [("        try:\n" + SOUND + WORKTREE, "        exact(tree, head)\n        try:\n" + SOUND + "            unfiltered(tree)\n")]),
    # version 4h: the fix check of version 4g planted Q1 to Q10 (review/PROGg plants-g.py); Q5 and Q10 re-texted, as a link's text is
    # now hashed by hashed() and raw() builds its environment from GIT_ENV
    ("the byte check skipped when the main checkout has node_modules (Q1)", "review 4g",
     [(WORKTREE + "            if modules.exists():\n",
       "            unfiltered(tree)\n            if not modules.exists():\n                exact(tree, head)\n            if modules.exists():\n")]),
    ("an executable file of HEAD (100755) refused (Q2)", "review 4g", [(ELIF, ELIF.replace('mode in ("100644", "100755")', 'mode == "100644"'))]),
    ("an executable file's bytes not compared (Q3)", "review 4g",
     [(ELIF, '        elif mode == "100755" and os.path.isfile(path):\n            pass\n' + ELIF.replace('mode in ("100644", "100755")', 'mode == "100644"'))]),
    ("a link's text always hashed as SHA-1 (a SHA-256 repository) (Q4)", "review 4g",
     [('hashlib.new("sha1" if len(like) == 40 else "sha256",', 'hashlib.new("sha1",')]),
    ("a link's text not compared (Q5)", "review 4g", [('bad += [] if hashed("blob", os.readlink(path), oid) == oid else [name]', "bad += []")]),
    ("ls-tree's line split at every tab (a name with a tab crashes) (Q6)", "review 4g",
     [('meta, name = entry.split(b"\\t", 1)', 'meta, name = entry.split(b"\\t")')]),
    ("the byte check before the filter check (Q7)", "review 4g", [(WORKTREE, "            exact(tree, head)\n            unfiltered(tree)\n")]),
    ("one file that differs accepted (Q8)", "review 4g",
     [('    if bad:\n        raise Refused(f"a file of HEAD', '    if bad[1:]:\n        raise Refused(f"a file of HEAD')]),
    ("files under evidence/ not byte-checked (Q9)", "review 4g",
     [('        meta, name = entry.split(b"\\t", 1)\n', '        meta, name = entry.split(b"\\t", 1)\n        if name.startswith(b"evidence/"):\n            continue\n')]),
    ("hooks, fsmonitor and replace flags and GIT_ENV only on git worktree calls (Q10)", "review 4g",
     [('return subprocess.run([*GIT, "-C"', 'return subprocess.run([*(GIT if "worktree" in args else ("git",)), "-C"'),
      ('if not k.startswith("GIT_")} | GIT_ENV', 'if not k.startswith("GIT_")} | (GIT_ENV if "worktree" in args else {})')]),
    # version 4h: one defect per new rule of PG10 (no graft and no commit-graph is read)
    ("git: grafts read (no GIT_GRAFT_FILE=/dev/null)", "R5", [(GIT_ENV, GIT_ENV.replace('"GIT_GRAFT_FILE": "/dev/null", ', ""))]),
    ("git: a commit-graph read (no core.commitGraph=false)", "R5", [(GIT, GIT.replace(', "-c", "core.commitGraph=false"', ""))]),
    # version 4h: one defect per new rule of PG11 (none of the caller's GIT_ variables, no system or global config or attributes)
    ("git: the caller's GIT_ variables kept", "R9", [('{k: v for k, v in os.environ.items() if not k.startswith("GIT_")}', "dict(os.environ)")]),
    ("git: system config read (no GIT_CONFIG_NOSYSTEM=1)", "R9", [(GIT_ENV, GIT_ENV.replace('"GIT_CONFIG_NOSYSTEM": "1", ', ""))]),
    ("git: the caller's global config read (no GIT_CONFIG_GLOBAL=/dev/null)", "R9", [(GIT_ENV, GIT_ENV.replace('"GIT_CONFIG_GLOBAL": "/dev/null",', ""))]),
    ("git: system attributes read (no GIT_ATTR_NOSYSTEM=1)", "R9", [(GIT_ENV, GIT_ENV.replace(',\n           "GIT_ATTR_NOSYSTEM": "1"}', "}"))]),
    ("git: the caller's attributes file read (no core.attributesFile=/dev/null)", "R9",
     [(GIT, GIT.replace(',\n       "-c", "core.attributesFile=/dev/null")', ")"))]),
    # version 4h: one defect per new rule of PG12 (every commit and tree that a verdict reads hashes to its id)
    ("objects: HEAD's commit and trees not hashed in a worktree of HEAD", "R10", [(SOUND + WORKTREE, WORKTREE)]),
    ("objects: the history's commits and trees not hashed", "R5", [('    sound(root, head)\n', "")]),
    ("objects: only commits hashed, no tree", "R10", [('"--filter=blob:none"', '"--filter=tree:0"')]),
    ("objects: hashed as SHA-1 in a SHA-256 repository", "R10", [("hashed(kind, out[m.end():at - 1], oid)", "hashed(kind, out[m.end():at - 1], oid[:40])")]),
    ("objects: hashed without their type", "R10", [("hashed(kind, out[m.end():at - 1], oid)", 'hashed("blob", out[m.end():at - 1], oid)')]),
    ("objects: the refusal names no object", "R10", [("{', '.join(bad[:3]) or 'one git cannot read'}", "some objects")]),
    # version 4h: one defect per guard that PG14's table added (the history's flags, the umask)
    ("history: renames detected (no --no-renames)", "R4", [(LOG, LOG.replace('"--no-renames", ', ""))]),
    ("history: the root commit's files hidden by log.showRoot (no --root)", "R4", [(LOG, LOG.replace('"--root", ', ""))]),
    ("history: a signature check run by log.showSignature (no --no-show-signature)", "R4", [(LOG, LOG.replace('"--no-show-signature", ', ""))]),
    ("history: a gitlink's change hidden by diff.ignoreSubmodules (no --ignore-submodules=none)", "R4",
     [(LOG, LOG.replace(' "--ignore-submodules=none",', ""))]),
    ("the caller's umask kept", "R9", [("    os.umask(0o022)", "    pass")]),
    # version 4i: the fix check of version 4h planted H1 to H10 (review/PROGh plants-h.py); H3 re-texted, as history() now walks HEAD's
    # id. Its H2 ('in a worktree of HEAD, HEAD's commit not hashed, only its trees': sound(tree, "--no-walk", f"{head}^{{tree}}")) is
    # not listed: it is equivalent on git 2.43, which checks the hash of a commit it peels or checks out (rev-parse --verify
    # HEAD^{commit}, which every command now runs first, git worktree add and git ls-tree each refuse a rewritten HEAD commit, measured),
    # so no test can fail on it; 'R10 record refuses HEAD's commit rewritten under its own id to name another tree, and names it' pins
    # that refusal. Its spot-runs S1 to S3 are defects listed here since version 4h.
    ("the last object cat-file prints not hashed (off by one) (H1)", "review 4h", [(BAD, BAD.replace("bad += [] if hashed", "bad += [] if at >= len(out) or hashed"))]),
    ("the history's walk follows first parents only (H3)", "review 4h", [('    sound(root, head)\n', '    sound(root, "--first-parent", head)\n')]),
    ("the caller's GIT_CONFIG_* variables kept (H4)", "review 4h", [(KEEP, 'if not k.startswith("GIT_") or k.startswith("GIT_CONFIG_")} | GIT_ENV')]),
    ("the umask set for record only (H5)", "review 4h",
     [("    os.umask(0o022)", "    pass"), ("    find(load(root), a.id)\n    if not whitelisted", "    os.umask(0o022)\n    find(load(root), a.id)\n    if not whitelisted")]),
    ("one object that does not hash accepted (H6)", "review 4h", [("    if bad or at != len(out):", "    if bad[1:] or at != len(out):")]),
    ("a commit that does not hash accepted, only trees refused (H7)", "review 4h", [(BAD, BAD + ' * (kind == "tree")')]),
    ("the caller's GIT_GRAFT_FILE outranks GIT_ENV (H8)", "review 4h", [(KEEP, KEEP + ' | {k: v for k, v in os.environ.items() if k == "GIT_GRAFT_FILE"}')]),
    ("subtrees not listed (tree:1), only commits and root trees hashed (H9)", "review 4h", [('"--filter=blob:none"', '"--filter=tree:1"')]),
    ("cat-file's header read with a 40-digit id only (H10)", "review 4h", [('OBJECT = re.compile(rb"([0-9a-f]+) ', 'OBJECT = re.compile(rb"([0-9a-f]{40}) ')]),
    # version 4i: one defect per new rule of PG15 (-- ends rev-list's revisions)
    ("objects: rev-list's revisions not ended with -- (a path named like a revision)", "R4", [('"--filter=blob:none", *walk, "--")', '"--filter=blob:none", *walk)')]),
    # version 4i: one defect per new rule of PG16 (HEAD resolved once per command, its id passed everywhere after)
    ("history: git log reads HEAD by name, not the id resolved once", "R5", [('"--name-only", head, "--", "evidence"', '"--name-only", "HEAD", "--", "evidence"')]),
    ("worktree of HEAD: checked out by HEAD's name, not the id resolved once", "R5",
     [('"--detach", "--quiet", str(tree), head)', '"--detach", "--quiet", str(tree), "HEAD")')]),
    ("update: each re-check resolves HEAD again", "R5", [("(found := recheck(root, pid, head))", "(found := recheck(root, pid, resolved(root)))")]),
    ("record: HEAD resolved before the clean checks, which then compare the checkout with HEAD as it moved", "R5",
     [(RESOLVED, ""), ("    unfiltered(root)\n    checked = ", "    head = resolved(root)\n    unfiltered(root)\n    checked = ")]),
    # version 4i: one defect per new rule of PG17 (the kind reads guide titles from the worktree of HEAD)
    ("kind: status and update read guide titles from the main checkout", "R4", [("        pockets = guide(tree)\n", "        pockets = guide(root)\n")]),
    ("kind: mark reads guide titles from the main checkout", "R4", [("k = kind(tree, row, guide(tree), coded(log))", "k = kind(tree, row, guide(root), coded(log))")]),
    # version 4i: one defect per new rule of PG18 (names read and written back with surrogateescape)
    ("names: git's output decoded strictly (a name that is not UTF-8 crashes)", "R4",
     [('return raw(root, *args).decode(errors="surrogateescape").strip()', "return raw(root, *args).decode().strip()")]),
    ("names: a file with a filter named with errors=replace, not its bytes", "R4", [('found[i].decode(errors="surrogateescape")', 'found[i].decode(errors="replace")')]),
    ("names: a file the byte check refuses named with errors=replace, not its bytes", "R4",
     [("n.decode(errors='surrogateescape') for n in bad[:3]", "n.decode(errors='replace') for n in bad[:3]")]),
    ("names: stderr writes a name's surrogates as escapes, not its bytes", "R4", [('        sys.stderr.reconfigure(errors="surrogateescape")\n', "        pass\n")]),
    # version 4i: git's reason in a refusal (a rewritten HEAD commit is refused by rev-parse, before sound() could name it)
    ("a refusal by git gives no reason (its standard error dropped)", "R10", [(" git: {one_line(e.stderr.decode(errors='surrogateescape'))}", "")]),
    # version 4j: the narrow check of version 4i planted p1 to p11 (review/PROGi plant.py); p6 survived the whole test file and is T074.
    # Its p5 ('main: stdout not reconfigured (stderr only)') is not listed: version 4j makes that the code (T075, a cut), since stdout
    # prints no name; its p4 ('stderr not reconfigured') is the PG18 defect 'names: stderr writes ...' above.
    ("git(): names and paths decoded with errors=replace, not surrogateescape (p6)", "review 4i",
     [('return raw(root, *args).decode(errors="surrogateescape").strip()', 'return raw(root, *args).decode(errors="replace").strip()')]),
    # version 4j: one defect per new rule of T076 (every argument but --root is UTF-8; PROGRESS.md through a temporary file and os.replace)
    ("arguments: one that is not UTF-8 accepted (update fails part way, add leaves its temporary file)", "R11",
     [(CHECKED_ARGS, "if bad := [k for k, v in vars(a).items() if False]:")]),
    ("arguments: only update's text options checked (add's title is written)", "R11",
     [(CHECKED_ARGS, CHECKED_ARGS.replace("isinstance(v, str)", 'k in ("now", "blocked", "next") and isinstance(v, str)'))]),
    ("arguments: --root checked too (a repository path that is not UTF-8 refused)", "R11",
     [(CHECKED_ARGS, CHECKED_ARGS.replace("isinstance(v, str) and SURROGATE.search(v)", "SURROGATE.search(str(v))"))]),
    ("PROGRESS.md: written in place, not through a temporary file (a write that fails cuts it short)", "R11",
     [('    replaced(root / PROGRESS_MD, head + entry + "".join("\\n" + r for r in rest))',
       '    (root / PROGRESS_MD).write_text(head + entry + "".join("\\n" + r for r in rest), encoding="utf-8")')]),
    ("PROGRESS.md: a write that fails leaves its temporary file", "R11", [("    except BaseException:\n        os.unlink(tmp)\n", "    except BaseException:\n")]),
    ("PROGRESS.md: an existing file's mode not kept", "R11", [(MODE, MODE.replace("path.stat().st_mode & 0o7777 if path.exists() else 0o644", "0o644"))]),
    ("PROGRESS.md: a new file made 0600 (mkstemp's mode)", "R11", [(MODE, MODE.replace("else 0o644", "else 0o600"))]),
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


def git(*args: str) -> str:
    return subprocess.run(["git", "-C", str(ROOT), *args], capture_output=True, text=True, check=True).stdout.strip()


def run_tests(tree: Path) -> tuple[int, int, list[str]]:
    """The whole test file in tree, its process group killed after 20 minutes; passed, failed, and the tests failed on an assertion."""
    env = {k: v for k, v in os.environ.items() if k != "NODE_TEST_CONTEXT"}
    with tempfile.TemporaryDirectory() as tmp:
        xml = Path(tmp) / "run.xml"
        p = subprocess.Popen(["node", "--test", "--test-reporter=junit", f"--test-reporter-destination={xml}", TEST], cwd=tree, env=env,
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
    passed = sum(f is None for _, f in failures)
    return passed, len(cases) - passed, asserted


def run_all(original: str, out_file: str, jobs: int) -> None:
    """Every defect in its own detached worktree of HEAD (jobs at once), then the unchanged script in ROOT."""
    if git("status", "--porcelain", "--", SCRIPT, TEST) or (ROOT / SCRIPT).read_text(encoding="utf-8") != original:
        raise SystemExit(f"run at a commit: {SCRIPT} and {TEST} must be committed")
    started = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    with tempfile.TemporaryDirectory() as tmp:
        trees: queue.Queue[Path] = queue.Queue()
        for i in range(jobs):
            git("worktree", "add", "--detach", "--quiet", f"{tmp}/w{i}", "HEAD")
            trees.put(Path(f"{tmp}/w{i}"))

        def one(defect: tuple[str, str, list[tuple[str, str]]]) -> str:
            name, req, edits = defect
            tree = trees.get()
            try:
                (tree / SCRIPT).write_text(mutant(original, edits), encoding="utf-8")
                passed, failed, asserted = run_tests(tree)
            finally:
                (tree / SCRIPT).write_text(original, encoding="utf-8")
                trees.put(tree)
            verdict = "CAUGHT  " if asserted else "SURVIVED"
            print(f"{verdict} {name}", flush=True)
            return f"{verdict} pass {passed:2} fail {failed:2}  [{req}] {name}  <- {'; '.join(n[:60] for n in asserted)}"

        try:
            with ThreadPoolExecutor(jobs) as pool:
                lines = list(pool.map(one, M))
        finally:
            for i in range(jobs):
                git("worktree", "remove", "--force", f"{tmp}/w{i}")
    passed, failed, _ = run_tests(ROOT)
    caught = sum(line.startswith("CAUGHT") for line in lines)
    head = [f"# Made with $ python3 evidence/P001-A.PROG/mutations.py --jobs {jobs} <output file>, at commit {git('rev-parse', '--short', 'HEAD')}"
            f" ({SCRIPT} blob {git('rev-parse', 'HEAD:' + SCRIPT)[:12]}), started {started}. One line per defect: CAUGHT when a test",
            "# failed on an assertion (the tests named after <-), with the run's pass and fail counts and the requirement it plants against",
            "# ('review': a review of an earlier version showed it surviving; 'review 4': the first review of version 4 did; 'review 4c':",
            "# the fix check of version 4c planted it, M1 to M16; 'review 4d': the fix check of version 4d planted it, P1 to P12; 'review 4f':",
            "# the fix check of versions 4e and 4f planted it, F1 to F9; 'review 4g': the fix check of version 4g planted it, Q1 to Q10;",
            "# 'review 4h': the fix check of version 4h planted it, H1 to H10, of which H2 is not listed, being equivalent; 'review 4i':",
            "# the narrow check of version 4i planted it, p6);",
            "# then the unchanged script's run and the count."]
    lines += [f"restored: pass {passed} fail {failed}", f"{caught} of {len(M)} caught"]
    Path(out_file).write_text("\n".join(head + lines) + "\n", encoding="utf-8")
    print("\n".join(lines[-2:]))


if __name__ == "__main__":
    source = (ROOT / SCRIPT).read_text(encoding="utf-8")
    args = sys.argv[1:]
    if args == ["--check"]:
        check(source)
    elif len(args) == 3 and args[0] == "--jobs" and args[1].isdigit() and int(args[1]) > 0:
        run_all(source, args[2], int(args[1]))
    elif len(args) == 1:
        run_all(source, args[0], 1)
    else:
        raise SystemExit("usage: python3 evidence/P001-A.PROG/mutations.py --check | [--jobs N] <output file>")
