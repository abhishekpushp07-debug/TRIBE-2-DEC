"""Solve what a program can solve when two works meet in the same lines (a merge that stopped); D-247.

meet.py     writes and stages: generated files (either side, the next step makes them anew), lists with one entry a line
            (both entries stay), tables (.csv, by whole rows), the sentences of the errors (by key), the checksum list
            (by component), the protected tables of the database lint and the imports of code (by name), and what two
            works add at one place of a program's start file.
            The factory's own tools stay as the base has them.
            Prints the files that a head must solve; exit 3 when there are any.
meet.py base    the same, where a machine's branch is merged into the base and not the base into a branch
"""

import json
import re
import subprocess
import sys
import tempfile
import textwrap
from collections.abc import Callable
from functools import partial
from pathlib import Path

MADE = re.compile(
    r"/(openapi\.json|client\.gen\.ts|problems\.xml|ProblemText\.kt)$"
    r"|/src/kotlin/(Api|Types|ProblemCode|IdempotencyKey)\.kt$"
)
LISTS = re.compile(
    r"^(packages/(policy|validators)/src/index\.ts|\.do/app\.yaml"
    r"|apps/api/src/drama/[^/]+/index\.ts)$"
)
STARTS = re.compile(r"^apps/(api/src/main|worker/src/(main|ops))\.ts$")
TOOLS = re.compile(r"^plan/factory/[^/]+\.(sh|py|md|txt)$")
HUNK = re.compile(
    r"^<{7} ours\n(.*?)^\|{7} base\n(.*?)^={7}\n(.*?)^>{7} theirs\n", re.DOTALL | re.MULTILINE
)
NAMED = re.compile(r'^(import (?:type )?)\{ ([^{}]+) \} from ("[^"]+";?)$')
GUARDED = re.compile(r"(?<=const REQUIRED = Object\.freeze\(\[\n).*?(?=\]\);\n)", re.DOTALL)
COMPONENT = re.compile(r"      (<component [^>]+>).*?</component>\n", re.DOTALL)

Three = tuple[str, str, str]


def version(side: int, file: str) -> str | None:
    """Read a text that meets: 1 as it was, 2 ours, 3 theirs; None where that side has none."""
    done = subprocess.run(
        ["/usr/bin/git", "cat-file", "--batch"],
        input=f":{side}:{file}\n".encode(),
        capture_output=True,
        check=True,
    )
    head, _, text = done.stdout.partition(b"\n")
    return None if head.endswith(b" missing") else text[:-1].decode()


def stage(file: str) -> bool:
    """Tell git that a file is solved, or that it is gone."""
    done = subprocess.run(
        ["/usr/bin/git", "add", "--pathspec-from-file=-"], input=file, text=True, check=False
    )
    return done.returncode == 0


def both(was: list[str], ours: list[str], theirs: list[str]) -> list[str]:
    """Keep what a side added, and drop what a side dropped."""
    kept = [name for name in ours if name in theirs or name not in was]
    return kept + [name for name in theirs if name not in was and name not in kept]


def rows(three: Three) -> str:
    """Keep every row that a side added, and drop every row that a side dropped."""
    base, ours, theirs = (text.splitlines() for text in three)
    return "\n".join(both(base, ours, theirs)) + "\n"


def merged(three: Three, *, union: bool) -> str:
    """Let git join three texts; where they meet both sides stay, or the place is marked."""
    with tempfile.TemporaryDirectory() as folder:
        for name, text in zip(("base", "ours", "theirs"), three, strict=True):
            (Path(folder) / name).write_text(text)
        if union:
            done = subprocess.run(
                ["/usr/bin/git", "merge-file", "-p", "--union", "ours", "base", "theirs"],
                cwd=folder,
                capture_output=True,
                text=True,
                check=False,
            )
        else:
            done = subprocess.run(
                ["/usr/bin/git", "merge-file", "-p", "--diff3", "ours", "base", "theirs"],
                cwd=folder,
                capture_output=True,
                text=True,
                check=False,
            )
        return done.stdout


def lines(three: Three) -> str:
    """Keep the lines of both sides where they meet."""
    return merged(three, union=True)


