"""Solve what a program can solve when two works meet in the same lines (a merge that stopped); D-247.

meet.py     writes and stages: generated files (either side, the next step makes them anew), lists with one entry a line
            (both entries stay), tables (.csv, by whole rows), the sentences of the errors (by key), the checksum list
            (by component). Prints the files that a head must solve; exit 3 when there are any.
"""

import json
import re
import shutil
import subprocess
import sys
import tempfile
from collections.abc import Callable
from pathlib import Path

MADE = re.compile(
    r"/(openapi\.json|client\.gen\.ts|problems\.xml|ProblemText\.kt)$"
    r"|/src/kotlin/(Api|Types|ProblemCode|IdempotencyKey)\.kt$"
)
LISTS = re.compile(
    r"^(db/lint\.mjs|packages/(policy|validators)/src/index\.ts|\.do/app\.yaml"
    r"|apps/api/src/drama/[^/]+/index\.ts)$"
)
GIT = shutil.which("git") or "/usr/bin/git"
COMPONENT = re.compile(r"      (<component [^>]+>).*?</component>\n", re.DOTALL)

Three = tuple[str, str, str]


def git(*args: str) -> tuple[int, str]:
    """Run git and give its exit code and output."""
    done = subprocess.run([GIT, *args], capture_output=True, text=True, check=False)  # noqa: S603
    return done.returncode, done.stdout


def rows(three: Three) -> str:
    """Keep every row that a side added, and drop every row that a side dropped."""
    base, ours, theirs = (text.splitlines() for text in three)
    kept = [row for row in ours if row in theirs or row not in base]
    return "\n".join([*kept, *(r for r in theirs if r not in base and r not in kept)]) + "\n"


def lines(three: Three) -> str:
    """Keep the lines of both sides where they meet."""
    with tempfile.TemporaryDirectory() as folder:
        files = [Path(folder) / name for name in ("base", "ours", "theirs")]
        for file, text in zip(files, three, strict=True):
            file.write_text(text)
        base, ours, theirs = map(str, files)
        return git("merge-file", "-p", "--union", ours, base, theirs)[1]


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
        (LISTS.search(file) is not None, lines),
    ]
    return next((how for fits, how in ways if fits), None)


def solve(file: str) -> bool:
    """Join one file and stage it; False when a head is needed."""
    if MADE.search(file):
        if git("checkout", "-q", "--ours", "--", file)[0]:
            return git("rm", "-q", "-f", "--", file)[0] == 0
        return git("add", "--", file)[0] == 0
    (_, base), (ours_code, ours), (theirs_code, theirs) = (
        git("show", f":{side}:{file}") for side in (1, 2, 3)
    )
    how = way(file)
    text = "" if how is None or ours_code or theirs_code else how((base or "{}", ours, theirs))
    if not text:
        return False
    Path(file).write_text(text)
    return git("add", "--", file)[0] == 0


def main() -> int:
    """Go through the files that meet."""
    met = git("diff", "--name-only", "--diff-filter=U")[1].splitlines()
    left = [file for file in met if not solve(file)]
    print(*left, sep="\n" if left else "", end="\n" if left else "")
    return 3 if left else 0


if __name__ == "__main__":
    sys.exit(main())
