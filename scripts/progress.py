#!/usr/bin/env python3
"""The owner's honest percent from plan/progress.csv, with checks 1 to 4 (CLAUDE.md; D-165 to D-167, narrowed by D-191).

Commands: add, status [--json], mark, record, update; the spec is specs/P001-A.PROG/spec.md. Exit codes: 0 fine, 1 a check
fails, 2 refused, 4 record's run looks secret or was not scanned, 143 stopped by SIGTERM; otherwise record exits as its command did
(124 at the timeout).
"""
import argparse
import csv
import fcntl
import hashlib
import io
import json
import os
import random
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from collections import Counter
from collections.abc import Callable, Iterator
from contextlib import contextmanager, suppress
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Literal, assert_never
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")
LEDGER, PROGRESS_MD, PHASES = "plan/progress.csv", "PROGRESS.md", "memory/product/TRIBE-BUILD-GUIDE/phases"
SCANNER = Path(__file__).resolve().parent / "scan-logs.mjs"
FIELDS = ["id", "title", "status", "commit"]
STATUSES = ("todo", "doing", "done", "blocked")
TIMEOUT = 3600  # record's and the re-check's one timeout, in seconds
# PG6, PG10, PG11: every git call reads no replaced object, graft, commit-graph, system or global config or attributes, and runs no
# hook and no fsmonitor command; the caller's own GIT_ variables are dropped (raw())
GIT = ("git", "--no-replace-objects", "-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", "-c", "core.commitGraph=false",
       "-c", "core.attributesFile=/dev/null")
GIT_ENV = {"GIT_NO_REPLACE_OBJECTS": "1", "GIT_GRAFT_FILE": "/dev/null", "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": "/dev/null",
           "GIT_ATTR_NOSYSTEM": "1"}
ID = re.compile(r"P\d{3}-[AB]\.[A-Za-z0-9]+")
POCKET = re.compile(r"^- \*\*([0-9]?[A-Z])\.\*\*\s*(?:\*\*(.+?)[.:]?\*\*)?", re.M)  # a guide pocket and its bold title
RUN_TITLE = re.compile(r"(\S+: )?(Converge|Evidence and close|Speed and lightness)")
OBJECT = re.compile(rb"([0-9a-f]+) ([a-z]+) (\d+)\n")  # a git cat-file --batch header: id, type, size
OWN = re.compile(r"(?:evidence/redlogs/|evidence/|specs/)(P\d{3}-[AB]\.[A-Za-z0-9]+)[./]")  # the pocket a path belongs to
CODE = ("apps/", "packages/", "db/", "scripts/", "evidence/redlogs/")  # a red log exists only for production code (D-163)
RUN_TXT = re.compile(r"\$ (.+)\nstarted \d{4}-\d\d-\d\d \d\d:\d\d IST\nexit code: (-?\d+)\n")
MARKER = re.compile(r"\b(skip|todo|only|expectFailure)\s*[(:]")  # until P001-A.LINT's ESLint rules run in CI (D-176)
SURROGATE = re.compile("[\ud800-\udfff]")  # what UTF-8 cannot encode: Python reads a byte of argv that is not UTF-8 as one
Kind = Literal["code", "run", "doc"]


class Refused(Exception):
    """Exit 2: an input that cannot be trusted; nothing is written."""


@dataclass
class Row:
    id: str
    title: str
    status: str
    commit: str


@dataclass(frozen=True)
class Passed:
    names: frozenset[str]


@dataclass(frozen=True)
class Failed:
    names: list[str]


@dataclass(frozen=True)
class Rejected:
    why: str


Verdict = Passed | Failed | Rejected


@dataclass(frozen=True)
class Entry:
    at: datetime
    bp: int
    total: int
    done: list[str]


def raw(root: Path, *args: str, data: bytes | None = None) -> bytes:
    """git in root, its output as bytes. Every git call runs with GIT's flags and, of the caller's environment, none of its GIT_
    variables (GIT_DIR, GIT_INDEX_FILE, GIT_GRAFT_FILE, GIT_CONFIG_*: PG11), only GIT_ENV, and git passes both on to the git processes
    it starts; so local state that HEAD does not hold, or the caller's environment, cannot change what git does (PG6, PG10, PG11)."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")} | GIT_ENV
    return subprocess.run([*GIT, "-C", str(root), *args], input=data, capture_output=True, check=True, env=env).stdout


def git(root: Path, *args: str) -> str:
    """git's output as text. A name or path that is not UTF-8 keeps its bytes as surrogates (PG18), which os.fsencode, and the
    script's stderr (main()), write back as those bytes: git's common directory, as a linked worktree's git gives it, included."""
    return raw(root, *args).decode(errors="surrogateescape").strip()


