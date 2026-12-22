#!/usr/bin/env python3
"""Who builds every pocket of the plan, and what it costs (owner's order, 12 Dec 2026).

Reads plan/progress.csv, plan/crucial-units.csv and plan/04-builders-P001-P004.md.
Writes plan/05-builders-all.csv and plan/05-builders-all.md. With --xlsx PATH it also writes a workbook whose totals
are formulas over the "Cost rules" sheet, so a changed band re-prices the whole build.

Usage: python3 plan/tools/builders-plan.py [--xlsx PATH] [--check]
--check compares CSV and Markdown without writing. Add --xlsx PATH to check the workbook too.
Exit 1 names stale, missing or invalid outputs. Invalid arguments exit 2 before generation.
It lives in plan/tools/, outside the gate's production paths, because it is not product or proof code.
Its outputs are checked by the head: every progress.csv row once, and the workbook's formulas equal its own sums.
"""
from __future__ import annotations

import argparse
import csv
import io
import re
import sys
from collections.abc import Iterable, Iterator, Mapping
from contextlib import closing
from itertools import zip_longest
from pathlib import Path
from typing import TYPE_CHECKING
from zipfile import BadZipFile

if TYPE_CHECKING:
    from openpyxl import Workbook
    from openpyxl.cell import Cell, ReadOnlyCell


ROOT = Path(__file__).resolve().parent.parent.parent
# Keep Plan 05's historical pricing snapshot stable across checks and regeneration.
BUDGET, SPENT, PRACTICAL = 10000, 1003.38, 0.5
SNAPSHOT = "Historical budget snapshot from 12 Dec 2026, superseded by D-230."
OPUS = "Opus 5.5 (xhigh)"
K1 = "Sonnet 5.5 code on Opus 5.5 tests (xhigh)"
K2 = "Sonnet 5.5 (xhigh)"
T_NO, T_K1, T_K2 = "no", "after K1 passes; else Opus 5.5", "after K2 passes; else Opus 5.5"
R1, R2 = "Opus 5.5", "Opus 5.5, both lens pairs"

# code: (applies to, kind, level, tag, builder, trial, reviewer, low, high, max, why)
# tag: overview = the head's aim, converge and review work (outside Rule 32's count);
#      head = crucial build by Opus; head-band = other Opus build; hands = Sonnet build.
RULES = {}
def rule(code, applies, kind, level, tag, low, high, mx=None, why=""):
    b = {"head": OPUS, "head-band": OPUS, "overview": OPUS, "k1": K1, "k2": K2, "retire": OPUS}[tag]
    t = {"k1": T_K1, "k2": T_K2}.get(tag, T_NO)
    rv = R2 if level == "L1" else R1
    if tag in ("k1", "k2"):
        rv = R1 if tag == "k2" else rv
    tagname = {"k1": "hands", "k2": "hands", "retire": "retire"}.get(tag, tag)
    RULES[code] = (applies, kind, level, tagname, b, t, rv, low, high, high if mx is None else mx, why)

# Feature units: the 26-slot template shared by 111 units (P007 to P099).
rule("F-A", "Feature A.A Read and restate", "doc", "L3", "overview", 1.5, 4, why="Head's spec work from the guide page.")
rule("F-B", "Feature A.B Build or adopt", "doc", "L3", "overview", 1.5, 4, why="A sourced build-or-adopt note; first build is reference (D-179).")
rule("F-C", "Feature A.C Change plan", "doc", "L3", "overview", 1, 3, why="Tasks with D-208 tags; the head confirms the Opus list here.")
rule("F-D", "Feature A.D Contracts first", "crucial code", "L1", "overview", 3, 8, why="The public API and its errors (crucial kind 7).")
rule("F-E", "Feature A.E RED, migration test", "crucial code", "L1", "head", 2, 5, why="Migrations are data (crucial kind 3).")
rule("F-F", "Feature A.F GREEN, migration", "crucial code", "L1", "head", 3, 8, why="Migrations are data (crucial kind 3).")
rule("F-G", "Feature A.G Row security", "crucial code", "L1", "head", 4, 10, why="Row security (crucial kind 2).")
rule("F-RULE-O", "Ordinary unit: rule, retry, lost connection, expired, outbox, history tests", "ordinary code", "L2", "k1", 2.5, 6, 7, "Opus writes the test; Sonnet writes code under it.")
rule("F-HARD-O", "Ordinary unit: second account, race, adversarial tests", "ordinary code", "L2", "k1", 3, 7, 8, "Opus writes the hard tests; both lens pairs review.")
rule("F-RULE-C", "Crucial unit: rule, second account, retry, race, adversarial, outbox tests", "crucial code", "L1", "head", 4, 10, why="Inside a unit with crucial pockets (Rule 32).")
rule("F-SOFT-C", "Crucial unit: lost connection, expired, history, device account switch", "ordinary code", "L2", "k1", 2.5, 6, 10, "Test-pinned; the head may promote it to Opus at A.C (max covers it).")
rule("F-SCREEN", "Feature A.R and A.S Android screens", "ordinary code", "L2", "k1", 3, 8, 10, "Opus writes UI and screenshot tests; Galaxy Glass kit from P006.")
rule("F-FAIL", "Feature A.T to A.V failure states", "ordinary code", "L2", "k1", 1.5, 4, 5, "Small UI states pinned by tests.")
rule("F-DEVICE-O", "Ordinary unit A.W second account on the same device", "ordinary code", "L2", "k1", 2, 5, 6, "A UI flow over P006's sign-out and switch.")
rule("F-SPEED", "Feature A.X Speed and lightness", "ordinary code", "L2", "k1", 1.5, 4, 5, "A budget test pinned by Opus.")
rule("F-Y", "Feature A.Y Converge", "doc", "L3", "overview", 1.5, 4, why="The head appends any missing task.")
rule("F-Z", "Feature A.Z Evidence and close", "mechanical edit", "L3", "k2", 1, 2.5, 3, "From exact steps; the review checks every number.")
# B half of every phase.
rule("B-1", "B.1 Benchmark run", "mechanical edit", "L3", "k2", 1, 3, 4, "Runs the phase's benchmark 10 times from exact steps.")
rule("B-2", "B.2 Design gate (phase with screens)", "review", "L3", "overview", 1.5, 4, why="Judged against GALAXY-GLASS.md.")
rule("B-2N", "B.2 Design gate (no screen)", "mechanical edit", "L3", "k2", 1, 3, 4, "No screen: a short note, never skipped (Rule 8).")
rule("B-3C", "B.3 Independent review (crucial phase)", "review", "L3", "overview", 6, 14, why="Both lens pairs over the whole phase.")
rule("B-3", "B.3 Independent review (ordinary phase)", "review", "L3", "overview", 4, 9, why="A fresh reader of the phase's evidence.")
rule("B-4", "B.4 Device regression", "mechanical edit", "L3", "k2", 1, 3, 4, "Runs the regression on the device from exact steps.")
# The head's own work per phase: briefs, rulings, fold, register, report, HANDOFF.
rule("OH", "Head's work per phase (P005 to P100)", "head work", "-", "overview", 3, 8, why="Briefs, rulings and the fold.")
rule("OH-W0", "Head's work per phase (P001 to P004)", "head work", "-", "overview", 10, 22.5, why="Plan 04's $40 to $90, split over 4 phases.")
# D-226: L2 code keeps Rule 69's two reviewers per slice and Rule 63's planted defects.
rule("UP-L2", "Added to every open L2 code row (ordinary code, tool script, tool run)", "uplift", "L2", "overview", 0.9, 2.0,
     why="Rule 69's second reviewer and Rule 63's defect list (D-226).")
