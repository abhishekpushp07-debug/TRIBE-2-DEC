"""P6: render docs/evidence/tribe/phase-003/capability-matrix.md from one harness run file (single source of truth).

    python -m modules.platform_probe.matrix docs/evidence/tribe/phase-003/runs/<synthetic-write run>.json

Probe rows come from the run file's `capabilities`. Unknowns that no probe can touch (U-13..U-21) come from
STATIC below, each with its evidence link. One canonical row per unknown; its label is the most cautious
label of its capabilities (Blocked > Unknown > Observed).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from .common import BLOCKED, OBSERVED, UNKNOWN

REPO = Path(__file__).resolve().parents[3]
OUT = REPO / "docs" / "evidence" / "tribe" / "phase-003" / "capability-matrix.md"
TITLES = {
    "U-01": "Database transactions (commit + rollback)", "U-02": "Database version and topology",
    "U-03": "Unique / partial-unique indexes and conditional capacity under concurrency",
    "U-04": "Separate background worker process", "U-05": "Scheduled jobs", "U-06": "WebSocket through the ingress",
    "U-07": "Object storage: private objects, grants, deletion", "U-08": "Secrets flow preview -> deploy",
    "U-09": "Managed email and push", "U-10": "OAuth callback URLs", "U-11": "GitHub export",
    "U-12": "Region and data residency", "U-13": "One commit per pocket vs platform auto-commits",
    "U-14": "Upgrade the 19 out-of-date Expo packages", "U-15": "Mobile type-check baseline failure",
    "U-16": "Existing write path POST /api/status", "U-17": "Native device parity with the web preview",
    "U-18": "Staging environment and spend ceiling", "U-19": "How the web port is served in deploy",
    "U-20": "Sign-in method and minimum age", "U-21": "Start screen logs the backend URL",
    "U-22": "Production facts observable through public URLs",
}
P1 = "docs/evidence/tribe/phase-001"
STATIC = {
    "U-13": (OBSERVED, "Platform commits (e.g. c1fbe70, 5465d97) land between pockets; every pocket commit is made "
             "with an explicit path list, so none mixes in platform changes", "git log; phase-002/summary.md", ""),
    "U-14": (UNKNOWN, "expo-doctor: 19 packages behind SDK expectations (unchanged, not in Tribe 3 scope)",
             f"{P1}/commands.md", "owner ruling, then Tribe 6 clean candidate build"),
    "U-15": (OBSERVED, "tsc --noEmit fails with 3 errors in mobile/src/theme.ts (baseline failure, untouched)",
             f"{P1}/commands.md", ""),
    "U-16": (OBSERVED, "POST /api/status works with the baseline shape, in a throwaway database",
             "phase-002/summary.md (synthetic.status_post_parity)", ""),
    "U-17": (UNKNOWN, "only the web preview was captured", f"{P1}/baseline.md",
             "Tribe 4: open the app in Expo Go on one iOS and one Android device"),
    "U-18": (UNKNOWN, "no staging environment exists; D-17 chose Emergent deploy for the pilot",
             "plan/02-decision-register.md D-17", "owner: approve a staging target before Tribe 91-92"),
    "U-19": (UNKNOWN, "preview: non-/api paths on the backend host go to the web dev server",
             f"{P1}/route-matrix.md", "after the web port exists: GET / on both production hosts"),
    "U-20": (UNKNOWN, "no auth or roles exist", f"{P1}/route-matrix.md", "owner decisions D-02 and D-03 (Tribe 8)"),
    "U-21": (OBSERVED, "mobile/app/index.tsx still logs EXPO_PUBLIC_BACKEND_URL (untouched)", f"{P1}/route-matrix.md", ""),
}
ORDER = {BLOCKED: 0, UNKNOWN: 1, OBSERVED: 2}


def render(run_path: Path) -> str:
    run = json.loads(run_path.read_text())
    caps = run.get("capabilities", {})
    link = f"runs/{run_path.name}"
    lines = ["# Tribe 3 · Capability matrix", "",
             f"Generated from `{link}` (profile {run['profile']}, commit `{run['commit']['head']}`, run started "
             f"{run['started_utc']}). Do not edit by hand: re-run `python -m modules.platform_probe.matrix <run file>`.",
             "", "Legend:",
             "- **Observed**: the fact was proved here, by a probe in this run or by the recorded command it links to.",
             "- **Blocked**: proved not available here; the fallback is named.",
             "- **Unknown: needs deploy or human check**: cannot be decided here; the exact check is named.",
             "", "A row's label is the most cautious label among its capabilities.", "",
             "| ID | Unknown | Label | Summary | Fallback / check | Evidence |", "|---|---|---|---|---|---|"]
    details = ["", "## Capability details (from the run file)", "",
               "| ID | Capability | Label | Detail | Fallback / check |", "|---|---|---|---|---|"]
    counts = {OBSERVED: 0, BLOCKED: 0, UNKNOWN: 0}
    for uid, title in TITLES.items():
        if uid in caps:
            rows = list(caps[uid].values())
            label = min((r["label"] for r in rows), key=ORDER.get)
            summary = "; ".join(f"{r['capability']}: {r['label']}" for r in rows)
            nxt = " / ".join(r.get("fallback") or r.get("check") for r in rows if r["label"] != OBSERVED) or "-"
            ev = link
            for r in rows:
                details.append(f"| {uid} | {r['capability']} | {r['label']} | {r['detail']} | "
                               f"{r.get('fallback') or r.get('check') or '-'} |")
        elif uid in STATIC:
            label, summary, ev, nxt = STATIC[uid]
            nxt = nxt or "-"
        else:
            label, summary, ev, nxt = UNKNOWN, "no probe result in this run", link, "re-run the synthetic-write harness"
        counts[label] += 1
        shown = "Unknown: needs deploy or human check" if label == UNKNOWN else label
        lines.append(f"| {uid} | {title} | {shown} | {summary.replace('|', '/')} | {nxt.replace('|', '/')} | `{ev}` |")
    lines.insert(lines.index("| ID | Unknown | Label | Summary | Fallback / check | Evidence |"), f"Counts: Observed {counts[OBSERVED]} · Blocked {counts[BLOCKED]} · Unknown {counts[UNKNOWN]} "
                     f"(of {len(TITLES)}).\n")
    inv = run.get("db_invariants", {})
    ob = run.get("outbox_proof", {})
    extra = ["", "## Invariants (Q-3) and outbox latency (Q-5)", "",
             f"- Database races: {inv.get('reps')} reps x {inv.get('racers')} racers; violations "
             f"**{inv.get('violations')}**; unguarded control overshot to {inv.get('control_unguarded_successes')}"
             f"/{inv.get('capacity')}.",
             f"- Relay killed mid-move: {ob.get('kill_mid_move', {}).get('reps')} reps; violations "
             f"**{ob.get('kill_mid_move', {}).get('violations')}**.",
             f"- Two relays: {ob.get('two_relays', {}).get('reps')} reps; violations "
             f"**{ob.get('two_relays', {}).get('violations')}**; stale writes rejected "
             f"{ob.get('two_relays', {}).get('stale_rejected_total')}.",
             f"- Outbox latency over {ob.get('latency', {}).get('writes')} writes: p50 {ob.get('latency', {}).get('p50_ms')} ms, "
             f"**p95 {ob.get('latency', {}).get('p95_ms')} ms**, max {ob.get('latency', {}).get('max_ms')} ms "
             f"(Must 2000, Plan 250); violations {ob.get('latency', {}).get('violations')}.", ""]
    return "\n".join(lines + details + extra)


def main(argv=None) -> int:
    run_path = Path((argv or sys.argv[1:])[0]).resolve()
    OUT.write_text(render(run_path))
    print(f"wrote {OUT.relative_to(REPO)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