def resolved(root: Path) -> str:
    """PG16: HEAD's commit id, read once per command; every later call names that id, never HEAD, so a HEAD that moves meanwhile (a
    switch in the main checkout) changes nothing the command reads. git checks the hash of the commit it peels to."""
    return git(root, "rev-parse", "--verify", "HEAD^{commit}")


def now() -> datetime:
    fixed = os.environ.get("PROGRESS_NOW")  # the tests fix the clock
    return datetime.fromisoformat(fixed).astimezone(IST) if fixed else datetime.now(IST)


def pct(bp: int) -> str:
    return f"{bp // 100}.{bp % 100:02d}"


def one_line(words: str) -> str:
    return " ".join(words.split())


def text(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace") if path.is_file() else ""


def replaced(path: Path, body: str) -> None:
    """T076: body goes to a unique temporary file beside path, with path's mode (0644 for a new file), which os.replace moves into
    place; so a write that fails leaves path as it was, and the temporary file is removed."""
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(body)
        os.chmod(tmp, path.stat().st_mode & 0o7777 if path.exists() else 0o644)
        os.replace(tmp, path)
    except BaseException:
        os.unlink(tmp)
        raise


def empty(folder: Path) -> None:
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)


def unrooted(words: str, root: Path) -> str:
    """D-NEW-1, widened in versions 4d to 4f: root's own path (record's worktree, then the repository) is removed, its percent-encoded
    file URL first (Node's stack traces encode a space or a non-ASCII letter so), so a saved or printed path is relative to it."""
    return words.replace(f"{root.as_uri()}/", "").replace(f"file://{root}/", "").replace(f"{root}/", "")


def unfiltered(root: Path) -> None:
    """Refused when a tracked file has a filter attribute, from any attributes source: a clean filter can hide a change from git
    status, and a smudge filter can check out in a worktree what HEAD does not hold. -z gives every name verbatim, as bytes."""
    found = raw(root, "check-attr", "-z", "--stdin", "filter", data=raw(root, "ls-files", "-z")).split(b"\0")
    if hits := [found[i].decode(errors="surrogateescape") for i in range(0, len(found) - 2, 3) if found[i + 2] not in (b"unspecified", b"unset")]:
        raise Refused(f"a clean or smudge filter can hide a change: remove the filter attribute of {', '.join(hits[:3])} from every "
                      "attributes source git reads (.gitattributes, .git/info/attributes)")


def hashed(kind: str, data: bytes, like: str) -> str:
    """The id git gives data as an object of kind (blob, tree, commit), in the hash that the object id like is in (SHA-1 or SHA-256)."""
    return hashlib.new("sha1" if len(like) == 40 else "sha256", b"%s %d\0" % (kind.encode(), len(data)) + data).hexdigest()


def sound(root: Path, *walk: str) -> None:
    """PG12: refused unless every commit and tree that git rev-list lists for walk (HEAD's id with --no-walk: its commit and all its
    trees; HEAD's id: every commit of its history and all their trees) hashes to its id, each read with one git cat-file --batch and
    hashed here; -- ends the revisions, so a path named like one is not read as one (PG15).
    git reads an object by its id and does not check its bytes, so a loose or packed object rewritten under its own id would change
    what a worktree of HEAD holds or what history() lists. Blobs are left to exact(), which hashes each file of HEAD in the worktree."""
    ids = raw(root, "rev-list", "--objects", "--no-object-names", "--filter=blob:none", *walk, "--")
    out, at, bad = raw(root, "cat-file", "--batch", data=ids), 0, []
    while m := OBJECT.match(out, at):
        oid, kind, at = m[1].decode(), m[2].decode(), m.end() + int(m[3]) + 1
        bad += [] if hashed(kind, out[m.end():at - 1], oid) == oid else [f"{oid} ({kind})"]
    if bad or at != len(out):
        raise Refused(f"an object of HEAD's history does not hash to its id: {', '.join(bad[:3]) or 'one git cannot read'}; the local "
                      "object store is damaged or was rewritten: run git fsck, or work from a fresh clone")