CODE_KINDS = ("ordinary code", "tool script", "tool run")

# Wave gates (P019, P029, P037, P046, P057, P066, P076, P086, P099).
G = [("A", "Freeze the wave", "doc", "L3", "overview", 1, 3), ("B", "Full suite", "mechanical edit", "L3", "k2", 1, 3),
     ("C", "Migration chain rehearsal", "tool run", "L2", "head-band", 2, 5), ("D", "RLS inventory", "tool run", "L2", "head-band", 2, 5),
     ("E", "Pool-of-one isolation drill", "tool run", "L2", "head-band", 2, 5), ("F", "V3 weekly review drills 1 to 4", "review", "L3", "overview", 1.5, 4),
     ("J", "ED03 gate on two Android phones", "mechanical edit", "L3", "k2", 1.5, 4), ("K", "ED03 release-gate checklist", "review", "L3", "overview", 1.5, 4),
     ("L", "Second-account device sweep", "mechanical edit", "L3", "k2", 1.5, 4), ("M", "Lost-connection sweep", "mechanical edit", "L3", "k2", 1.5, 4),
     ("N", "Race sweep", "tool run", "L2", "head-band", 2, 5), ("O", "Performance", "mechanical edit", "L3", "k2", 1.5, 4),
     ("P", "Accessibility and design sweep", "review", "L3", "overview", 2, 5), ("Q", "Copy sweep", "mechanical edit", "L3", "k2", 1, 3),
     ("R", "Failure-state gallery", "mechanical edit", "L3", "k2", 1, 3), ("S", "Security sweep", "crucial code", "L1", "head", 4, 10),
     ("T", "Switch drill", "tool run", "L2", "head-band", 2, 5), ("U", "Restore drill (lite)", "tool run", "L2", "head-band", 2, 5),
     ("V", "Independent tester run", "review", "L3", "overview", 4, 9), ("W", "Fix loop", "ordinary code", "L2", "head-band", 5, 20),
     ("X", "Decision record", "doc", "L3", "overview", 1, 3), ("Y", "Owner visit packet", "doc", "L3", "overview", 1.5, 4),
     ("Z", "Tag the wave gate", "mechanical edit", "L3", "k2", 0.5, 1.5)]
for s, t, k, lv, tg, lo, hi in G:
    rule("G-" + s, "Wave gate A." + s + " " + t, k, lv, tg, lo, hi, (hi + 1 if tg == "k2" else None),
         "The wave's closing check; the fix loop is the widest band." if s == "W" else "Wave gate step.")
GATE_SLOT = {**{s: "G-" + s for s, *_ in G}, "G": "G-F", "H": "G-F", "I": "G-F"}

# P005: the proof harness. Tool scripts stay Opus (D-210); many exist from the first build
# and come back only through a red test (D-179), so "adopt" bands are lower.
P5 = {"A": ("Restate and approve", "doc", "L3", "overview", 1.5, 4, ""),
      "B": ("Test runner layout", "tool script", "L1", "head", 3, 7, "Proof system (kind 8)."),
      "C": ("Fixtures", "tool script", "L2", "head-band", 2.5, 6, "Tool scripts stay Opus (D-210)."),
      "D": ("Concurrency barrier helper", "tool script", "L1", "head", 3, 8, "Races (kind 5)."),
      "E": ("Fault injection", "tool script", "L2", "head-band", 3, 7, "D-210."),
      "F": ("Expired and revoked permission helper", "tool script", "L1", "head", 3, 7, "Access (kind 2)."),
      "G": ("Second-account device harness", "tool script", "L2", "head-band", 3, 7, "D-210."),
      "H": ("Android UI test runner", "tool script", "L2", "head-band", 3, 7, "Adopt `scripts/ui-runner.mjs` by a red test."),
      "I": ("Screenshot capture", "tool script", "L2", "head-band", 2, 5, "D-210."),
      "J": ("Test-double policy", "tool script", "L1", "head", 2.5, 6, "Adopt `scripts/doubles.mjs`; supplier doubles (kind 9)."),
      "K": ("Measured, inferred, guessed labels", "tool script", "L1", "head", 2, 5, "Adopt `scripts/numbers-lint.mjs` (kind 8)."),
      "L": ("Evidence pack generator", "tool script", "L1", "head", 2, 5, "Adopt `scripts/evidence-pack.mjs` (kind 8)."),
      "M": ("Red-log authenticity", "tool script", "L1", "head", 3, 7, "Adopt `scripts/redlog.mjs` (kind 8)."),
      "N": ("Full-suite reporter", "tool script", "L1", "head", 2, 5, "Adopt `scripts/suite.mjs` (kind 8)."),
      "O": ("Stop rule tracker", "tool script", "L1", "head", 2, 5, "Adopt `scripts/strikes.mjs` and `scripts/budget.py` (kind 8)."),
      "P": ("Contract-diff tool", "tool script", "L1", "head", 2.5, 6, "Adopt `scripts/contract-diff.mjs` (kind 8)."),
      "Q": ("Migration rehearsal report", "tool script", "L1", "head", 2.5, 6, "Adopt `scripts/rehearsal-report.mjs` (kind 8)."),
      "R": ("Founder-check script format", "tool script", "L2", "head-band", 2, 5, "Adopt `scripts/founder-check.mjs`."),
      "S": ("Tester briefing template", "doc", "L3", "head-band", 1.5, 4, "Adopt `scripts/briefing-check.mjs`."),
      "T": ("Log-redaction scanner", "tool script", "L1", "head", 2.5, 6, "Adopt `scripts/scan-logs.mjs` (kind 3)."),
      "U": ("Secrets scanner", "tool script", "L1", "head", 2.5, 6, "Adopt `scripts/secret-scan.sh` (kind 9)."),
      "V": ("Flaky-test quarantine is forbidden", "tool script", "L1", "head", 2, 5, "A gate rule (kind 8)."),
      "W": ("Converge", "doc", "L3", "overview", 1.5, 4, ""),
      "X": ("Evidence for the harness itself", "mechanical edit", "L3", "k2", 1, 2.5, "From exact steps."),
      "Y": ("The tester", "review", "L3", "overview", 3, 7, ""),
      "Z": ("Close", "mechanical edit", "L3", "k2", 1, 2.5, "From exact text.")}
for s, (t, k, lv, tg, lo, hi, w) in P5.items():
    rule("P5-" + s, "P005 A." + s + " " + t, k, lv, tg, lo, hi, (hi + 1 if tg == "k2" else None), w or "Harness step.")

