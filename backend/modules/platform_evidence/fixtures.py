"""Deterministic synthetic fixtures: 3 campuses (one similar-name trap), 12 Tribes, 13 role-labelled actors.

    cd /app/backend
    python -m modules.platform_evidence.fixtures --seed 42            # prints version, seed and SHA-256
    python -m modules.platform_evidence.fixtures --seed 42 --out f.json

Same seed -> byte-identical canonical JSON -> same SHA-256. Values are content-neutral markers only:
no real names, emails, phone numbers, domains or ID numbers.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import random
import sys
from pathlib import Path

FIXTURE_VERSION = "fx-1"

# Actor matrix, PB p.18 (04-pocket-method.md §7), in order.
ROLES = (
    ("PUBLIC_GUEST", "Public guest"),
    ("SAME_CAMPUS_MEMBER", "Same-campus active member"),
    ("OTHER_CAMPUS_MEMBER", "Verified member of another campus"),
    ("SAME_TRIBE_OTHER_CAMPUS", "Same Tribe, other campus"),
    ("ORDINARY_CONTACT", "Ordinary contact"),
    ("BLOCKED_ACTOR", "Blocked actor"),
    ("MODERATOR", "Moderator"),
    ("STEWARD", "Steward"),
    ("ELIGIBLE_ADULT", "Eligible adult (dating)"),
    ("UNKNOWN_AGE", "Unknown age"),
    ("RESTRICTED_MARKET", "Restricted market"),
    ("EXPIRED_ELIGIBILITY", "Expired eligibility"),
    ("OLD_CLIENT", "Old client"),
)

# Neutral vocabulary for display names (directions and Greek letters; no real places or people).
_QUALIFIERS = ("North", "South", "East", "West", "Central", "Upper", "Lower", "Inner", "Outer")
_CORES = ("Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Theta", "Kappa", "Sigma")

TRIBE_IDS = tuple(f"TRIBE_{i:02d}" for i in range(1, 13))
CAMPUS_A, CAMPUS_B, CAMPUS_TRAP = "CAMPUS_A", "CAMPUS_B", "CAMPUS_A_TRAP"


def _campus(cid: str, core: str, qualifier: str, tribe: str, rng: random.Random) -> dict:
    return {
        "id": cid,
        "display_name": f"Synthetic {core} {qualifier} College",
        "aliases": [f"{cid}_ALIAS_001", f"{cid}_ALIAS_002"],
        "domain_marker": f"{cid}_DOMAIN_001",
        "tribe_id": tribe,
        "fixture_uid": f"{rng.getrandbits(48):012x}",
    }


def _actor(n: int, role: str, label: str, rng: random.Random, **attrs) -> dict:
    base = {
        "id": f"ACTOR_{n:02d}",
        "role": role,
        "role_label": label,
        "handle": f"ACTOR_{n:02d}_{role}",
        "home_campus_id": None,
        "membership": "none",
        "age_state": "unknown",
        "market": "open",
        "client": "current",
        "relations": {},
        "fixture_uid": f"{rng.getrandbits(48):012x}",
    }
    base.update(attrs)
    return base


def generate(seed: int) -> dict:
    rng = random.Random(seed)
    core_a, core_b = rng.sample(_CORES, 2)
    q_a, q_trap, q_b = rng.sample(_QUALIFIERS, 3)
    tribe_a, tribe_b = rng.sample(TRIBE_IDS, 2)
    campuses = [
        _campus(CAMPUS_A, core_a, q_a, tribe_a, rng),
        _campus(CAMPUS_B, core_b, q_b, tribe_b, rng),
        # Similar-name trap: same words as CAMPUS_A except one, and the same Tribe (a different campus).
        _campus(CAMPUS_TRAP, core_a, q_trap, tribe_a, rng),
    ]
    tribes = [{"id": t, "label": f"Tribe {t[-2:]}", "marker": f"{t}_MARKER_001",
               "campus_ids": [c["id"] for c in campuses if c["tribe_id"] == t]} for t in TRIBE_IDS]
    verified_a = {"home_campus_id": CAMPUS_A, "membership": "verified", "age_state": "adult"}
    spec = {
        "PUBLIC_GUEST": {},
        "SAME_CAMPUS_MEMBER": verified_a,
        "OTHER_CAMPUS_MEMBER": {"home_campus_id": CAMPUS_B, "membership": "verified", "age_state": "adult"},
        "SAME_TRIBE_OTHER_CAMPUS": {"home_campus_id": CAMPUS_TRAP, "membership": "verified", "age_state": "adult"},
        "ORDINARY_CONTACT": {**verified_a, "relations": {"contact_of": ["ACTOR_02"]}},
        "BLOCKED_ACTOR": {**verified_a, "relations": {"blocked_by": ["ACTOR_02"]}},
        "MODERATOR": {**verified_a, "staff_scope": {"kind": "campus", "id": CAMPUS_A}},
        "STEWARD": {**verified_a, "staff_scope": {"kind": "tribe", "id": tribe_a}},
        "ELIGIBLE_ADULT": {**verified_a, "dating_eligibility": "eligible"},
        "UNKNOWN_AGE": {**verified_a, "age_state": "unknown", "dating_eligibility": "unknown"},
        "RESTRICTED_MARKET": {**verified_a, "market": "restricted"},
        "EXPIRED_ELIGIBILITY": {**verified_a, "membership": "expired", "dating_eligibility": "expired"},
        "OLD_CLIENT": {**verified_a, "client": "previous_major"},
    }
    actors = [_actor(i, role, label, rng, **spec[role]) for i, (role, label) in enumerate(ROLES, start=1)]
    return {"fixture_version": FIXTURE_VERSION, "seed": seed, "campuses": campuses, "tribes": tribes,
            "actors": actors}


def canonical(fx: dict) -> bytes:
    return (json.dumps(fx, sort_keys=True, separators=(",", ":"), ensure_ascii=True) + "\n").encode()


def fixture_hash(fx: dict) -> str:
    return hashlib.sha256(canonical(fx)).hexdigest()


def validate(fx: dict) -> list[str]:
    """Return a list of problems (empty = valid). Used by the harness and tests."""
    errs = []
    ids = [c["id"] for c in fx["campuses"]]
    if ids != [CAMPUS_A, CAMPUS_B, CAMPUS_TRAP]:
        errs.append(f"campus ids {ids}")
    by = {c["id"]: c for c in fx["campuses"]}
    a, trap = by.get(CAMPUS_A, {}).get("display_name", "").split(), by.get(CAMPUS_TRAP, {}).get("display_name", "").split()
    if len(a) != len(trap) or sum(x != y for x, y in zip(a, trap)) != 1:
        errs.append("trap campus name does not differ from CAMPUS_A by exactly one word")
    if [t["id"] for t in fx["tribes"]] != list(TRIBE_IDS):
        errs.append("tribes are not exactly TRIBE_01..TRIBE_12")
    if [(x["role"], x["role_label"]) for x in fx["actors"]] != list(ROLES):
        errs.append("actors do not match the 13-role matrix")
    return errs


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Generate deterministic synthetic fixtures.")
    ap.add_argument("--seed", type=int, required=True)
    ap.add_argument("--out", type=Path)
    a = ap.parse_args(argv)
    fx = generate(a.seed)
    errs = validate(fx)
    if a.out:
        a.out.write_bytes(canonical(fx))
    print(f"fixture_version={FIXTURE_VERSION} seed={a.seed} sha256={fixture_hash(fx)}"
          f" campuses={len(fx['campuses'])} tribes={len(fx['tribes'])} actors={len(fx['actors'])}")
    for e in errs:
        print("invalid:", e)
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main())