def exact(tree: Path, head: str) -> None:
    """PG7: refused unless every file of HEAD in the worktree tree is HEAD's blob byte for byte, whatever changed it at checkout (an
    ident, eol, text or working-tree-encoding attribute, a setting such as core.autocrlf or core.symlinks, a sparse checkout). A file
    is hashed with no filter, its path C-quoted so that any byte reads back verbatim; a link is compared by its text; a gitlink, whose
    files HEAD does not hold, is refused. It runs before node_modules is linked and before any folder is emptied."""
    files: dict[bytes, str] = {}
    bad: list[bytes] = []
    for entry in raw(tree, "ls-tree", "-r", "-z", head).split(b"\0")[:-1]:
        meta, name = entry.split(b"\t", 1)
        mode, _, oid = meta.decode().split()
        path = os.path.join(os.fsencode(tree), name)
        if mode == "120000" and os.path.islink(path):
            bad += [] if hashed("blob", os.readlink(path), oid) == oid else [name]
        elif mode in ("100644", "100755") and os.path.isfile(path) and not os.path.islink(path):
            files[name] = oid
        else:
            bad.append(name)
    quoted = b"".join(b'"' + b"".join(b"\\%03o" % c for c in name) + b'"\n' for name in files)
    got = raw(tree, "hash-object", "--no-filters", "--stdin-paths", data=quoted).decode().split()
    bad += [name for (name, oid), now in zip(files.items(), got, strict=True) if now != oid]
    if bad:
        raise Refused(f"a file of HEAD is not checked out as HEAD holds it: {', '.join(n.decode(errors='surrogateescape') for n in bad[:3])}; remove "
                      "what changed it at checkout (an ident, eol, text or working-tree-encoding attribute, core.autocrlf, core.symlinks, "
                      "a sparse checkout) or the gitlink")


def test_files(command: str) -> list[str]:
    return [word for word in command.split() if word.endswith(".test.mjs")]


def find(rows: list[Row], pid: str) -> Row:
    if found := [r for r in rows if r.id == pid]:
        return found[0]
    raise Refused(f"{pid} is not in {LEDGER}")


# ---------------------------------------------------------------- the guide and the ledger

def guide(root: Path) -> dict[str, str]:
    pockets: dict[str, str] = {}
    for f in sorted((root / PHASES).glob("P[0-9][0-9][0-9].md")):
        before = f.read_text(encoding="utf-8").split("## Done means proven")[0]
        pockets |= {f"{f.stem}-A.{m[1]}": m[2] or "" for m in POCKET.finditer(before)}
        pockets |= {f"{f.stem}-B.{n}": "" for n in range(1, 5)}
    return pockets


def valid(rows: list[Row], pockets: dict[str, str]) -> list[Row]:
    """Every guide and prove pocket has a row, and every row is a known pocket with a known status."""
    phases, count = {p[:4] for p in pockets}, Counter(r.id for r in rows)
    problems = [f"bad {r.id!r}" for r in rows if not ID.fullmatch(r.id) or r.id[:4] not in phases or r.status not in STATUSES]
    problems += [f"repeated {pid!r}" for pid, n in count.items() if n > 1]
    problems += [f"missing {pid!r}" for pid in pockets if pid not in count]
    if problems:
        raise Refused(f"{LEDGER}: " + "; ".join(problems[:10]))
    return rows


def load(root: Path) -> list[Row]:
    with (root / LEDGER).open(encoding="utf-8", newline="") as fh:
        records = list(csv.reader(fh))
    widths = [f": row {n}" for n, r in enumerate(records, 1) if len(r) != len(FIELDS)]
    if not records or records[0] != FIELDS or widths:
        raise Refused(f"{LEDGER}: the header and every row must be {','.join(FIELDS)}" + "".join(widths[:1]))
    return valid([Row(*r) for r in records[1:]], guide(root))


def write(root: Path, edit: Callable[[list[Row]], object]) -> list[Row]:
    """Re-read the ledger under the lock, edit it, and move a checked copy into place with the ledger's mode. The lock file is in
    git's common directory, so every worktree of the repository waits for the same lock."""
    with open(root / git(root, "rev-parse", "--git-common-dir") / "progress.lock", "a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        rows = load(root)
        edit(rows)
        path, lines = root / LEDGER, [[r.id, r.title, r.status, r.commit] for r in valid(rows, guide(root))]
        fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".progress.", suffix=".tmp")
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as fh:
            csv.writer(fh, lineterminator="\n").writerows([FIELDS, *lines])
        os.chmod(tmp, path.stat().st_mode & 0o7777)
        os.replace(tmp, path)
    return rows