# P006: the app shell (unit 1) and the Galaxy Glass design system (unit 2). Mostly first of
# their kind (kind 12): the patterns every later screen copies. The app is one native Android
# module (D-180); guide titles that still say Expo are kept as written.
P6 = {"1A": ("Restate and approve", "doc", "L3", "overview", 2, 5, ""),
      "1B": ("Fresh app", "ordinary code", "L2", "head-band", 4, 9, "First of its kind (kind 12); one :app module (D-180)."),
      "1C": ("Navigation", "ordinary code", "L2", "head-band", 3, 7, "First pattern (kind 12)."),
      "1D": ("Design tokens", "ordinary code", "L2", "head-band", 3, 7, "First pattern (kind 12)."),
      "1E": ("Five-state screen kit", "crucial code", "L1", "head", 4, 10, "Every screen copies it (kind 12)."),
      "1F": ("i18n", "ordinary code", "L2", "k1", 2.5, 6, "Test-pinned."),
      "1G": ("Accessibility base", "ordinary code", "L2", "k1", 2.5, 6, "Test-pinned."),
      "1H": ("Secure storage", "crucial code", "L1", "head", 4, 10, "Secrets (kind 9)."),
      "1I": ("Session generation counter", "crucial code", "L1", "head", 4, 10, "Sessions (kind 2)."),
      "1J": ("Query cache", "crucial code", "L1", "head", 4, 10, "A cache that could serve wrong data (kind 5)."),
      "1K": ("Draft store and upload queue", "crucial code", "L1", "head", 5, 12, "Offline sync (kind 5)."),
      "1L": ("Notification handler", "ordinary code", "L2", "k1", 2.5, 6, "Test-pinned."),
      "1M": ("Sign-out and switch", "crucial code", "L1", "head", 4, 10, "Sessions (kind 2)."),
      "1N": ("Late-response test", "crucial code", "L1", "head", 3, 8, "Races (kind 5)."),
      "1O": ("Typed API client", "ordinary code", "L2", "head-band", 3, 7, "Uses P002-A.I's generated client."),
      "1P": ("Network", "ordinary code", "L2", "k1", 2.5, 6, "Test-pinned."),
      "1Q": ("Performance", "ordinary code", "L2", "k1", 2, 5, "A budget test pinned by Opus."),
      "1R": ("Crash-free start", "ordinary code", "L2", "k1", 2, 5, "Test-pinned."),
      "1S": ("Preview", "mechanical edit", "L3", "k2", 1.5, 4, "From exact steps."),
      "1T": ("Android export", "ordinary code", "L2", "head-band", 3, 8, "Next to release signing (kind 10)."),
      "1U": ("Empty home screen", "ordinary code", "L2", "k1", 2, 5, "Test-pinned."),
      "1V": ("Second-account sweep", "crucial code", "L1", "head", 3, 8, "Privacy on a shared device (kind 3)."),
      "1W": ("Converge", "doc", "L3", "overview", 1.5, 4, ""),
      "1X": ("Evidence pack", "mechanical edit", "L3", "k2", 1, 2.5, "From exact steps."),
      "1Y": ("The tester", "review", "L3", "overview", 3, 7, ""),
      "1Z": ("Close", "mechanical edit", "L3", "k2", 1, 2.5, "From exact text."),
      "2A": ("Restate and read GALAXY-GLASS.md", "doc", "L3", "overview", 2, 5, ""),
      "2B": ("World-best research note", "documented read", "L3", "head-band", 3, 8, "Documented reads stay Opus (D-224)."),
      "2C": ("Baseline", "mechanical edit", "L3", "k2", 1.5, 4, "Screenshots from exact steps."),
      "2D": ("10 candidate directions", "doc", "L3", "head-band", 3, 8, "Design judgment."),
      "2E": ("Render all 10", "ordinary code", "L2", "k1", 4, 10, "Renders from the head's specs."),
      "2F": ("Score matrix", "doc", "L3", "overview", 2, 5, "Design judgment."),
      "2G": ("Token system v2", "ordinary code", "L2", "head-band", 3, 8, "First pattern (kind 12)."),
      "2H": ("GlassSurface primitive", "ordinary code", "L2", "head-band", 4, 10, "First pattern (kind 12)."),
      "2I": ("GalaxyBackdrop on Skia", "ordinary code", "L2", "head-band", 4, 10, "First pattern (kind 12)."),
      "2J": ("Device quality tiers", "ordinary code", "L2", "head-band", 3, 8, "Hardest of the kit."),
      "2K": ("Type system", "ordinary code", "L2", "k1", 2.5, 6, "Test-pinned."),
      "2L": ("Iconography", "ordinary code", "L2", "k1", 2.5, 6, "Test-pinned."),
      "2M": ("Interaction kit I", "ordinary code", "L2", "k1", 3, 7, "Test-pinned."),
      "2N": ("Interaction kit II", "ordinary code", "L2", "k1", 3, 7, "Test-pinned."),
      "2O": ("Five-state kit restyled", "ordinary code", "L2", "k1", 2.5, 6, "Test-pinned."),
      "2P": ("Contrast lint", "tool script", "L1", "head", 4, 10, "Lint config (kind 11); D-210."),
      "2Q": ("Performance tests", "ordinary code", "L2", "k1", 2.5, 6, "Test-pinned."),
      "2R": ("Apply to every shell screen", "ordinary code", "L2", "k1", 3, 8, "Test-pinned."),
      "2S": ("Two themes", "retire candidate", "L3", "retire", 1, 3, "Dark only (D-218)."),
      "2T": ("App icon, splash and wordmark", "doc", "L3", "head-band", 3, 8, "Design judgment."),
      "2U": ("Accessibility re-check on glass", "ordinary code", "L2", "k1", 2, 5, "Test-pinned."),
      "2V": ("Screenshot gallery", "mechanical edit", "L3", "k2", 1.5, 4, "From exact steps."),
      "2W": ("Design-system page", "ordinary code", "L2", "k1", 2, 5, "Test-pinned."),
      "2X": ("Galaxy Glass rules doc", "doc", "L3", "head-band", 2, 5, "The rules every screen follows."),
      "2Y": ("Converge", "doc", "L3", "overview", 1.5, 4, ""),
      "2Z": ("Close", "mechanical edit", "L3", "k2", 1, 2.5, "From exact text.")}
for s, (t, k, lv, tg, lo, hi, w) in P6.items():
    mx = hi + 1 if tg == "k2" else (round(hi * 1.25, 2) if tg == "k1" else None)
    rule("P6-" + s, "P006 A." + s + " " + t, k, lv, tg, lo, hi, mx, w or "Shell step.")

# P100: the launch unit.
L = {"A": ("Freeze scope", "doc", "L3", "overview", 1, 3, ""), "B": ("Full regression", "mechanical edit", "L3", "k2", 1.5, 4, ""),
     "C": ("Public-launch gate", "crucial code", "L1", "head", 3, 8, "Release gate (kind 10)."),
     "D": ("Every staff read of personal data", "crucial code", "L1", "head", 3, 8, "Privacy (kind 3)."),
     "E": ("A real backup is restored", "tool run", "L2", "head-band", 3, 8, "Data (kind 3)."),
     "F": ("Recovery from a snapshot", "tool run", "L2", "head-band", 3, 8, "Data (kind 3)."),
     "G": ("Gate re-runs (classes, micro-drama, fan club)", "mechanical edit", "L3", "k2", 1.5, 4, "From exact steps."),
     "J": ("The fail-closed launch gate function", "crucial code", "L1", "head", 4, 10, "Release gate (kind 10)."),
     "K": ("Android release candidate", "crucial code", "L1", "head", 4, 10, "Signing (kind 10); the owner publishes."),
     "L": ("Play listing pack", "doc", "L3", "head-band", 2, 5, "Prepared; the owner publishes."),
     "M": ("Legal pack for the owner's lawyer", "doc", "L3", "head-band", 3, 8, "Prepared; legal text is the owner's."),
     "N": ("Production hosting sheet", "doc", "L3", "head-band", 2, 5, "Prepared; the owner signs."),
     "O": ("Payment provider and Play Billing approval", "doc", "L3", "head-band", 2, 5, "Prepared; the owner applies."),
     "P": ("Incident runbook and on-call card", "doc", "L3", "head-band", 2, 5, ""),
     "Q": ("Load-readiness verdict", "crucial code", "L1", "head", 4, 10, "A million users (kind 5, D-194)."),
     "R": ("Accessibility and Hindi sweep", "mechanical edit", "L3", "k2", 1.5, 4, ""),
     "S": ("Performance sweep", "mechanical edit", "L3", "k2", 1.5, 4, ""),
     "T": ("Security sweep", "crucial code", "L1", "head", 4, 10, "Security (kind 9)."),
     "U": ("Independent tester run", "review", "L3", "overview", 4, 9, ""),
     "V": ("Fix loop", "ordinary code", "L2", "head-band", 8, 30, "The widest band of the launch."),
     "W": ("Decision record", "doc", "L3", "overview", 1, 3, ""), "X": ("Owner visit packet", "doc", "L3", "overview", 1.5, 4, ""),
     "Y": ("The go or no-go decision is recorded", "doc", "L3", "overview", 1, 3, ""),
     "Z": ("Tag the release candidate", "mechanical edit", "L3", "k2", 0.5, 1.5, ""),
     "SMS": ("Real SMS and the Play review login", "crucial code", "L1", "head", 4, 10, "Sends sign-in codes through the supplier (kinds 2, 9; D-196).")}