def guarded(three: Three) -> str:
    """Join the protected tables by name, in order, and the rest of the database lint by lines."""
    base, ours, theirs = (re.findall(r'"[\w.]+"', "".join(GUARDED.findall(t))) for t in three)
    tables = ", ".join(sorted(set(both(base, ours, theirs)))) + ","
    listed = "".join(f"  {line}\n" for line in textwrap.wrap(tables, 118))
    was, one, other = (GUARDED.sub("", t, count=1) for t in three)
    return GUARDED.sub(lambda _: listed, lines((was, one, other)), count=1)


def names(text: str) -> dict[str, list[str]]:
    """Read import lines: what is taken from each module; a line of another form is a key alone."""
    found: dict[str, list[str]] = {}
    for line in text.splitlines():
        taken = NAMED.match(line)
        if taken is None:
            found[line] = []
        else:
            found.setdefault(f"{taken[1]}{{}} from {taken[3]}", []).extend(taken[2].split(", "))
    return found


def imports(three: Three) -> str:
    """Join import lines by module and name."""
    base, ours, theirs = (names(text) for text in three)
    joined = ""
    for key in both(list(base), list(ours), list(theirs)):
        taken = both(base.get(key, []), ours.get(key, []), theirs.get(key, []))
        if taken or "{}" not in key:
            joined += key.replace("{}", "{ " + ", ".join(taken) + " }") + "\n"
    return joined


def code(three: Three, *, start: bool = False) -> str:
    """Join code where only imports meet, or in a start file where both sides only add lines."""
    text = merged(three, union=False)
    left = False

    def join(hunk: re.Match[str]) -> str:
        nonlocal left
        ours, base, theirs = hunk.groups()
        every = [line for side in (ours, base, theirs) for line in side.splitlines()]
        if all(line.startswith("import ") for line in every):
            return imports((base, ours, theirs))
        if start and not base:
            return ours + "".join(
                line for line in theirs.splitlines(keepends=True) if line not in ours
            )
        left = True
        return hunk[0]

    made = HUNK.sub(join, text)
    return "" if left else made


def sentences(three: Three) -> str:
    """Join by key; the same key with two new sentences is for a head."""
    base, ours, theirs = (json.loads(text) for text in three)
    changed = {key: said for key, said in theirs.items() if base.get(key) != said}
    if any(key in ours and ours[key] not in (base.get(key), changed[key]) for key in changed):
        return ""
    return json.dumps(ours | changed, ensure_ascii=False, indent=2) + "\n"


def checksums(three: Three) -> str:
    """Take in every component that only the other side has."""
    _, ours, theirs = three
    have = {found[1] for found in COMPONENT.finditer(ours)}
    new = [found[0] for found in COMPONENT.finditer(theirs) if found[1] not in have]
    return ours.replace("   </components>", "".join(new) + "   </components>")


def way(file: str) -> Callable[[Three], str] | None:
    """Say how a file of this name is joined; nothing when only a head can."""
    ways: list[tuple[bool, Callable[[Three], str]]] = [
        (file.endswith(".csv"), rows),
        (file.endswith("/words/problems.json"), sentences),
        (file.endswith("/verification-metadata.xml"), checksums),
        (file == "db/lint.mjs", guarded),
        (LISTS.search(file) is not None, lines),
        (STARTS.search(file) is not None, partial(code, start=True)),
        (file.endswith((".ts", ".mjs", ".kt")), code),
    ]
    return next((how for fits, how in ways if fits), None)


def solve(file: str, base: int) -> bool:
    """Join one file and stage it; False when a head is needed. The base is side 2 or side 3."""
    if MADE.search(file) or TOOLS.search(file):
        kept = version(base if TOOLS.search(file) else 2, file)
        if kept is None:
            Path(file).unlink(missing_ok=True)
        else:
            Path(file).write_text(kept)
        return stage(file)
    how = way(file)
    if how is None:
        return False
    was, ours, theirs = (version(side, file) for side in (1, 2, 3))
    text = "" if ours is None or theirs is None else how((was or "{}", ours, theirs))
    if not text:
        return False
    Path(file).write_text(text)
    return stage(file)


def main() -> int:
    """Go through the files that meet."""
    met = subprocess.run(
        ["/usr/bin/git", "diff", "--name-only", "--diff-filter=U"],
        capture_output=True,
        text=True,
        check=True,
    ).stdout.splitlines()
    base = 2 if sys.argv[1:] == ["base"] else 3
    left = [file for file in met if not solve(file, base)]
    print(*left, sep="\n" if left else "", end="\n" if left else "")
    return 3 if left else 0


if __name__ == "__main__":
    sys.exit(main())