# ---------------------------------------------------------------- checks 1 to 3, read from a worktree of HEAD

@contextmanager
def worktree(root: Path, head: str) -> Iterator[Path]:
    """A detached worktree of HEAD's id head (PG16), so only committed files exist, with the main checkout's node_modules linked (it sits beside
    git's common directory, so any worktree finds it); refused when a filter could have changed a file in it, or when a file of HEAD
    in it is not HEAD's blob byte for byte (PG7); always removed."""
    modules = (root / git(root, "rev-parse", "--git-common-dir")).parent / "node_modules"
    with tempfile.TemporaryDirectory() as tmp:
        tree = Path(tmp) / "head"
        git(root, "worktree", "add", "--detach", "--quiet", str(tree), head)
        try:
            sound(tree, "--no-walk", head)
            unfiltered(tree)
            exact(tree, head)
            if modules.exists():
                (tree / "node_modules").symlink_to(modules)
            yield tree
        finally:
            git(root, "worktree", "remove", "--force", str(tree))


def history(root: Path, head: str) -> dict[str, list[str]]:
    """Every commit in HEAD's history that changed evidence/ or specs/, newest first, with all the files it changed. -z gives
    every name verbatim: git would quote a name with a non-ASCII byte, a quote, a backslash or a control character; a name that is not
    UTF-8 is read with surrogateescape (PG18). head is HEAD's id, read once (PG16). Every commit and
    tree of the history must hash to its id (PG12), and the flags fix what local config could change: a rename lists both its names,
    the root commit lists its files, no signature check prints a line or runs a program, a submodule's change is listed (PG14)."""
    if git(root, "rev-parse", "--is-shallow-repository") == "true":
        raise Refused("a shallow clone cannot show the history that check 1 needs: run git fetch --unshallow")
    sound(root, head)
    log = git(root, "log", "-z", "--full-history", "--full-diff", "--no-renames", "--root", "--no-show-signature", "--ignore-submodules=none",
              "--format=%x00%H", "--name-only", head, "--", "evidence", "specs")
    return {h: [f for f in files.split("\0") if f] for h, _, files in (b.partition("\0\n") for b in log.strip("\0").split("\0\0"))}


def coded(log: dict[str, list[str]]) -> set[str]:
    """The pockets with a commit that changed one of their own paths and production code or a red log."""
    return {m[1] for files in log.values() if any(f.startswith(CODE) for f in files) for f in files if (m := OWN.match(f))}


def kind(tree: Path, row: Row, pockets: dict[str, str], code_ids: set[str]) -> Kind:
    """D-167. A guide pocket's title comes from the guide in HEAD's tree (pockets is guide(tree), PG17), so neither a ledger edit nor
    an uncommitted guide edit can change its kind; a committed spec that names a test makes a code pocket, so code and spec committed
    apart cannot make a document."""
    if row.id in code_ids:
        return "code"
    if "-B." in row.id or RUN_TITLE.fullmatch(pockets.get(row.id, row.title)):
        return "run"
    return "code" if spec_tests(tree / f"specs/{row.id}/spec.md") else "doc"


def proof(k: Kind, pid: str) -> tuple[str, ...]:
    return {"code": (f"evidence/{pid}/tests/",), "run": (f"evidence/{pid}/",), "doc": (f"specs/{pid}/", f"evidence/{pid}/")}[k]


def whitelisted(command: str, pid: str) -> bool:
    """D-166's whitelist, with the XML destination narrowed to the pocket's own folder."""
    xml = rf"evidence/{re.escape(pid)}/tests/[\w.-]+\.xml"
    return re.fullmatch(rf"(PATH=/opt/node24/bin:\$PATH )?node --test( --test-reporter=(spec|junit)| --test-reporter-destination=(stdout|{xml})"
                        r"| --test-concurrency=\d+| --test-timeout=\d+)*( [\w-][\w.-]*(/[\w-][\w.-]*)*\.test\.mjs)+", command) is not None