for s, (t, k, lv, tg, lo, hi, w) in L.items():
    rule("L-" + s, "P100 A." + s + " " + t, k, lv, tg, lo, hi, (hi + 1 if tg == "k2" else None), w or "Launch step.")
LAUNCH_SLOT = {**{s: "L-" + s for s in L}, "H": "L-G", "I": "L-G"}

GATES = {"P019", "P029", "P037", "P046", "P057", "P066", "P076", "P086", "P099"}
WAVES = [("W0", 1, 6), ("W1", 7, 19), ("W2", 20, 29), ("W3", 30, 37), ("W4", 38, 46), ("W5", 47, 57),
         ("W6", 58, 66), ("W7", 67, 76), ("W8", 77, 86), ("W9", 87, 99), ("Launch", 100, 100)]
CAPS = {"W0": 858, "W1": 970, "W2": 866, "W3": 726, "W4": 806, "W5": 1158, "W6": 802, "W7": 970, "W8": 838, "W9": 778, "Launch": 150}
WAVE_NAME = {"W0": "Foundation and tools", "W1": "Accounts and the first video", "W2": "The paywall and the ledger",
             "W3": "Classes: a recorded course", "W4": "Classes: live batches", "W5": "Money out, money back, reviewers",
             "W6": "Micro-drama", "W7": "Fan club", "W8": "Safety, privacy and release", "W9": "The finish list", "Launch": "Launch"}

def wave(ph):
    n = int(ph[1:])
    return next(w for w, a, b in WAVES if a <= n <= b)

def plan04():
    """Rows of plan/04 keyed by pocket id: kind, level, builder, trial, reviewer, low, high, why."""
    out, ph = {}, None
    for line in (ROOT / "plan/04-builders-P001-P004.md").read_text().splitlines():
        m = re.match(r"## (P00[1-4]):", line)
        if m: ph = m.group(1); continue
        if line.startswith("## "): ph = None
        if not ph or not line.startswith("| ") or line.startswith("| Pocket") or line.startswith("|---"): continue
        c = [x.strip() for x in line.strip().strip("|").split("|")]
        lo, hi = re.match(r"\$([\d.]+)-([\d.]+)", c[7]).groups()
        out[ph + "-" + c[0]] = dict(title=c[1], kind=c[2], level=c[3], builder=c[4], trial=c[5], reviewer=c[6],
                                    low=float(lo), high=float(hi), why=c[8])
    return out

def feature_rule(slot, crucial):
    s = slot[-1]
    fixed = {"A": "F-A", "B": "F-B", "C": "F-C", "D": "F-D", "E": "F-E", "F": "F-F", "G": "F-G",
             "R": "F-SCREEN", "S": "F-SCREEN", "T": "F-FAIL", "U": "F-FAIL", "V": "F-FAIL", "X": "F-SPEED", "Y": "F-Y", "Z": "F-Z"}
    if s in fixed: return fixed[s]
    if crucial:
        return "F-SOFT-C" if s in "LMQW" else "F-RULE-C"
    if s in "JNO": return "F-HARD-O"
    if s == "W": return "F-DEVICE-O"
    return "F-RULE-O"

def build():
    rows = list(csv.DictReader(open(ROOT / "plan/progress.csv")))
    cru = {r["unit"]: r["crucial"] == "yes" for r in csv.DictReader(open(ROOT / "plan/crucial-units.csv"))}
    p4 = plan04()
    out, missing = [], set()
    for r in rows:
        pid, title, status = r["id"], r["title"], r["status"]
        ph, slot = pid.split("-", 1)
        m = re.match(r"([A-Z]\d{2}):\s*", title)
        unit = m.group(1) if m else (ph + ("-" + slot[2] if ph == "P006" and slot.startswith("A.") else ""))
        if m and unit not in cru: missing.add(unit)
        ucru = cru.get(unit, cru.get(ph, False))
        rec = dict(id=pid, phase=ph, wave=wave(ph), unit=unit, unit_crucial="yes" if ucru else "no", title=title, status=status)
        if ph <= "P004":
            if status == "done":
                rec.update(kind="done", level="-", tag="done", builder="done (Opus 5.5)", trial="-", reviewer="-",
                           code="done", low=0, high=0, max=0, why="Already built; its cost is in the meter.")
            else:
                d = p4[pid]
                tag = ("retire" if d["kind"] == "retire candidate" else
                       "overview" if re.search(r"Restate|Converge|tester|Independent review|Wiring ADR|Decision register", d["title"], re.I) else
                       "hands" if d["builder"].startswith("Sonnet") else
                       "head" if d["level"] == "L1" or d["kind"] == "crucial code" else "head-band")
                builder = K1 if (d["builder"].startswith("Sonnet") and d["kind"] == "ordinary code") else d["builder"]
                mx = round(d["high"] * 1.25, 2) if d["builder"].startswith("Sonnet") else d["high"]
                rec.update(kind=d["kind"], level=d["level"], tag=tag, builder=builder, trial=d["trial"], reviewer=d["reviewer"],
                           code="plan 04", low=d["low"], high=d["high"], max=mx, why=d["why"])
            out.append(rec); continue
        if slot.startswith("B."):
            n = slot[2]
            rec["unit"] = "phase"
            rec["unit_crucial"] = "yes" if (ph in GATES or ph in ("P005", "P006", "P100") or any(
                cru.get(x["title"].split(":")[0], False) for x in rows if x["id"].startswith(ph + "-A."))) else "no"
            if n == "1": code = "B-1"
            elif n == "2": code = "B-2N" if ph == "P005" else "B-2"
            elif n == "3": code = "B-3C" if rec["unit_crucial"] == "yes" else "B-3"
            else: code = "B-4"
        elif ph == "P005": code = "P5-" + slot[-1]
        elif ph == "P006": code = "P6-" + slot[2:]
        elif ph == "P100": code = LAUNCH_SLOT.get(slot[2:]) or LAUNCH_SLOT[slot[-1]]
        elif ph in GATES: code = GATE_SLOT[slot[-1]]
        else: code = feature_rule(slot, ucru)
        a, kind, level, tag, b, t, rv, lo, hi, mx, why = RULES[code]
        if kind == "retire candidate": tag = "retire"
        if status == "done": lo = hi = mx = 0
        rec.update(kind=kind, level=level, tag=tag, builder=b, trial=t, reviewer=rv, code=code, low=lo, high=hi, max=mx, why=why)
        out.append(rec)
    if missing: sys.exit("units missing from plan/crucial-units.csv: " + ", ".join(sorted(missing)))
    ul, uh, um = RULES["UP-L2"][7], RULES["UP-L2"][8], RULES["UP-L2"][9]
    for rec in out:
        if rec["id"] == "P006-A.1F":  # K1 job 3 (D-226: P004-A.R is crucial, P005 is all tool scripts)
            rec["trial"], rec["reviewer"] = "K1 job 3; Opus fallback", "two Opus 5.5"
        rec["up"] = 1 if (rec["level"] == "L2" and rec["kind"] in CODE_KINDS and rec["status"] != "done") else 0
        rec["base"] = (rec["low"], rec["high"], rec["max"])
        rec["low"], rec["high"], rec["max"] = rec["low"] + ul * rec["up"], rec["high"] + uh * rec["up"], rec["max"] + um * rec["up"]
    return out

