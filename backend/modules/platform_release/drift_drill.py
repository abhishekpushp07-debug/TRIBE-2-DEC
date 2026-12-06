"""Evidence tool (Tribe 6 P6, Q-3, JRN-9): three planted drift cases against a target, plus the real manifest.

  python -m modules.platform_release.drift_drill --id ID --target URL > drill.json

Each case is planted in a copy of the manifest, never in the original:
- **Wrong commit:** the manifest names the Tribe 5 final commit, which the target is not serving.
- **Changed lockfile:** the manifest's `mobile/yarn.lock` SHA-256 differs from the lockfile at the serving commit.
- **Undeclared route:** `/api/v1/release` is missing from the manifest, so the target serves a path the manifest does
  not declare.
"""
from __future__ import annotations

import argparse
import copy
import json
import sys

from .closeout import evaluate
from .common import RELEASE_DIR, git

TRIBE5_FINAL = "9c18c71"


def cases(m: dict) -> list[tuple[str, dict, str]]:
    wrong = copy.deepcopy(m)
    wrong["source_commit"] = git("rev-parse", TRIBE5_FINAL)
    lock = copy.deepcopy(m)
    lock["lockfiles"]["mobile/yarn.lock"]["sha256"] = "0" * 64
    route = copy.deepcopy(m)
    route["declared_routes"]["schema_paths"] = [p for p in m["declared_routes"]["schema_paths"] if p != "/api/v1/release"]
    hidden = copy.deepcopy(m)
    hidden["declared_routes"]["file_sha256"] = "0" * 64
    return [("wrong commit", wrong, "drift: serving commit"), ("changed lockfile", lock, "drift: lockfile mobile/yarn.lock"),
            ("undeclared route", route, "drift: undeclared route /api/v1/release"),
            ("changed hidden-route declarations", hidden, "drift: declared routes changed")]


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--id", required=True)
    ap.add_argument("--target", required=True)
    a = ap.parse_args(argv)
    m = json.loads((RELEASE_DIR / a.id / "manifest.json").read_text())
    out = {"control": evaluate(m, a.target)["status"], "cases": []}
    for name, planted, expect in cases(m):
        r = evaluate(planted, a.target)
        out["cases"].append({"case": name, "status": r["status"], "detected": r["status"].startswith("Pending: drift")
                             and any(x.startswith(expect) for x in r["reasons"])})
    out["detected"] = f"{sum(c['detected'] for c in out['cases'])}/{len(out['cases'])}"
    print(json.dumps(out, indent=1))
    return 0 if out["control"] == "Released" and all(c["detected"] for c in out["cases"]) else 1


if __name__ == "__main__":
    sys.exit(main())
