"""The depth plan: 180 parameters, their checks (100 points each) and the 2,525 pockets that make them true.

check                             every rule of the plan holds; exit 1 with the faults when one does not
score                             points per parameter from the pockets marked done
unit VD-112 [VD-113 ...]          the builder's sheet: the pockets of these parents and their checks
done VD-112.01 ... --commit SHA   marks pockets done; a full commit id of this branch
"""

import csv
import subprocess
import sys
from collections.abc import Iterator
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / "plan" / "depth"
MARK, TOTAL, PARAMETERS, POINTS, PARENT = 90, 2525, 180, 100, 6

Row = dict[str, str]


def read(name: str) -> list[Row]:
    """Read one table of the plan."""
    with (DIR / name).open(newline="") as f:
        return list(csv.DictReader(f))


def circle(pockets: list[Row]) -> str | None:
    """Find the first circle in `needs`; a parent id stands for all its pockets."""
    children: dict[str, list[str]] = {}
    for p in pockets:
        children.setdefault(p["id"][:PARENT], []).append(p["id"])
    needs = {
        p["id"]: [
            c
            for n in p["needs"].split()
            for c in (children.get(n, []) if len(n) == PARENT else [n])
        ]
        for p in pockets
    }
    state: dict[str, str] = {}
    for start, first in needs.items():
        if start in state:
            continue
        state[start] = "open"
        stack: list[tuple[str, Iterator[str]]] = [(start, iter(first))]
        while stack:
            node, rest = stack[-1]
            following = next(rest, None)
            if following is None:
                state[node] = "closed"
                stack.pop()
            elif state.get(following) == "open":
                return f"{node} -> {following}"
            elif following not in state and following in needs:
                state[following] = "open"
                stack.append((following, iter(needs[following])))
    return None


def faults(params: list[Row], checks: list[Row], pockets: list[Row]) -> list[str]:
    """List everything that breaks a rule of the plan."""
    out: list[str] = []
    ids, known = [p["id"] for p in pockets], {c["id"] for c in checks}
    if len(params) != PARAMETERS:
        out.append(f"{len(params)} parameters, not {PARAMETERS}")
    if len(ids) != TOTAL or len(set(ids)) != TOTAL:
        out.append(f"{len(ids)} pockets, {len(set(ids))} different ids, not {TOTAL}")
    for p in params:
        points = sum(int(c["points"]) for c in checks if c["parameter"] == p["no"])
        if points != POINTS:
            out.append(f"parameter {p['no']}: {points} points, not {POINTS}")
    used = {c for p in pockets for c in p["checks"].split()}
    out += [f"check {c} has no pocket" for c in sorted(known - used)]
    everything = set(ids) | {i[:PARENT] for i in ids}
    for p in pockets:
        out += [
            f"{p['id']} names the unknown check {c}" for c in p["checks"].split() if c not in known
        ]
        out += [
            f"{p['id']} needs the unknown {n}" for n in p["needs"].split() if n not in everything
        ]
        if (p["status"], bool(p["commit"])) not in {("todo", False), ("done", True)}:
            out.append(f"{p['id']} is {p['status']!r}; todo, or done with a commit")
    loop = circle(pockets)
    return [*out, f"circle in needs: {loop}"] if loop else out


def show_score(params: list[Row], checks: list[Row], pockets: list[Row]) -> None:
    """Add up the points of every check whose pockets are all done."""
    done_in: dict[str, list[bool]] = {}
    for p in pockets:
        for c in p["checks"].split():
            done_in.setdefault(c, []).append(p["status"] == "done")
    now = dict.fromkeys((p["no"] for p in params), 0)
    for check in checks:
        if all(done_in.get(check["id"], [False])):
            now[check["parameter"]] += int(check["points"])
    for p in params:
        print(f"{p['no']} {now[p['no']]:3} {p['parameter']}")
    done = sum(p["status"] == "done" for p in pockets)
    high = sum(v >= MARK for v in now.values())
    print(
        f"{done} of {len(pockets)} pockets done; mean {sum(now.values()) / len(now):.1f}", end="; "
    )
    print(f"{high} of {len(now)} at {MARK} or more")


def show_unit(parents: list[str], checks: list[Row], pockets: list[Row]) -> None:
    """Print the builder's sheet of these parents."""
    mine = [p for p in pockets if p["id"][:PARENT] in parents]
    for p in mine:
        print(f"{p['id']} [{p['risk']}{', done' if p['status'] == 'done' else ''}] {p['what']}")
        print(f"    proof: {p['proof']}")
        print(
            f"    where: {p['where']}; needs: {p['needs'] or '-'}; reuses: {p['reuses'] or '-'}",
            end="; ",
        )
        print(f"checks: {p['checks'] or '-'}")
    wanted = {c for p in mine for c in p["checks"].split()}
    print("\nChecks behind them:")
    for c in checks:
        if c["id"] in wanted:
            print(
                f"{c['id']} ({c['points']} points, {c['reach']}) {c['true_when']} | measured: {c['measured']}"
            )


def mark_done(ids: list[str], commit: str, pockets: list[Row]) -> None:
    """Write `done` and the commit beside these pockets."""
    known = subprocess.run(
        ["/usr/bin/git", "rev-list", "HEAD"], cwd=ROOT, check=True, capture_output=True, text=True
    )
    if commit not in known.stdout.split():
        sys.exit(f"{commit} is no full commit id on this branch")
    missing = set(ids) - {p["id"] for p in pockets}
    if missing:
        sys.exit(f"unknown pockets: {' '.join(sorted(missing))}")
    for p in pockets:
        if p["id"] in ids:
            p.update(status="done", commit=commit)
    with (DIR / "pockets.csv").open("w", newline="") as f:
        w = csv.DictWriter(f, list(pockets[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(pockets)
    print(f"{len(ids)} pockets marked done")


def main(args: list[str]) -> int:
    """Run one command; see the top of the file."""
    params, checks, pockets = read("parameters.csv"), read("checks.csv"), read("pockets.csv")
    match args:
        case ["check"]:
            bad = faults(params, checks, pockets)
            sizes = f"{len(params)} parameters, {len(checks)} checks, {len(pockets)} pockets"
            print("\n".join(bad[:50]) if bad else f"depth plan ok: {sizes}")
            return 1 if bad else 0
        case ["score"]:
            show_score(params, checks, pockets)
        case ["unit", *parents] if parents:
            show_unit(parents, checks, pockets)
        case ["done", *ids, "--commit", commit] if ids:
            mark_done(ids, commit, pockets)
        case _:
            print(__doc__)
            return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