def overhead(ph):
    return "OH-W0" if ph <= "P004" else "OH"

COLS = ["id", "phase", "wave", "unit", "unit_crucial", "title", "status", "kind", "level", "tag", "builder", "trial",
        "reviewer", "code", "low", "high", "max", "why"]

def totals(out, pp):
    phases = sorted({r["phase"] for r in out})
    res = []
    for ph in phases:
        rs = [r for r in out if r["phase"] == ph]
        oh = RULES[overhead(ph)]
        lo = sum(r["low"] for r in rs) + oh[7]
        hi = sum(r["high"] for r in rs) + oh[8]
        mx = sum(r["max"] for r in rs) + oh[9]
        res.append(dict(phase=ph, wave=rs[0]["wave"], low=lo, high=hi, practical=lo + pp * (hi - lo), max=mx))
    return res

def workbook(out, budget, spent, pp):
    A = "Arial"
    f_title, f_head, f_norm = Font(name=A, size=14, bold=True), Font(name=A, bold=True, color="FFFFFF"), Font(name=A)
    f_in, f_link, f_bold = Font(name=A, color="0000FF"), Font(name=A, color="008000"), Font(name=A, bold=True)
    fill_head, fill_key = PatternFill("solid", fgColor="1F3864"), PatternFill("solid", fgColor="FFFF00")
    fill_band = PatternFill("solid", fgColor="EEF2F8")
    thin = Border(bottom=Side(style="thin", color="BFBFBF"))
    money, money2, pct, num = '$#,##0;($#,##0);-', '$#,##0.00;($#,##0.00);-', '0.0%', '#,##0'
    wb = Workbook()
    ws_s = wb.active; ws_s.title = "Summary"
    ws_p, ws_w, ws_a, ws_r = (wb.create_sheet(n) for n in ("Phase wise", "Wave wise", "All pockets", "Cost rules"))

    def header(ws, row, names, widths=None):
        for i, n in enumerate(names, 1):
            c = ws.cell(row=row, column=i, value=n); c.font = f_head; c.fill = fill_head
            c.alignment = Alignment(wrap_text=True, vertical="center")
        if widths:
            for i, w in enumerate(widths, 1): ws.column_dimensions[get_column_letter(i)].width = w

    # Cost rules
    ws_r["A1"] = "Cost rules: one band per kind of pocket (blue cells are inputs; change one and every sheet re-prices)"; ws_r["A1"].font = f_title
    ws_r["A2"] = "Bands are dollars for a pocket's whole life: aim, build, review, fixes, fold. High = the cap: at the cap the pocket stops and the head rules. Max = the cap if the Sonnet trial fails (Opus builds) or the head promotes it."
    ws_r["A2"].font = f_norm
    rh = ["Rule code", "Applies to", "Kind", "Level", "Tag", "Builder (extra effort)", "Sonnet trial", "Reviewer", "Low $", "High (cap) $", "Max $", "Why"]
    header(ws_r, 4, rh, [12, 48, 16, 7, 10, 34, 28, 22, 9, 11, 9, 60])
    rr = 5
    for code, (a, kind, level, tag, b, t, rv, lo, hi, mx, why) in RULES.items():
        vals = [code, a, kind, level, tag, b, t, rv, lo, hi, mx, why]
        for i, v in enumerate(vals, 1):
            c = ws_r.cell(row=rr, column=i, value=v); c.font = f_in if i in (9, 10, 11) else f_norm
            if i in (9, 10, 11): c.number_format = money2
        rr += 1
    r_last = rr - 1
    ws_r.freeze_panes = "B5"
    RC = f"'Cost rules'!$A$5:$A${r_last}"
    def rcol(col): return f"'Cost rules'!${col}$5:${col}${r_last}"

    # All pockets
    ws_a["A1"] = "All pockets: who builds each one, and what it costs"; ws_a["A1"].font = f_title
    ws_a["A2"] = ("Builder is Opus 5.5 or Sonnet 5.5, both at extra effort (xhigh). Sonnet builds only after its kind passes its trial "
                  "(Rule 2; K1 = code under Opus tests, K2 = edits from exact text) and goes back to Opus at the first miss (Rule 34). "
                  "Rows from P001 to P004 copy plan/04 (blue). Done rows cost 0: their cost is in the meter.")
    ws_a["A2"].font = f_norm
    ah = ["Pocket", "Phase", "Wave", "Unit", "Unit (or phase) has crucial pockets", "Title", "Status", "Kind", "Level", "Tag",
          "Counts in Rule 32 band", "Builder (extra effort)", "Sonnet trial", "Reviewer", "Rule code", "Low $", "High (cap) $",
          "Practical $", "Max $ (trial fails)", "Why"]
    header(ws_a, 4, ah, [13, 7, 7, 8, 9, 46, 8, 15, 6, 10, 9, 34, 26, 22, 10, 9, 10, 10, 10, 60])
    first = 5
    for i, r in enumerate(out):
        x = first + i
        band = "yes" if r["tag"] in ("head", "head-band", "hands") and r["status"] != "done" else "no"
        vals = [r["id"], r["phase"], r["wave"], r["unit"], r["unit_crucial"], r["title"], r["status"], r["kind"], r["level"],
                r["tag"], band, r["builder"], r["trial"], r["reviewer"], r["code"]]
        for j, v in enumerate(vals, 1): ws_a.cell(row=x, column=j, value=v).font = f_norm
        upf = lambda col: (f'+IF(AND($I{x}="L2",OR($H{x}="ordinary code",$H{x}="tool script",$H{x}="tool run"),$G{x}<>"done"),'
                           f'INDEX({rcol(col)},MATCH("UP-L2",{RC},0)),0)')
        if r["code"] in ("plan 04", "done"):
            for j, v, col in ((16, r["base"][0], "I"), (17, r["base"][1], "J"), (19, r["base"][2], "K")):
                c = ws_a.cell(row=x, column=j, value=f"={v}{upf(col)}"); c.font = f_in; c.number_format = money2
        else:
            for j, col in ((16, "I"), (17, "J"), (19, "K")):
                c = ws_a.cell(row=x, column=j, value=f'=IF($G{x}="done",0,INDEX({rcol(col)},MATCH($O{x},{RC},0)){upf(col)})')
                c.font = f_link; c.number_format = money2
        c = ws_a.cell(row=x, column=18, value=f"=P{x}+Summary!$C$9*(Q{x}-P{x})"); c.font = f_norm; c.number_format = money2
        ws_a.cell(row=x, column=20, value=r["why"]).font = f_norm
    a_last = first + len(out) - 1
    ws_a.freeze_panes = "B5"; ws_a.auto_filter.ref = f"A4:T{a_last}"
    def acol(col): return f"'All pockets'!${col}${first}:${col}${a_last}"

    # Phase wise
    phases = sorted({r["phase"] for r in out})
    ws_p["A1"] = "Phase costs in build order. " + SNAPSHOT
    ws_p["A1"].font = f_title
    ws_p["A2"] = "Low = everything goes right the first time. Practical = the most likely cost (Summary C9 sets where it sits between low and cap). Max = every cap reached and the Sonnet trials failed."
    ws_p["A2"].font = f_norm
    ph_h = ["Phase", "Wave", "Units", "Pockets", "Done", "Open", "Opus builds (open)", "Sonnet builds (open)", "Retire candidates",
            "Head's work low $", "Head's work cap $", "Low $", "Practical $", "Max $", "Cumulative practical $", "Budget left after (practical) $",
            "Cumulative low $", "Budget left after (low) $"]
    header(ws_p, 4, ph_h, [8, 8, 16, 8, 7, 7, 9, 9, 9, 10, 10, 10, 11, 10, 12, 13, 11, 13])
    p_first = 5
    for i, ph in enumerate(phases):
        x = p_first + i
        units = sorted({r["unit"] for r in out if r["phase"] == ph and re.match(r"[A-Z]\d{2}$", r["unit"])})
        label = ", ".join(units) if units else ("wave gate" if ph in GATES else "launch" if ph == "P100" else "foundation")
        ws_p.cell(row=x, column=1, value=ph).font = f_norm
        ws_p.cell(row=x, column=2, value=wave(ph)).font = f_norm
        ws_p.cell(row=x, column=3, value=label).font = f_norm
        fx = {4: f'=COUNTIFS({acol("B")},$A{x})', 5: f'=COUNTIFS({acol("B")},$A{x},{acol("G")},"done")', 6: f"=D{x}-E{x}",
              7: f'=COUNTIFS({acol("B")},$A{x},{acol("G")},"<>done",{acol("L")},"Opus*",{acol("H")},"<>retire candidate")',
              8: f'=COUNTIFS({acol("B")},$A{x},{acol("G")},"<>done",{acol("L")},"Sonnet*")',
              9: f'=COUNTIFS({acol("B")},$A{x},{acol("H")},"retire candidate",{acol("G")},"<>done")',
              10: f'=INDEX({rcol("I")},MATCH("{overhead(ph)}",{RC},0))', 11: f'=INDEX({rcol("J")},MATCH("{overhead(ph)}",{RC},0))',
              12: f'=SUMIFS({acol("P")},{acol("B")},$A{x})+J{x}', 13: f'=SUMIFS({acol("R")},{acol("B")},$A{x})+J{x}+Summary!$C$9*(K{x}-J{x})',
              14: f'=SUMIFS({acol("S")},{acol("B")},$A{x})+K{x}',
              15: f"=M{x}" if i == 0 else f"=O{x-1}+M{x}", 16: f"=Summary!$C$7-O{x}",
              17: f"=L{x}" if i == 0 else f"=Q{x-1}+L{x}", 18: f"=Summary!$C$7-Q{x}"}
        for j, f in fx.items():
            c = ws_p.cell(row=x, column=j, value=f); c.font = f_link if j in (10, 11, 16, 18) else f_norm
            c.number_format = num if j <= 9 else money
        if i % 2:
            for j in range(1, 19): ws_p.cell(row=x, column=j).fill = fill_band
    p_last = p_first + len(phases) - 1
    tx = p_last + 1
    ws_p.cell(row=tx, column=1, value="Total").font = f_bold
    for j in list(range(4, 10)) + list(range(10, 15)):
        L_ = get_column_letter(j)
        c = ws_p.cell(row=tx, column=j, value=f"=SUM({L_}{p_first}:{L_}{p_last})"); c.font = f_bold; c.number_format = num if j <= 9 else money
    ws_p.freeze_panes = "B5"
    def pcol(col): return f"'Phase wise'!${col}${p_first}:${col}${p_last}"

    # Wave wise
    ws_w["A1"] = "Wave costs. " + SNAPSHOT
    ws_w["A1"].font = f_title
    wh = ["Wave", "What it builds", "Phases", "God's Plan cap $", "Low $", "Practical $", "Max $", "Practical ÷ cap", "Cumulative practical $", "Budget left after (practical) $"]
    header(ws_w, 3, wh, [8, 34, 12, 12, 10, 11, 10, 10, 13, 15])
    w_first = 4
    for i, (w, a, b) in enumerate(WAVES):
        x = w_first + i
        vals = [w, WAVE_NAME[w], f"P{a:03d} to P{b:03d}" if a != b else f"P{a:03d}", CAPS[w]]
        for j, v in enumerate(vals, 1):
            c = ws_w.cell(row=x, column=j, value=v); c.font = f_in if j == 4 else f_norm
            if j == 4: c.number_format = money
        for j, col in ((5, "L"), (6, "M"), (7, "N")):
            c = ws_w.cell(row=x, column=j, value=f'=SUMIFS({pcol(col)},{pcol("B")},$A{x})'); c.font = f_link; c.number_format = money
        c = ws_w.cell(row=x, column=8, value=f"=IF(D{x}=0,0,F{x}/D{x})"); c.font = f_norm; c.number_format = '0.0"x"'
        c = ws_w.cell(row=x, column=9, value=f"=F{x}" if i == 0 else f"=I{x-1}+F{x}"); c.font = f_norm; c.number_format = money
        c = ws_w.cell(row=x, column=10, value=f"=Summary!$C$7-I{x}"); c.font = f_link; c.number_format = money
    w_last = w_first + len(WAVES) - 1
    x = w_last + 1
    ws_w.cell(row=x, column=1, value="Reserve").font = f_norm
    c = ws_w.cell(row=x, column=4, value=1078); c.font = f_in; c.number_format = money
    x += 1
    ws_w.cell(row=x, column=1, value="Total").font = f_bold
    for j in (4, 5, 6, 7):
        L_ = get_column_letter(j)
        c = ws_w.cell(row=x, column=j, value=f"=SUM({L_}{w_first}:{L_}{x-1})"); c.font = f_bold; c.number_format = money
    ws_w.cell(row=x + 2, column=1, value="God's Plan's caps add up to $8,922 plus a $1,078 reserve (GODS-PLAN.md Rule 21). They were a first reading of the roadmap, to be corrected after wave 0 and wave 1.").font = f_norm

    # Summary
    s = ws_s
    s.column_dimensions["A"].width = 3; s.column_dimensions["B"].width = 58; s.column_dimensions["C"].width = 16; s.column_dimensions["D"].width = 70
    s["B1"] = "Tribe: who builds every pocket, and what the whole build costs"; s["B1"].font = f_title
    s["B2"] = SNAPSHOT + " Blue = input, yellow = key lever."
    s["B2"].font = f_norm
    s["B4"] = "Inputs"; s["B4"].font = f_bold
    rows_in = [(5, "Original budget $", budget, money, SNAPSHOT),
               (6, "Spent by 12 Dec 2026 $", spent, money2, "Measured: the session meter at 16:41 IST, 12 Dec 2026, less the 10 Dec starting reading."),
               (7, "Balance on 12 Dec 2026 $", "=C5-C6", money, ""),
               (8, "Of which Rule 25's reserve, for defects only $", 1078, money, "D-226's budget stop: ordinary work stops at $8,922 of spend; the reserve is never for a method that wandered."),
               (9, "Practical point (0 = low, 1 = cap)", pp, "0.00", "Inferred: this week nearly every pocket had one major finding and one fix round, so the middle of each band is the honest guess.")]
    for r_, lab, v, fmt, note in rows_in:
        s.cell(row=r_, column=2, value=lab).font = f_norm
        c = s.cell(row=r_, column=3, value=v); c.number_format = fmt
        c.font = f_norm if isinstance(v, str) else f_in
        if r_ == 9: c.fill = fill_key
        s.cell(row=r_, column=4, value=note).font = f_norm
    done = sum(row["status"] == "done" for row in out)
    s["B11"] = f"The whole build ({len(out):,} pockets; {done:,} done)"
    s["B11"].font = f_bold
    tot = [(12, "Minimum: everything right the first time $", f"='Phase wise'!L{tx}", money, "Sum of every low end. Close to God's Plan's own targets."),
           (13, "Practical: the most likely cost $", f"='Phase wise'!M{tx}", money, "Each pocket at the practical point between low and cap."),
           (14, "Maximum: every cap reached, Sonnet trials failed $", f"='Phase wise'!N{tx}", money, "The caps stop any pocket from going past this."),
           (15, "Practical cost minus budget left $", "=C13-C7", '$#,##0;-$#,##0;-', "Positive = short of money at the practical cost."),
           (16, "Minimum cost minus budget left $", "=C12-C7", '$#,##0;-$#,##0;-', ""),
           (18, "Phases fully paid for at the practical cost", f'=COUNTIF({pcol("P")},">=0")', num, "Counted in build order, P001 first."),
           (19, "Last phase paid for at the practical cost", f'=IF(C18=0,"none",INDEX({pcol("A")},C18))', "@", ""),
           (20, "Its wave", f'=IF(C18=0,"-",INDEX({pcol("B")},C18))', "@", ""),
           (21, "Phases fully paid for at the minimum cost", f'=COUNTIF({pcol("R")},">=0")', num, ""),
           (22, "Last phase paid for at the minimum cost", f'=IF(C21=0,"none",INDEX({pcol("A")},C21))', "@", ""),
           (23, "Last phase paid for at the practical cost, reserve kept", f'=IF(COUNTIF({pcol("O")},"<="&(C7-C8))=0,"none",INDEX({pcol("A")},COUNTIF({pcol("O")},"<="&(C7-C8))))', "@", "Ordinary work only, as D-226's budget stop allows.")]
    for r_, lab, v, fmt, note in tot:
        s.cell(row=r_, column=2, value=lab).font = f_bold if r_ in (12, 13, 14) else f_norm
        c = s.cell(row=r_, column=3, value=v); c.number_format = fmt; c.font = f_link
        s.cell(row=r_, column=4, value=note).font = f_norm
    s["B24"] = "Who builds (open pockets)"; s["B24"].font = f_bold
    band = acol("K"); stat = acol("G"); bld = acol("L"); kind_ = acol("H"); tag = acol("J")
    who = [(25, "Open pockets", f'=COUNTIFS({stat},"<>done")', num, ""),
           (26, "Built by Opus 5.5 (extra effort)", f'=COUNTIFS({stat},"<>done",{bld},"Opus*",{kind_},"<>retire candidate")', num, "Crucial pockets, tool scripts, documented reads, the hardest others, and all head work."),
           (27, "Built by Sonnet 5.5 (extra effort), after its trial", f'=COUNTIFS({stat},"<>done",{bld},"Sonnet*")', num, "K1: code under Opus tests. K2: edits from exact text."),
           (28, "Retire candidates (a short note only)", f'=COUNTIFS({stat},"<>done",{kind_},"retire candidate")', num, "Earlier decisions already moved their work (D-181, D-190, D-218 and others)."),
           (29, "Build pockets (Rule 32 counts these)", f'=COUNTIFS({band},"yes")', num, "Aim, converge, reviews and retire notes are outside the count."),
           (30, "Opus share of build pockets (Rule 32: 28% to 32%)", f'=IF(C29=0,0,COUNTIFS({band},"yes",{bld},"Opus*")/C29)', pct, "Judged on the finished build (D-214)."),
           (31, "Sonnet share of build pockets", "=1-C30", pct, "")]
    for r_, lab, v, fmt, note in who:
        s.cell(row=r_, column=2, value=lab).font = f_norm
        c = s.cell(row=r_, column=3, value=v); c.number_format = fmt; c.font = f_link
        s.cell(row=r_, column=4, value=note).font = f_norm
    s["B33"] = "How the plan saves money without cutting quality"; s["B33"].font = f_bold
    notes = ["Each phase is built as one unit: one aim, task lines built in slices, one fold. Most of this week's waste was one full ceremony per pocket.",
             "Three check levels (proposed D-226): L1 crucial gets tests first, planted defects and both lens pairs; L2 ordinary gets tests first and one review; L3 docs and edits get one review.",
             "Every pocket has a cap (its high end). At the cap it stops and the head rules (Rule 22's stop switch, tightened).",
             "Sonnet 5.5 builds only behind Opus tests or exact text, after a trial of 3 jobs with two Opus reviewers each (Rules 2, 33, 34).",
             "A forecast after every unit: the measured cost goes into plan/cost-ledger.csv and these bands are corrected after wave 0 and wave 1 (Rule 21)."]
    for i, n in enumerate(notes):
        s.cell(row=34 + i, column=2, value=f"{i+1}. {n}").font = f_norm
        s.merge_cells(start_row=34 + i, start_column=2, end_row=34 + i, end_column=4)
    s["B40"] = "Labels"; s["B40"].font = f_bold
    labels = ["Measured: the meter, and this week's pocket costs (P001-A.C about $25, A.E about $70, A.N about $45, M and T about $19).",
              "Documented: prices per million tokens. Opus 5.5 $4 in, $20 out; Sonnet 5.5 $2 in, $10 out (claude-api skill, read 12 Dec 2026).",
              "Inferred: every band. They assume the one-unit-per-phase method of plan/04, which has not been measured yet.",
              "Guessed: the practical point and the head's work per phase. Wave 0 measures them."]
    for i, n in enumerate(labels):
        s.cell(row=41 + i, column=2, value=n).font = f_norm
        s.merge_cells(start_row=41 + i, start_column=2, end_row=41 + i, end_column=4)
    for ws in (s, ws_p, ws_w, ws_r):
        for row in ws.iter_rows():
            for c in row:
                if c.font is None or c.font.name != A: c.font = Font(name=A, bold=c.font.bold if c.font else False)
    return wb