def judge(xml: Path) -> Verdict:
    """Node's JUnit XML (D-165, D-191): a test fails only on an assertion; any other failure, a skip or a todo refuses the run."""
    try:
        cases = list(ET.parse(xml).getroot().iter("testcase"))
    except OSError:
        return Rejected("it is missing")
    except ET.ParseError:
        return Rejected("it is not JUnit XML")
    failed = []
    for case in cases:
        name, failure = case.get("name", ""), case.find("failure")
        if case.find("skipped") is not None:
            return Rejected(f"`{name}` was skipped or left to do")
        if failure is not None and not re.search("AssertionError|ERR_ASSERTION", failure.text or ""):
            return Rejected(f"`{name}` failed without an assertion ({failure.get('type')})")
        failed += [name] if failure is not None else []
    if not cases:
        return Rejected("it holds no test case")
    return Failed(failed) if failed else Passed(frozenset(case.get("name", "") for case in cases))


def spec_tests(spec: Path) -> list[str]:
    section = re.search(r"^## Tests\n(.*?)(?=^## |\Z)", text(spec), re.M | re.S)
    items = re.findall(r"^\s*(?:[-*+]|\d+\.) .*", section[1] if section else "", re.M)
    return [name for item in items for name in re.findall(r"`([^`]+)`", item)]


def run_problems(tree: Path, pid: str, rerun: bool = False) -> list[str]:
    """Checks 2 and 3 of the run that run.txt records, or (check 4, rerun) of a fresh run of its command in tree."""
    m = RUN_TXT.fullmatch(text(tree / f"evidence/{pid}/tests/run.txt"))
    if not m or not whitelisted(m[1], pid):
        return [f"check 2: evidence/{pid}/tests/run.txt is not `$ <whitelisted command>`, `started <date> <time> IST`, `exit code: <n>`"]
    command, code = m[1], int(m[2])
    if rerun:
        empty(tree / f"evidence/{pid}/tests")  # a re-run that writes nothing cannot pass on the committed XML
        code = run(command, tree, TIMEOUT)[0]
    found: set[str] = set()
    problems = [f"check 2: the run exited with {code}"] if code else []
    xmls = re.findall(r"--test-reporter-destination=(evidence/\S+\.xml)", command)
    for xml in xmls:
        match judge(tree / xml):
            case Passed(names):
                found |= names
            case Failed(names):
                problems.append(f"check 2: {xml} failed on an assertion: " + ", ".join(f"`{n}`" for n in names))
            case Rejected(why):
                problems.append(f"check 2: {xml} is refused: {why}")
            case verdict:
                assert_never(verdict)
    listed = spec_tests(tree / f"specs/{pid}/spec.md")
    files = test_files(command)
    problems += [] if listed else [f"check 3: specs/{pid}/spec.md names no test"]
    problems += [f"check 3: `{name}` is not a passed test case" for name in listed if name not in found]
    problems += [f"check 3: {f} is not committed" for f in files if not (tree / f).is_file() or not inside(tree, f)]
    return problems + [f"check 3: {f} holds a skip, todo, only or expectFailure marker" for f in files if MARKER.search(text(tree / f))]


def inside(tree: Path, f: str) -> bool:
    """A test file counts only if its path, every link followed, lies inside the tree: a link into node_modules (the main checkout's,
    outside a worktree of HEAD) or out of the repository is not committed code."""
    return (tree / f).resolve().is_relative_to(tree.resolve())


def problems_of(tree: Path, row: Row, k: Kind, log: dict[str, list[str]]) -> list[str]:
    paths = proof(k, row.id)
    if not any(f.startswith(paths) for f in log.get(row.commit, [])):
        return [f"check 1: {row.commit!r} is not the full hash of a commit in HEAD's history that changed {' or '.join(paths)}"]
    phase = row.id.split(".")[0]
    match k:
        case "code":
            return run_problems(tree, row.id)
        case "run":
            linked = f"evidence/{row.id}/" in text(tree / f"reports/{phase}.md") + text(tree / f"gates/{phase}.md")
            return [] if linked and (tree / f"evidence/{row.id}").is_dir() else [
                f"check 2: evidence/{row.id}/ must be committed and named in reports/{phase}.md or gates/{phase}.md"]
        case "doc":
            return []
        case _:
            assert_never(k)


def summarize(root: Path, rows: list[Row], head: str) -> tuple[dict[str, list[str]], list[str], list[str]]:
    """The failing pockets with their problems, the verified ones, and the verified code pockets that check 4 picks from."""
    log, failing, verified, pool = history(root, head), {}, [], []
    code_ids = coded(log)
    with worktree(root, head) as tree:
        pockets = guide(tree)
        for row in (r for r in rows if r.status == "done"):
            k = kind(tree, row, pockets, code_ids)
            if found := problems_of(tree, row, k, log):
                failing[row.id] = found
            else:
                verified.append(row.id)
                pool += [row.id] if k == "code" else []
    return failing, verified, pool


