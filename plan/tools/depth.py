#!/usr/bin/env python3
"""The depth plan: 180 parameters, their checks (100 points each) and the 2,525 pockets that make them true.

check                    every rule of the plan holds; exit 1 with the list of faults when one does not
score                    points per parameter from the pockets marked done, and how far each is from 90
unit VD-112 [VD-113 …]   the builder's sheet: the pockets of these parents and the checks behind them
done VD-112.01 … --commit <sha>   marks pockets done; the commit must exist
"""
import csv, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
DIR = ROOT / "plan" / "depth"
MARK, TOTAL = 90, 2525


def read(name):
    with open(DIR / name, newline="") as f:
        return list(csv.DictReader(f))


def load():
    return read("parameters.csv"), read("checks.csv"), read("pockets.csv")


def circle(pockets):
    """The first circle in `needs`, or None. A parent id stands for all its pockets."""
    children = {}
    for p in pockets:
        children.setdefault(p["id"][:6], []).append(p["id"])
    needs = {p["id"]: [c for n in p["needs"].split() for c in (children.get(n, []) if len(n) == 6 else [n])] for p in pockets}
    state = {}
    for start in needs:
        stack = [(start, iter(needs[start]))]
        if state.get(start):
            continue
        state[start] = "open"
        while stack:
            node, rest = stack[-1]
            following = next(rest, None)
            if following is None:
                state[node] = "closed"
                stack.pop()
            elif state.get(following) == "open":
                return f"{node} -> {following}"
            elif not state.get(following) and following in needs:
                state[following] = "open"
                stack.append((following, iter(needs[following])))
    return None


def faults(params, checks, pockets):
    out = []
    ids, known = [p["id"] for p in pockets], {c["id"] for c in checks}
    if len(params) != 180:
        out.append(f"{len(params)} parameters, not 180")
    if len(ids) != TOTAL or len(set(ids)) != TOTAL:
        out.append(f"{len(ids)} pockets, {len(set(ids))} different ids, not {TOTAL}")
    for p in params:
        points = sum(int(c["points"]) for c in checks if c["parameter"] == p["no"])
        if points != 100:
            out.append(f"parameter {p['no']}: {points} points, not 100")
    used = {c for p in pockets for c in p["checks"].split()}
    out += [f"check {c} has no pocket" for c in sorted(known - used)]
    out += [f"{p['id']} names the unknown check {c}" for p in pockets for c in p["checks"].split() if c not in known]
    everything = set(ids) | {i[:6] for i in ids}
    out += [f"{p['id']} needs the unknown {n}" for p in pockets for n in p["needs"].split() if n not in everything]
    out += [f"{p['id']} is {p['status']!r}; todo, or done with a commit" for p in pockets
            if not (p["status"] == "todo" and not p["commit"] or p["status"] == "done" and p["commit"])]
    loop = circle(pockets)
    return out + ([f"circle in needs: {loop}"] if loop else [])


def scores(params, checks, pockets):
    left = {}
    for p in pockets:
        for c in p["checks"].split():
            left[c] = left.get(c, 0) + (p["status"] != "done")
    return {p["no"]: sum(int(c["points"]) for c in checks if c["parameter"] == p["no"] and left.get(c["id"]) == 0) for p in params}


def main(args):
    if not args or args[0] not in ("check", "score", "unit", "done"):
        print(__doc__)
        return 2
    params, checks, pockets = load()
    if args[0] == "check":
        bad = faults(params, checks, pockets)
        print("\n".join(bad[:50]) if bad else f"depth plan ok: {len(params)} parameters, {len(checks)} checks, {len(pockets)} pockets")
        return 1 if bad else 0
    if args[0] == "score":
        now, done = scores(params, checks, pockets), sum(p["status"] == "done" for p in pockets)
        for p in params:
            print(f"{p['no']} {now[p['no']]:3} {p['parameter']}")
        print(f"{done} of {len(pockets)} pockets done; mean {sum(now.values()) / len(now):.1f}; {sum(v >= MARK for v in now.values())} of {len(now)} at {MARK} or more")
    if args[0] == "unit":
        by = {c["id"]: c for c in checks}
        mine = [p for p in pockets if p["id"][:6] in args[1:]]
        for p in mine:
            print(f"{p['id']} [{p['risk']}{', done' if p['status'] == 'done' else ''}] {p['what']}\n    proof: {p['proof']}\n    where: {p['where']}; needs: {p['needs'] or '-'}; reuses: {p['reuses'] or '-'}; checks: {p['checks'] or '-'}")
        print("\nChecks behind them:")
        for c in sorted({c for p in mine for c in p["checks"].split()}):
            print(f"{c} ({by[c]['points']} points, {by[c]['reach']}) {by[c]['true_when']} | measured: {by[c]['measured']}")
    if args[0] == "done":
        ids, commit = args[1:args.index("--commit")], args[args.index("--commit") + 1]
        subprocess.run(["git", "cat-file", "-e", commit + "^{commit}"], cwd=ROOT, check=True)
        missing = set(ids) - {p["id"] for p in pockets}
        if missing:
            sys.exit(f"unknown pockets: {' '.join(sorted(missing))}")
        for p in pockets:
            if p["id"] in ids:
                p.update(status="done", commit=commit)
        with open(DIR / "pockets.csv", "w", newline="") as f:
            w = csv.DictWriter(f, pockets[0].keys(), lineterminator="\n")
            w.writeheader()
            w.writerows(pockets)
        print(f"{len(ids)} pockets marked done")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