def markdown(out, tt, budget, spent, pp, share):
    left = budget - spent
    lo, pr, mx = (sum(t[k] for t in tt) for k in ("low", "practical", "max"))
    opn = [r for r in out if r["status"] != "done"]
    n_opus = sum(r["builder"].startswith("Opus") and r["kind"] != "retire candidate" for r in opn)
    n_son = sum(r["builder"].startswith("Sonnet") for r in opn)
    n_ret = sum(r["kind"] == "retire candidate" for r in opn)
    def last_paid(key, limit=None):
        run, last = 0, "none"
        for t in tt:
            run += t[key]
            if run > (left if limit is None else limit): break
            last = t["phase"] + " (" + t["wave"] + ")"
        return last
    balance = f"The balance at 16:41 IST was ${left:,.0f} (${budget:,.0f} less ${spent:,.2f})."
    L = ["# Who builds every pocket, and what the whole build costs (12 Dec 2026)", "",
         "Written by `plan/tools/builders-plan.py` from `plan/progress.csv`, `plan/crucial-units.csv` and `plan/04-builders-P001-P004.md`.",
         "Do not edit by hand: change a band in the script's rules and run it again. Every row is in `plan/05-builders-all.csv`.",
         "The owner's workbook is the same plan with formulas: `python3 plan/tools/builders-plan.py --xlsx <file>`.", "",
         "## The three numbers",
         f"- {SNAPSHOT} {balance}",
         f"- Minimum, everything right the first time: ${lo:,.0f}. It reaches {last_paid('low')} within the budget.",
         f"- Practical, the most likely cost: ${pr:,.0f}. It reaches {last_paid('practical')} within the budget.",
         f"- Maximum, every cap reached and the Sonnet trials failed: ${mx:,.0f}.",
         f"- Keeping Rule 25's $1,078 reserve for defects only (D-226's budget stop), ordinary work at the practical cost reaches {last_paid('practical', left - 1078)}.",
         f"- Practical sits at {pp:.2f} of the way from low to cap in every row [guessed; wave 0 measures it].", "",
         "## Who builds",
         f"- Open pockets: {len(opn):,}. Opus 5.5 (extra effort): {n_opus:,}. Sonnet 5.5 (extra effort), after its trial: {n_son:,}. Retire candidates: {n_ret}.",
         f"- Opus share of build pockets: {share:.1%}, inside Rule 32's 28% to 32%. Aim, converge, reviews and retire notes are outside the count.",
         "- Opus builds every crucial pocket (`plan/crucial-test.md`), every tool script (D-210), every documented read (D-224) and the hardest others.",
         "- In a feature unit: migration, row security and contracts are always Opus. A unit with crucial pockets adds its rule, second-account, retry, race, adversarial and outbox tests.",
         "- Sonnet builds behind Opus tests (K1) or exact text (K2), only after 3 trial jobs with two Opus reviewers each, and goes back to Opus at the first miss (Rules 2, 33, 34).",
         "- At each unit's A.C (change plan) the head confirms the Opus list. A promoted pocket stays inside its row's max.", "",
         "## Wave by wave", "",
         "| Wave | God's Plan cap | Low | Practical | Max | Practical ÷ cap |", "|---|---|---|---|---|---|"]
    for w, a, b in WAVES:
        ts = [t for t in tt if t["wave"] == w]
        wl, wp, wm = (sum(t[k] for t in ts) for k in ("low", "practical", "max"))
        L.append(f"| {w if w == WAVE_NAME[w] else w + " " + WAVE_NAME[w]} | ${CAPS[w]:,} | ${wl:,.0f} | ${wp:,.0f} | ${wm:,.0f} | {wp / CAPS[w]:.1f}x |")
    L += [f"| Total | $8,922 + $1,078 reserve | ${lo:,.0f} | ${pr:,.0f} | ${mx:,.0f} | |", "",
          "## What this means",
          "- The low ends sit near God's Plan's own targets (Rule 22) plus Rules 63 and 69 on all code (D-226). Even the minimum is above the budget left, and it has never been reached yet.",
          "- At the practical cost the budget pays for a little under half the build. Lighter checking is already counted, so the rest needs a measured method change or more budget, which is the owner's decision (D-226's budget stop).",
          "- Order of work stays God's Plan's: wave by wave, each phase one unit, each pocket capped at its high end, a forecast after every unit (Rule 21).",
          "- After wave 0 and wave 1 the bands are corrected from `plan/cost-ledger.csv`, and the owner gets the new three numbers.", "",
          "## Labels",
          "- Measured: the meter; this week's pocket costs (P001-A.C about $25, A.E about $70, A.N about $45, M and T about $19).",
          "- Documented: prices per million tokens, Opus 5.5 $4 in and $20 out, Sonnet 5.5 $2 in and $10 out (claude-api skill, 12 Dec 2026).",
          "- Inferred: every band; they assume plan/04's one-unit-per-phase method, not yet measured.",
          "- Guessed: the practical point and the head's work per phase.", ""]
    return "\n".join(L)