def status_line(done: int, total: int, bp: int, at: datetime) -> str:
    return f"PROGRESS {pct(bp)}%  ({done:,} / {total:,} pockets)   scripts/progress.py at {at:%H:%M} IST"


# ---------------------------------------------------------------- record and check 4

def run(command: str, cwd: Path, timeout: int) -> tuple[int, str]:
    """bash -c with only PATH and a fresh HOME, in its own process group, which is killed whole at the timeout and whenever the run
    ends, so no process outlives it. Its stdin is /dev/null: bash reads its startup files when stdin is a socket."""
    with tempfile.TemporaryDirectory() as home:
        p = subprocess.Popen(["bash", "-c", command], cwd=cwd, env={"PATH": os.environ.get("PATH", ""), "HOME": home},
                             stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True)
        try:
            out = p.communicate(timeout=timeout)[0]
        except subprocess.TimeoutExpired:
            os.killpg(p.pid, signal.SIGKILL)
            return 124, p.communicate()[0].decode("utf-8", "replace")
        finally:
            with suppress(ProcessLookupError):
                os.killpg(p.pid, signal.SIGKILL)
    return p.returncode, out.decode("utf-8", "replace")


def clean(output: str) -> bool:
    """scripts/scan-logs.mjs finds no secret or personal data, in a .txt copy because it reads no .xml file. A scanner that
    fails or cannot start counts as a hit: a command can find node through its PATH prefix where the scanner finds none."""
    with tempfile.NamedTemporaryFile("w", suffix=".txt", encoding="utf-8") as fh:
        fh.write(output)
        fh.flush()
        try:
            return subprocess.run(["node", str(SCANNER), fh.name], capture_output=True, check=False).returncode == 0
        except OSError:
            return False


def recheck(root: Path, pid: str, head: str) -> list[str]:
    with worktree(root, head) as tree:
        return run_problems(tree, pid, rerun=True)


# ---------------------------------------------------------------- commands

def cmd_add(root: Path, a: argparse.Namespace) -> int:
    rows = write(root, lambda rows: rows.append(Row(a.id, one_line(a.title), "todo", "")))
    print(f"added {a.id} ({len(rows):,} pockets in all; the percent can go down)")
    return 0


def cmd_status(root: Path, a: argparse.Namespace) -> int:
    rows = load(root)
    failing, verified, _ = summarize(root, rows, resolved(root))
    bp = len(verified) * 10000 // len(rows)
    if a.json:
        print(json.dumps({"percent": pct(bp), "done": len(verified), "total": len(rows), "failing": failing}, indent=1))
    else:
        print(status_line(len(verified), len(rows), bp, now()), *(f"{p}: {x}" for p, xs in failing.items() for x in xs), sep="\n")
    return 1 if failing else 0


def cmd_mark(root: Path, a: argparse.Namespace) -> int:
    row, commit = find(load(root), a.id), ""
    if a.status == "done":
        head = resolved(root)
        log = history(root, head)
        with worktree(root, head) as tree:
            k = kind(tree, row, guide(tree), coded(log))
            commit = next((h for h, files in log.items() if any(f.startswith(proof(k, row.id)) for f in files)), "")
            found = problems_of(tree, Row(row.id, row.title, "done", commit), k, log)
        if found:
            print(*(f"{row.id}: {p}" for p in found), f"{row.id}: not marked done", sep="\n")
            return 1

    def edit(rows: list[Row]) -> None:
        r = find(rows, a.id)
        r.status, r.commit = a.status, commit or r.commit
    write(root, edit)
    print(f"{a.id}: {a.status}")
    return 0


