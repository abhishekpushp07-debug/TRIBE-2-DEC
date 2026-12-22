"""The seats of the factory (D-246): which builder builds what, from plan/factory/units.csv.

args MACHINE [SEAT ...] what plan/factory/lane.txt takes as its arguments, as JSON: all seats or these
seats MACHINE           the names of its seats, one in a line (e1a)
pockets SEAT ...        the pocket ids of these seats that are still open
brief SEAT              what the builder of this seat must know besides the contract
check                   every open pocket has exactly one seat; exit 1 with the faults
"""

import csv
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEPTH = HERE.parent / "depth"
FIRST, EACH = 100, 2

Row = dict[str, str]


def table(path: Path) -> list[Row]:
    """Read one table."""
    with path.open(newline="") as f:
        return list(csv.DictReader(f))


def whole() -> set[str]:
    """List the pockets that are counted, or that a lane shows with nothing left open."""
    done = {p["id"] for p in table(DEPTH / "pockets.csv") if p["status"] == "done"}
    told: dict[str, bool] = {}
    for file in sorted((DEPTH / "proofs").glob("*.csv")):
        for row in table(file):
            told[row["id"]] = told.get(row["id"], True) and bool(row["test"]) and not row["open"]
    return done | {pocket for pocket, closed in told.items() if closed}


def called(seat: Row) -> str:
    """Name a seat the way its branch, worktree and folders are named: e1a."""
    return (seat["machine"] + seat["seat"]).lower()


def pockets(seat: Row) -> list[str]:
    """List the open pockets of a seat: those for the app by `phone`, all others by `parents`."""
    closed = whole()
    return [
        p["id"]
        for p in table(DEPTH / "pockets.csv")
        if p["id"] not in closed
        and {p["id"][3:], p["id"][3:6]}
        & set(seat["phone" if "apps/android" in p["where"] else "parents"].split())
    ]


def brief(number: int, seat: Row) -> str:
    """Say what the builder of this seat needs besides the contract."""
    first = FIRST + EACH * number
    name = called(seat)
    return "\n".join(
        [
            f"Unit {seat['unit']} (seat {name}).",
            f"Your sheet: python3 plan/tools/depth.py unit $(python3 plan/factory/units.py pockets {name})",
            f"Your proofs file: plan/depth/proofs/{seat['unit']}.csv. Your migrations: {first:04} to {first + EACH - 1:04}.",
            seat["about"],
        ]
    )


def faults(seats: list[Row]) -> list[str]:
    """List the open pockets with no seat or with two, and the names used twice."""
    owner: dict[str, list[str]] = {}
    for seat in seats:
        for pocket in pockets(seat):
            owner.setdefault(pocket, []).append(called(seat))
    out = [
        f"{pocket} has two seats: {' '.join(names)}"
        for pocket, names in owner.items()
        if len(names) > 1
    ]
    closed = whole()
    free = [
        p["id"]
        for p in table(DEPTH / "pockets.csv")
        if p["id"] not in closed and p["id"] not in owner
    ]
    parents = sorted({pocket[:6] for pocket in free})
    out += [f"{len(free)} open pockets have no seat, of {' '.join(parents)}"] if free else []
    units = [seat["unit"] for seat in seats]
    return out + [
        f"the name {name} is used twice"
        for name in sorted({u for u in units if units.count(u) > 1})
    ]


def main(args: list[str]) -> int:
    """Run one command; see the top of the file."""
    seats = table(HERE / "units.csv")
    match args:
        case ["args", machine, *only]:
            work = [
                {"seat": called(s), "unit": s["unit"], "read": s["read"]}
                for s in seats
                if s["machine"] == machine and (not only or called(s) in only)
            ]
            print(json.dumps({"machine": machine, "root": str(HERE.parents[2]), "seats": work}))
        case ["seats", machine]:
            print(*(called(s) for s in seats if s["machine"] == machine), sep="\n")
        case ["pockets", *names]:
            print(*(id for seat in seats if called(seat) in names for id in pockets(seat)))
        case ["brief", name]:
            for number, seat in enumerate(seats):
                if called(seat) == name:
                    print(brief(number, seat))
        case ["check"]:
            found = faults(seats)
            print(*(found or [f"units: ok, {len(seats)} seats"]), sep="\n")
            return int(bool(found))
        case _:
            print(__doc__)
            return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