def csv_bytes(out: Iterable[Mapping[str, object]]) -> bytes:
    stream = io.StringIO(newline="")
    writer = csv.DictWriter(stream, fieldnames=COLS)
    writer.writeheader()
    writer.writerows({key: row[key] for key in COLS} for row in out)
    return stream.getvalue().encode("utf-8")


def cells(
    rows: Iterable[Iterable[Cell | ReadOnlyCell]],
) -> Iterator[tuple[str, str, object]]:
    # A blank string comes back from an XLSX round trip as an empty cell.
    for row in rows:
        for cell in row:
            if cell.value in (None, ""):
                continue
            yield cell.coordinate, cell.data_type, cell.value


def same_cells(expected: Workbook, actual: Workbook) -> bool:
    if actual.sheetnames != expected.sheetnames:
        return False
    for left, right in zip(actual, expected, strict=True):
        pairs = zip_longest(cells(left.iter_rows()), cells(right.iter_rows()))
        if any(a != b for a, b in pairs):
            return False
    return True


def matches_workbook(path: Path, expected: Workbook) -> bool:
    try:
        with path.open("rb") as stream, closing(load_workbook(stream, read_only=True)) as actual:
            return same_cells(expected, actual)
    except (BadZipFile, OSError, KeyError, ValueError, SyntaxError, IndexError, TypeError):
        return False