def cmd_record(root: Path, a: argparse.Namespace) -> int:
    find(load(root), a.id)
    if not whitelisted(a.command, a.id):
        raise Refused("record runs only a command that fully matches the whitelist (D-166), with its XML in its own evidence/<id>/tests/")
    unfiltered(root)
    checked = (".", f":(exclude)evidence/{a.id}/tests")  # every file outside the pocket's own tests folder
    tags = {e[2:]: e[0] for e in git(root, "ls-files", "-v", "-z", "--", *checked).split("\0") if e}
    if git(root, "status", "--porcelain", "--untracked-files=all", "--", *checked) or any(t.islower() or t == "S" for t in tags.values()):
        raise Refused(f"record runs only committed code: commit or remove every change outside evidence/{a.id}/tests/, and clear every "
                      "assume-unchanged or skip-worktree flag, first")
    if any(os.path.relpath((root / f).resolve(), root) not in tags for f in test_files(a.command)):
        raise Refused("record runs only committed test files: each one, every link followed, must be a file git tracks")
    head = resolved(root)  # after the checks above, which compare the main checkout with its HEAD (PG16)
    tests, saved = root / f"evidence/{a.id}/tests", False
    empty(tests)
    try:
        with worktree(root, head) as tree:  # PG5: the run sees only HEAD's files, whatever the index or the working tree say
            empty(tree / f"evidence/{a.id}/tests")
            start = now()
            code, out = run(a.command, tree, TIMEOUT)
            shutil.copytree(tree / f"evidence/{a.id}/tests", tests, dirs_exist_ok=True)
            where = tree.resolve()
        out = unrooted(unrooted(out, where), root)  # the worktree's paths, then the repository's (the main checkout's node_modules)
        for xml in tests.rglob("*.xml"):  # D-NEW-1: no machine name, no absolute path
            xml.write_text(unrooted(unrooted(re.sub(r' hostname="[^"]*"', ' hostname=""', text(xml)), where), root), encoding="utf-8")
        if not clean(out + "".join(text(p) for p in sorted(tests.rglob("*")))):
            print("record refused: the run printed or saved secret-looking or personal data, or the scanner did not run; nothing saved",
                  file=sys.stderr)
            return 4
        (tests / "run.txt").write_text(f"$ {a.command}\nstarted {start:%Y-%m-%d %H:%M} IST\nexit code: {code}\n", encoding="utf-8")
        saved = True
    finally:
        if not saved:  # a hit, a failed scan, an error or a SIGTERM leaves nothing unscanned behind
            empty(tests)
    print(out, end="")
    return code


def previous(root: Path) -> Entry | None:
    """The newest entry's machine comment, which the next update compares against; a damaged one is refused."""
    m = re.search(r"^<!-- progress (.*) -->$", text(root / PROGRESS_MD), re.M)
    if not m:
        return None
    try:
        meta = json.loads(m[1])
        at, bp, total, done = datetime.strptime(meta["at"], "%Y-%m-%dT%H:%M%z"), meta["bp"], meta["total"], meta["done"]
        if not (type(bp) is int and type(total) is int and type(done) is list and all(type(p) is str and ID.fullmatch(p) for p in done)):
            raise ValueError("bp and total must be integers and done a list of ids")
        return Entry(at, bp, total, done)
    except (ValueError, KeyError, TypeError) as e:
        raise Refused(f"{PROGRESS_MD}: the newest progress comment cannot be read ({e!r})") from e