def matches_bytes(path: Path, expected: bytes) -> bool:
    try:
        return path.read_bytes() == expected
    except OSError:
        return False


def output(
    args: argparse.Namespace, files: list[tuple[str, Path, bytes]], book: Workbook | None
) -> None:
    if args.check:
        stale = [name for name, path, data in files if not matches_bytes(path, data)]
        if book is not None and not matches_workbook(args.xlsx, book):
            stale.append("workbook")
        if stale:
            sys.exit("Plan 05 drift: " + ", ".join(stale))
        return
    for _, path, data in files:
        path.write_bytes(data)
    if book is not None:
        book.save(args.xlsx)


def options() -> argparse.Namespace:
    parser = argparse.ArgumentParser(allow_abbrev=False)
    parser.add_argument("--xlsx", type=Path, help="also generate or check this workbook")
    parser.add_argument("--check", action="store_true", help="compare outputs without writing")
    return parser.parse_args()


def main(args: argparse.Namespace) -> None:
    out = build()
    tt = totals(out, PRACTICAL)
    opn = [r for r in out if r["status"] != "done"]
    bandr = [r for r in opn if r["tag"] in ("head", "head-band", "hands")]
    share = sum(r["builder"].startswith("Opus") for r in bandr) / len(bandr)
    if not args.check:
        print(
            f"pockets {len(out)} open {len(opn)}; low ${sum(t['low'] for t in tt):,.0f} "
            f"practical ${sum(t['practical'] for t in tt):,.0f} max ${sum(t['max'] for t in tt):,.0f}; "
            f"left ${BUDGET - SPENT:,.0f}; Opus share of build pockets {share:.1%}"
        )
    files = [
        ("CSV", ROOT / "plan/05-builders-all.csv", csv_bytes(out)),
        (
            "Markdown",
            ROOT / "plan/05-builders-all.md",
            markdown(out, tt, BUDGET, SPENT, PRACTICAL, share).encode("utf-8"),
        ),
    ]
    book = workbook(out, BUDGET, SPENT, PRACTICAL) if args.xlsx is not None else None
    output(args, files, book)


if __name__ == "__main__":
    args = options()
    if args.xlsx is not None:
        try:
            from openpyxl import Workbook, load_workbook
            from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
            from openpyxl.utils import get_column_letter
        except ImportError as error:
            raise SystemExit("--xlsx requires openpyxl") from error

    main(args)