def since(prev: Entry | None, at: datetime, bp: int, done: list[str], total: int) -> str:
    if prev is None:
        return "Pichhle 3 ghante: yeh pehla update hai"
    h, m = divmod(int((at - prev.at).total_seconds()) // 60, 60)
    new, lost = [p for p in done if p not in prev.done], [p for p in prev.done if p not in done]
    line = (f"Pichhle {h} ghante {m} min ({prev.at.astimezone(IST):%H:%M} IST se): {'+' if bp >= prev.bp else '-'}{pct(abs(bp - prev.bp))}% "
            f"({len(new)} pocket{'s' * (len(new) != 1)})")
    line += (": " + ", ".join(new)) * bool(new) + (" · wapas doing: " + ", ".join(lost)) * bool(lost)
    return line + (f" · total badla: {prev.total:,} → {total:,}" if prev.total != total else "")


def refuse_report_link(root: Path) -> None:
    if (root / PROGRESS_MD).is_symlink():
        raise Refused(f"{PROGRESS_MD} is a symbolic link. Use a regular file.")


def cmd_update(root: Path, a: argparse.Namespace) -> int:
    refuse_report_link(root)
    at, prev = now(), previous(root)  # a damaged comment is refused before anything is written
    rows, head = load(root), resolved(root)
    failing, verified, pool = summarize(root, rows, head)
    picked = random.sample(pool, min(3, len(pool)))
    failed = {pid: found for pid in picked if (found := recheck(root, pid, head))}
    back, moved = {r.id: r.commit for r in rows if r.id in failing or r.id in failed}, []

    def move_back(fresh: list[Row]) -> None:  # only rows unchanged since the read: a mark made during the re-check is kept
        refuse_report_link(root)  # A re-check can run for an hour before this lock is acquired.
        for r in fresh:
            if r.status == "done" and back.get(r.id) == r.commit:
                r.status = "doing"
                moved.append(r.id)
    fresh = write(root, move_back)
    still = {r.id for r in fresh if r.status == "done"}  # a pocket marked blocked during the re-check is not counted
    done, total = [p for p in verified if p not in failed and p in still], len(fresh)
    bp, n = len(done) * 10000 // total, len(picked)
    lines = [status_line(len(done), total, bp, at), since(prev, at, bp, done, total),
             f"Abhi chal raha: {one_line(a.now) or 'kuch nahi'}", f"Atka hua: {one_line(a.blocked) or 'kuch nahi'}",
             f"Jaanch: {n} random done pocket{'s' * (n != 1)} dobara test kiye: {n - len(failed)}/{n} pass"
             + (" · wapas doing: " + ", ".join(moved)) * bool(moved), f"Agla: {one_line(a.next) or 'tay nahi'}"]
    meta = json.dumps({"at": at.isoformat(timespec="minutes"), "bp": bp, "total": total, "done": done}, separators=(",", ":"))
    old = re.sub(r"^<!-- progress .* -->\n", "", text(root / PROGRESS_MD) or "# PROGRESS\n\n", flags=re.M)
    head, *rest = re.split(r"^(?=## )", old, maxsplit=1, flags=re.M)
    entry = f"## {at:%Y-%m-%d %H:%M} IST\n<!-- progress {meta} -->\n```text\n" + "\n".join(lines) + "\n```\n"
    replaced(root / PROGRESS_MD, head + entry + "".join("\n" + r for r in rest))
    print(*lines, *(f"{p}: {x}" for p, xs in failing.items() for x in xs), *(f"{p}: re-check: {x}" for p, xs in failed.items() for x in xs), sep="\n")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(prog="scripts/progress.py", description="The owner's honest percent, with checks 1 to 4.")
    ap.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1], help="the repository (the tests use fixtures)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("add")
    p.add_argument("id")
    p.add_argument("--title", required=True)
    sub.add_parser("status").add_argument("--json", action="store_true")
    p = sub.add_parser("mark")
    p.add_argument("id")
    p.add_argument("status", choices=STATUSES)
    p = sub.add_parser("record", usage="scripts/progress.py record <id> -- <command>")
    p.add_argument("id")
    p.add_argument("command")
    p = sub.add_parser("update")
    for option in ("--now", "--blocked", "--next"):
        p.add_argument(option, default="")
    commands: dict[str, Callable[[Path, argparse.Namespace], int]] = {
        "add": cmd_add, "status": cmd_status, "mark": cmd_mark, "record": cmd_record, "update": cmd_update}
    a = ap.parse_args()
    os.umask(0o022)  # PG14: git checks out and the run writes with the usual modes, whatever the caller's umask (an executable stays one)
    if isinstance(sys.stderr, io.TextIOWrapper):  # PG18: a refusal writes a name that is not UTF-8 as its bytes; stdout prints no name (T075)
        sys.stderr.reconfigure(errors="surrogateescape")
    signal.signal(signal.SIGTERM, lambda sig, _frame: sys.exit(128 + sig))  # the finally blocks kill the run and remove its worktree
    try:
        # T076: every argument but --root, a Path, must be UTF-8: the ledger and PROGRESS.md are, and a write of anything else fails
        if bad := [k for k, v in vars(a).items() if isinstance(v, str) and SURROGATE.search(v)]:
            raise Refused(f"{', '.join(bad)}: not UTF-8 text, which the ledger and {PROGRESS_MD} hold; nothing was written")
        code = commands[a.cmd](a.root.resolve(), a)
    except subprocess.CalledProcessError as e:  # git's own reason too, such as a hash it found wrong
        print(f"progress: refused: {e} git: {one_line(e.stderr.decode(errors='surrogateescape'))}", file=sys.stderr)
        return 2
    except (Refused, OSError) as e:
        print(f"progress: refused: {e}", file=sys.stderr)
        return 2
    return code


if __name__ == "__main__":
    sys.exit(main())
