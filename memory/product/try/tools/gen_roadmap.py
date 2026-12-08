#!/usr/bin/env python3
"""Generate the Tribe 100-phase roadmap from the TRY books' digests (E3, 2026-12-07).
Outputs /app/memory/product/try/ROADMAP-100.md and phases/P001..P100.md.
Every feature pocket is filled from the verbatim ED03 index + V3 digests; nothing is invented."""
import json, re, os
T = "/app/memory/product/try"
ix = json.load(open(f"{T}/digest/ED03-index.json"))
v3 = json.load(open(f"{T}/digest/V3-index.json"))
UNITS = {u["id"]: u for u in v3["units"]}
STEPS = {s["step"]: s for s in v3["steps"]}
B = "/app/memory/product/sources/books/"

def load(book):
    t = open(B + book + ".txt").read()
    parts = re.split(rf"\n=== {book} PAGE (\d{{4}}) ===\n", t)
    return {int(parts[i]): parts[i + 1] for i in range(1, len(parts), 2)}
E = load("ED03_ENGINEERING"); VE = load("V3_TRY02_ENGINEERING")

def clean(p):
    p = re.sub(r"[ \t]{2,}", " ", p); p = re.sub(r"\n\s*\n+", "\n", p)
    return [l.strip() for l in p.strip().split("\n") if l.strip()]

# ---- ED03 feature -> V3 units / steps (title match + E3 semantic match, D-127) ----
V3MAP = {
 "A01": ["S12"], "A02": ["S13", "S24"], "A03": ["S14"], "A04": ["S15"], "A05": ["S16", "S01", "S08"],
 "A06": ["S17"], "A07": ["S18"], "A08": ["S19"], "A09": ["S20"], "A10": ["S21"], "A11": ["S22"], "A12": ["S23"],
 "B01": ["V13"], "B02": ["V14"], "B03": ["M22"], "B04": ["V15", "V08"], "B05": ["V16", "S02"], "B06": ["V17"],
 "B07": ["V18"], "B08": ["V19", "V09", "V01"], "B09": ["V20", "V02"], "B10": ["V21", "V07"], "B11": ["V22", "V06"],
 "B12": ["V23"], "B13": ["V24"], "B14": ["V25"], "B15": ["M25", "S10"],
 "C01": ["T11", "T01"], "C02": ["T12", "L02"], "C03": ["R24", "R14", "M11"], "C04": ["T13", "T02"],
 "C05": ["T14", "S05"], "C06": ["T15", "S04", "S06"], "C07": ["M20", "M13", "T07"], "C08": ["T16", "M10"],
 "C09": ["T17", "T09"], "C10": ["T18", "T08"], "C11": ["T19", "T08"], "C12": ["T20", "T05"], "C13": ["T21", "T03"],
 "C14": ["T03"], "C15": ["T22"],
 "D01": ["L17"], "D02": ["L18"], "D03": ["L19", "L01"], "D04": ["L20", "L03"], "D05": ["L21", "L04"], "D06": ["L22"],
 "D07": ["L23"], "D08": ["L24"], "D09": ["L25"], "D10": ["L26", "V03"], "D11": ["L27", "V03"], "D12": ["L28"],
 "D13": ["L29"], "D14": ["L30"], "D15": ["L31", "V11"], "D16": ["L32", "V05"], "D17": ["L33"], "D18": ["L34"],
 "D19": ["L35"], "D20": ["L36"], "D21": ["L37"], "D22": ["L38"], "D23": ["L39"], "D24": ["L40"],
 "E01": ["R19", "R05"], "E02": ["R20", "R11"], "E03": ["R21"], "E04": ["R22", "R13"], "E05": ["R23", "R14"],
 "E06": ["R12", "R01"], "E07": ["R08", "R02"], "E08": ["R04", "R17", "R07"], "E09": ["R09", "R25"], "E10": ["S09"],
 "E11": ["R18"],
 "F01": ["M19", "M10"], "F02": ["M21"], "F03": ["M01", "M12"], "F04": ["M02", "M04"], "F05": ["M03", "M09"],
 "F06": ["M07", "M08"], "F07": ["M05", "M14"], "F08": ["M15"], "F09": ["M15", "T23"], "F10": ["M16", "M17"],
 "G01": ["T23"], "G02": ["T24"], "G03": ["T25"], "G04": ["T24", "S22"], "G05": ["T26"], "G06": ["T27"],
 "G07": ["T28"], "G08": ["T29"], "G09": ["T23", "S06"], "G10": ["T30"], "G11": ["T30", "T15"], "G12": ["T31"],
 "G13": ["S24"], "G14": ["S25"], "G15": ["T32"], "G16": ["T33"], "G17": ["T22", "T24"], "G18": ["V12", "M17"],
 "G19": ["S07", "T10"], "G20": ["V10", "V12"], "G21": ["T10", "V11"], "G22": ["T34", "T31"], "G23": ["T35", "S11"],
 "G24": ["T23", "M15"],
}
STEPMAP = {
 "A01": [1], "A02": [2], "A03": [2], "A05": [5], "G14": [3], "B01": [7], "B05": [7], "B04": [8], "B07": [9], "B08": [9],
 "B13": [10], "B09": [11, 12], "C06": [11, 26], "A11": [12], "D03": [13], "D04": [13], "D05": [14], "D06": [15, 23],
 "D07": [15, 23], "D09": [16], "D10": [16], "D12": [17], "D14": [17], "D15": [17], "D16": [18], "D17": [18],
 "D19": [19], "D21": [19, 31], "G02": [20], "G09": [20], "G03": [20], "C01": [21], "C02": [22], "C04": [24, 25],
 "C12": [25, 29], "C08": [26], "C05": [27], "C10": [28], "D23": [28, 31], "C09": [29], "G22": [30], "G18": [31],
 "G23": [32], "E09": [33], "E05": [33, 35], "E10": [34], "C03": [35], "F01": [36], "C07": [36], "G19": [6],
 "G15": [4], "G16": [4],
}

# Lucid UI (Galaxy Glass) elements per feature: GALAXY-GLASS.md sections 5-7 (D-150)
UI_MAP = {
 "A01": "Tilt Card, Text Reveal, Skeleton, glass cover sheet", "A02": "Step Track, Morph, Toast, Focus Ring", "A03": "Step Track, Confirm Dialog",
 "A04": "Avatar Stack, Toast, Focus Ring", "A05": "Step Track, Checklist, Plan Picker, Confirm Dialog", "A06": "Orbit (signature), Tilt Card, Switch",
 "A07": "Tab Bar, Stories, Mini Player, Skeleton, Layout Swap, Click-through tour", "A08": "Quick Search, Radar, Skeleton", "A09": "Like→save, Swipe Actions, Drag to Sort, Tab Rail, Toast",
 "A10": "Alert Badge, Swipe Actions, Switch, Toast", "A11": "Theme Switch, Pull Cord, A11y Check, Type Pairing, Focus Ring", "A12": "Skeleton, Breath Rings, Toast",
 "B01": "Morph (+ to menu), Swipe Actions, Toast", "B02": "Confirm Dialog, Smart Tooltip", "B03": "Cover Flow, Swipe Deck, Upload",
 "B04": "Upload, Progress Ring, Toast", "B05": "Like, Mini Player, Elastic Slider", "B06": "Elastic Slider, Bulge Volume, Morph",
 "B07": "Arc Breath, Alert Badge", "B08": "Arc Breath, Breath Rings, Progress Ring", "B09": "Morph, Elastic Slider, Bulge Volume, Mini Player",
 "B10": "Text Reveal, Alignment, Segmented", "B11": "Tilt Card, Cover Flow, Glow Border (selected)", "B12": "Wave Bars, Confirm Dialog",
 "B13": "Step Track, Checkout Steps, Toast", "B14": "Confirm Dialog, Swipe Actions", "B15": "creator-insight dashboard look, Line/Bar/Donut charts, Count Up",
 "C01": "Step Track, Checklist", "C02": "Notch Slider, Plan Picker, Magnetic", "C03": "Plan Picker, Magnetic, Cover Flow",
 "C04": "Checkout Steps, Face ID (biometric), Magnetic, Toast; solid glass at 92% or more for money", "C05": "Cart Badge, Accordion, Toast", "C06": "Morph (lock→play), Glow Border (unlocked), Skeleton",
 "C07": "Plan Picker, Switch, Confirm Dialog", "C08": "creator-insight look, Count Up, Line Chart", "C09": "Step Track, Face ID, Progress Ring",
 "C10": "Step Track, Confirm Dialog, Toast", "C11": "Step Track, Accordion", "C12": "staff-console look, Bar Chart",
 "C13": "Accordion, Donut Chart, Count Up", "C14": "Notch Slider, Value Slider, Switch, Progress Ring", "C15": "Step Track, Message",
 "D01": "Quick Search, Like (vote), Toast", "D02": "Orbit, Tilt Card, Star Rating (display)", "D03": "Step Track, Checklist, Notch Slider (price)",
 "D04": "Drag to Sort, Accordion, Progress Ring", "D05": "Segmented (Day/Week/Month), Quantity (seats), Value Slider", "D06": "Quantity, Count Up (seats left), Pulse Dots",
 "D07": "Magnetic, Checkout Steps, Toast", "D08": "Breath Orb, Switch, Toast", "D09": "Wave Bars (mic), Checklist, Breath Rings",
 "D10": "Pulse Dots, Ring Dots, Wave Bars, glass room controls", "D11": "Pulse Dots, Ring Dots, Marquee (live ticker)", "D12": "Message, Like (upvote), Alert Badge",
 "D13": "Layout Swap", "D14": "Swipe Actions, Confirm Dialog, staff-console moderator panel", "D15": "Heartbeat (connection), Breath Rings, Toast",
 "D16": "Confirm Dialog, Pulse Dots (REC)", "D17": "Elastic Slider, Cover Flow (chapters), Mini Player", "D18": "Upload, Progress Ring, Swipe Actions",
 "D19": "Upload, Step Track, Checklist", "D20": "Star Rating, Swipe Deck, Progress Ring", "D21": "Progress Ring, Count Up, Glow Border (certificate), Bounce (celebration only)",
 "D22": "Segmented, Breath Orb, Pulse Dots", "D23": "Step Track, Confirm Dialog, Toast", "D24": "Star Rating, Bar Chart",
 "E01": "Step Track, Tilt Card", "E02": "Cover Flow, Drag to Sort, Accordion", "E03": "Stories rail, Mini Player, Progress Ring",
 "E04": "Segmented, Smart Tooltip, Text Reveal (spoiler)", "E05": "Morph (lock), Plan Picker, Magnetic, glass unlock wall", "E06": "Tilt Card, Spring Card, Text Reveal, Glow Border",
 "E07": "Like, Elastic Slider, Morph, Swipe Deck (next episode), Mini Player", "E08": "staff-console look, Checklist", "E09": "Stories, Text Reveal, Tilt Card",
 "E10": "Morph (CTA), Magnetic", "E11": "creator-insight look, Line/Donut charts, Radar",
 "F01": "Plan Picker, Notch Slider (price), Step Track", "F02": "Message, Alert Badge", "F03": "Orbit, Magnetic, Plan Picker, Tilt Card",
 "F04": "Like, Cover Flow, Swipe Deck", "F05": "Morph (lock), Magnetic, Checkout Steps", "F06": "Pulse Dots, Ring Dots, Wave Bars",
 "F07": "Segmented, Breath Orb, Toast", "F08": "Message, Like, Swipe Actions", "F09": "staff-console look, Checklist, Kanban Move",
 "F10": "creator-insight look, Line Chart, Radar, Count Up",
 "G01": "Accordion, Text Reveal", "G02": "Step Track, Confirm Dialog, Toast, Kanban Move (staff)", "G03": "staff-console look, Pulse Dots (urgent)",
 "G04": "staff-console look, Segmented, Kanban Move", "G05": "Step Track, Message, Accordion", "G06": "Step Track, Confirm Dialog",
 "G07": "Alert Badge, Confirm Dialog", "G08": "staff-console look, Pulse Dots", "G09": "Swipe Actions, Confirm Dialog, Toast",
 "G10": "Switch, Accordion, Confirm Dialog", "G11": "Progress Ring, Step Track, Toast", "G12": "Confirm Dialog, Step Track, Count Up (days left)",
 "G13": "Face ID, Step Track, Alert Badge", "G14": "Swipe Actions, Face ID, Confirm Dialog", "G15": "staff-console look, Switch",
 "G16": "staff-console look, Accordion", "G17": "Quick Search, Message, Accordion", "G18": "creator-insight and staff looks, Line/Bar charts",
 "G19": "staff-console look, Switch, Confirm Dialog", "G20": "staff-console look, Radar, Line Chart", "G21": "Toast, Alert Badge, Marquee (status banner)",
 "G22": "staff-console look, Progress Ring", "G23": "staff-console look, Checklist", "G24": "Confirm Dialog, Step Track, Swipe Actions",
}
assert len(UI_MAP) == 111

LIFECYCLE = {}  # owner feature -> (table.col, page)
for n in range(956, 976):
    L = clean(E[n]); m = re.search(r"OWNER ([A-G]\d\d)", L[0])
    lc = next((l for l in L if l.startswith("LIFECYCLE / ")), "")
    if m: LIFECYCLE.setdefault(m[1], []).append((lc.replace("LIFECYCLE / ", "").lower(), n))

def decision(fid):
    s = ix[fid]["pages"].split("-")[0]; L = clean(E[int(s) + 1])
    d = next((l for l in L if l.startswith("DECISION /")), "")
    i = L.index(d) if d in L else -1
    extra = L[i + 1:i + 3] if i >= 0 else []
    return (d.replace("DECISION / ", "") + (" (" + "; ".join(extra) + ")" if extra else "")).strip()

def step_red(sn):
    L = clean(VE[STEPS[sn]["page"]])
    heads = [i for i, l in enumerate(L) if re.match(r"^(First test|Red test|Start red|Fail first|First failures|Make it fail|Make the race fail|First failing test|First failing case|First negative test|Break it first|Fail on a late write|Write the failing fixture|Prepare the denial|Test an interrupted commit|Accounting test|Test the mismatch|First failure|Seed an uncomfortable result|Red test|Falsify the rule|First failing trace|Start with an adversarial schedule|Begin red)$", l)]
    if not heads: return ""
    i = heads[0]; out = []
    for l in L[i + 1:]:
        if re.match(r"^[A-Z][a-z]+( [a-z]+){0,4}$", l) and len(l) < 34: break
        if "Session rules" in l: break
        out.append(l)
    return f"V3 Step {sn:02d} p{STEPS[sn]['page']} '{L[i]}': " + " ".join(out)

def refs(fid):
    u = [f"{x} {UNITS[x]['title']} (p{UNITS[x]['start']:03d}-{UNITS[x]['end']:03d})" for x in V3MAP.get(fid, []) if x in UNITS]
    s = [f"Step {n:02d} {STEPS[n]['title']} (p{STEPS[n]['page']})" for n in STEPMAP.get(fid, [])]
    return u, s

def ep_short(e):
    m = re.match(r"^(GET|POST|PUT|PATCH|DELETE) (\S+)", e); return f"{m[1]} {m[2]}" if m else e

def feature_pockets(fid, prefix=""):
    f = ix[fid]; s = int(f["pages"].split("-")[0]); u, st = refs(fid)
    t = f["tests"]; P = []
    def add(letter, text): P.append(f"- **{prefix}{letter}.** {text}")
    add("A", f"**Read and restate.**\n"
             f"  - Read ED03 Engineering and Product p{s:03d}–{s+7:03d}, every page of both books.\n"
             f"  - Read the V3 units {', '.join(u) or 'none'} and the steps {', '.join(st) or 'none'}.\n"
             f"  - Write `restatement.md` in 5–10 lines: what a person can do; R1–R{len(f['R'])}; what is out of scope; which existing behaviour must survive.\n"
             f"  - E3 approves it under owner delegation (D-122).")
    add("B", f"**Build or adopt.** Record the ED03 p{s+1:03d} decision: *{decision(fid) or 'see page'}*.\n"
             f"  - Any new dependency gets an approval file: exact version, licence, transitive dependencies, exit path and cost (V3 p040).\n"
             f"  - A test double stands in for any paid provider.")
    add("C", f"**Change plan.**\n"
             f"  - Tables: `{f['touches']}`.\n"
             f"  - Endpoints: {'; '.join(ep_short(e) for e in f['endpoints']) or 'see Reference p%03d' % (s+5)}.\n"
             f"  - Files to start from (Reference p{s+5:03d}), adapted to `/app/apps/api`, `/app/apps/worker`, `/app/mobile`, `/app/db/migrations`.\n"
             f"  - Build after: {f['build_after']}.")
    add("D", "**Contracts first.** One OpenAPI 3.1 operation per endpoint and method:\n"
             "  - request, responses, authorization and RFC 9457 errors with the exact refusal codes on the Reference page;\n"
             "  - an `Idempotency-Key` on every money, order and upload POST.\n"
             "  - Regenerate the typed client. `contract check` must return `[]`.")
    add("E", f"**RED, test 9 (migration).** {t.get('9','')}\n"
             "  - Write the test, run it and show it failing.")
    add("F", "**GREEN, migration.** Write the up and down migration for the feature's tables:\n"
             "  - RLS enabled and forced;\n"
             "  - least-privilege grants for `app_user` and `app_worker`;\n"
             "  - an index on every FK, filter and sort column;\n"
             "  - CHECK lists for every state;\n"
             "  - `revoke update, delete` on append-only tables.\n"
             "  - Run up, then down, then up on a copy with data.")
    add("G", f"**RED→GREEN, test 8 (row security).** {t.get('8','')}\n"
             "  - Use the real app role, pool of one, a forged and an expired claim.\n"
             "  - Expect zero rows and no error that leaks existence.")
    for L, k in zip("HIJKLMN", "1234567"):
        txt = t.get(k, "")
        kind = next((kk for kk in ["Second account", "Lost connection", "Expired permission", "Row security", "Retry", "Race", "Rule", "Migration", "Expired"] if txt.startswith(kk)), txt.split(" ")[0])
        add(L, f"**RED→GREEN, test {k} ({kind}).** {t.get(k,'')}\n"
               "  - Watch it fail for the right reason, then write the smallest code that passes.")
    red = "\n  - ".join(x for x in (step_red(n) for n in STEPMAP.get(fid, [])) if x)
    add("O", "**V3 adversarial cases.** Turn each into a failing test, then make it pass.\n"
             f"  - {red or ('Cases from the V3 unit(s) ' + ', '.join(V3MAP.get(fid, [])) + ' (their fault-injection and drill pages)')}")
    add("P", f"**Outbox effects.** Emit `{f['emits'] or 'none'}` in the same transaction as the change.\n"
             "  - The worker consumer re-reads current rows before acting and carries a deterministic operation key.\n"
             "  - Test a double delivery: one effect only.")
    lc = LIFECYCLE.get(fid)
    if lc:
        add("Q", "**Lifecycle enforcement.** " + "; ".join(f"`{a}` (ED03 p{b})" for a, b in lc) + ":\n"
                 "  - each allowed move happens exactly once when its trigger is sent twice;\n"
                 "  - any move not in the table is refused and leaves the row unchanged;\n"
                 "  - two racing triggers give one winner and one clear refusal;\n"
                 "  - every move writes who, why and the previous state to an append-only history.")
    else:
        add("Q", "**History and audit.**\n"
                 "  - State changes append who, why and the previous state.\n"
                 "  - Every staff read of these rows writes `audit_log` (G16) once G16 exists. Until then, the audit hook is a tested interface.")
    add("R", f"**Android screen 1** (Product p{s+5:03d}).\n"
             "  - Five states: loading, empty, ready, failed and access_changed.\n"
             "  - Use the exact words printed on the page, in English and Hindi.\n"
             "  - Parallel fetches; heavy modules lazy-loaded.\n"
             "  - Built **only from Galaxy Glass tokens and primitives** (`GALAXY-GLASS.md`), using this feature's lucid UI elements: "
             f"{UI_MAP.get(fid, '')}.")
    add("S", f"**Android screen 2 and the hard-moment copy** (Product p{s+5:03d}, 'Exact words for the hard moments').\n"
             "  - TalkBack labels and focus order are checked.\n"
             "  - Pass the Galaxy Glass checks: contrast lint on glass, tier fallbacks (full, lite, static), reduced motion, tap under 100 ms, animations under 300 ms.")
    add("T", "**Failure state #1** (verbatim block below). Show it on Android, capture a screenshot and assert the system behaviour.")
    add("U", "**Failure state #2.** Show it on Android, capture a screenshot and assert the system behaviour.")
    add("V", "**Failure state #3.** Show it on Android, capture a screenshot and assert the system behaviour.")
    add("W", "**Second account on the same device.**\n"
             "  - Sign-out and account switch clear this feature's drafts, pending uploads, query cache, signed links and push tokens.\n"
             "  - Partition by account and session generation.\n"
             "  - Prove it on Android with a late-response test (V3 p011).")
    add("X", "**Speed and lightness.**\n"
             "  - `EXPLAIN (ANALYZE, BUFFERS)` for every new query under the app role.\n"
             "  - No N+1; cursor pagination; no request waterfall.\n"
             "  - Record p95 latency and the first-screen bundle size, labelled measured.")
    add("Y", "**Converge.**\n"
             "  - Compare the code with the Brief, the Reference and the tests. Append a task for anything missing, and never rewrite the list.\n"
             "  - Run the full project suite. Report every failure by name.\n"
             "  - Output must be clean: no warnings.")
    add("Z", "**Evidence and close.**\n"
             "  - Evidence pack: change list, migration both ways, test record, failure screenshots, second-account proof.\n"
             "  - Founder-check script (six steps below), run by the tester, plus a checklist for the owner's real phones.\n"
             "  - Switch-off and rollback rehearsal.\n"
             "  - One commit and a `STATUS.md` update.")
    return P

def feature_header(fid):
    f = ix[fid]; s = int(f["pages"].split("-")[0]); u, st = refs(fid)
    R = "\n".join(f"  - **{k}** {v}" for k, v in f["R"].items())
    can = "\n".join(f"  - {c.lstrip('• ')}" for c in f["can"])
    oos = "\n".join(f"  - {c.lstrip('• ')}" for c in f["out_of_scope"])
    tests = "\n".join(f"  {k}. {v}" for k, v in f["tests"].items())
    fc = "\n".join(f"  {k}. {v}" for k, v in f["founder_check"].items())
    fs = "\n".join(f["failure_states"])
    return (f"### {fid} · {f['title']}\n"
            f"- **Source:** ED03 Engineering and Product p{s:03d}–{s+7:03d}; digest `digest/features/{fid}.md`.\n"
            f"  - Originally ED03 week {f['week']}; source {f['source'] or 'new'}.\n"
            f"- **V3:** {', '.join(u) or '—'}; steps: {', '.join(st) or '—'}.\n"
            f"  - Digests: `digest/v3-units/`, `digest/v3-steps/`.\n"
            f"- **A person can:**\n{can}\n"
            f"- **The system must enforce:**\n{R}\n"
            f"- **Out of scope here:**\n{oos}\n"
            f"- **Touches:** `{f['touches']}`\n"
            f"- **Emits:** `{f['emits']}`\n"
            f"- **Build after:** {f['build_after']}\n"
            f"- **Lucid UI (Galaxy Glass) elements for this feature:** {UI_MAP.get(fid, '')} (`GALAXY-GLASS.md` §5–§7)\n"
            f"- **The nine tests first (verbatim):**\n{tests}\n"
            f"- **Visible failure states (verbatim, Engineering p{s+6:03d}):**\n```\n{fs}\n```\n"
            f"- **Founder check, two phones (Product p{s+6:03d}):**\n{fc}\n")

# ---------------- phase list ----------------
PH = []
def ph(title, wave, kind, feats=(), extra=None): PH.append(dict(title=title, wave=wave, kind=kind, feats=list(feats), extra=extra or {}))
W = {0: "W0 Foundation", 1: "W1 Accounts and the first video", 2: "W2 The paywall and the ledger", 3: "W3 Classes: a recorded course",
     4: "W4 Classes: live batches", 5: "W5 Money out, money back, and the reviewers", 6: "W6 Micro-drama", 7: "W7 Fan club",
     8: "W8 Safety, privacy and release", 9: "W9 The finish list", 10: "Launch"}
for t in ["Preview proof and a safe freeze (POC)", "Monorepo, contracts and errors", "Database spine: roles, forced RLS, pool discipline, migrations",
          "Command spine: idempotency, outbox, worker, provider inbox, clock", "Test and evidence spine", "Android app shell: account partitions, five screen states, Hindi and English, accessibility"]:
    ph(t, 0, "foundation")
for fs in [["A02"], ["G16"], ["A03"], ["A04", "A06"], ["A05"], ["B01"], ["B04"], ["B05"], ["B07"], ["B08"], ["B09"], ["G14"]]: ph("", 1, "feature", fs)
ph("Wave 1 gate", 1, "gate")
for fs in [["C01", "C02"], ["C04"], ["C06"], ["C05"], ["C08"], ["C12"], ["B13"], ["B11", "A01"], ["G23"]]: ph("", 2, "feature", fs)
ph("Wave 2 gate", 2, "gate")
for fs in [["G10", "G09"], ["D03"], ["D02", "D18"], ["D04"], ["D07"], ["B10", "B06"], ["A07", "A10"]]: ph("", 3, "feature", fs)
ph("Wave 3 gate", 3, "gate")
for fs in [["D05"], ["D06"], ["D08", "D09"], ["D10"], ["D12", "D13"], ["D14", "D15"], ["D16", "D17"], ["D21"]]: ph("", 4, "feature", fs)
ph("Wave 4 gate", 4, "gate")
for fs in [["C09"], ["C10"], ["C11", "C15"], ["C13", "C14"], ["D23"], ["G15"], ["G01", "G17"], ["G02"], ["G04", "G05"], ["G03", "G08"]]: ph("", 5, "feature", fs)
ph("Wave 5 gate", 5, "gate")
for fs in [["E01", "E02"], ["B12", "E08"], ["C03"], ["E05"], ["E03", "E07"], ["E06", "E04"], ["E09", "E10"], ["E11"]]: ph("", 6, "feature", fs)
ph("Wave 6 gate", 6, "gate")
for fs in [["D11"], ["F01", "F09"], ["C07"], ["F03"], ["B03", "F04"], ["F05"], ["F07", "F06"], ["F08", "F02"], ["F10"]]: ph("", 7, "feature", fs)
ph("Wave 7 gate", 7, "gate")
for fs in [["G06"], ["G07"], ["G24"], ["G11", "G12"], ["G13"], ["G18"], ["G19"], ["G20"], ["G21", "G22"]]: ph("", 8, "feature", fs)
ph("Wave 8 gate and the public-launch gate rehearsal", 8, "gate")
for fs in [["A08"], ["A09"], ["A11"], ["A12"], ["B02"], ["B14"], ["B15"], ["D01"], ["D19"], ["D20"], ["D22"], ["D24"]]: ph("", 9, "feature", fs)
ph("Wave 9 gate: the finish list", 9, "gate")
ph("Launch readiness: Android release candidate and the owner's go/no-go", 10, "launch")
assert len(PH) == 100, len(PH)
allf = [x for p in PH for x in p["feats"]]
assert sorted(allf) == sorted(ix.keys()) and len(allf) == 111, (len(allf), set(ix) - set(allf))

# V3-only extensions attached to feature phases (D-127)
EXT = {"A05": [5], "B05": [7], "G23": [6, 32]}
EXT_TXT = {5: "V3 Step 05: studio desk, invitations and scoped assignments (S08); no seller activation.",
           7: "V3 Step 07: the shared catalogue spine (work, work_edition, collection, collection_revision, placement with stable slots, ETag/If-Match reorder). One private course, one reference season and one private club collection are seeded.",
           6: "V3 Step 06: independent product switches (feature_decision with a scoped revision). The disable command is an audited operator command until the staff console exists (G15/G19). Switches are off by default. No flag creates an entitlement.",
           32: "V3 Step 32: a one-use launch authorization with the live adapter disabled (sandbox only)."}

# ---------------- foundation pockets ----------------
FOUND = {
1: dict(goal="Prove, without disturbing anything built, that every runtime the books need works in this pod's preview: NestJS, the worker, PostgreSQL, a new Expo Android app, the private media edge, FFmpeg packaging and a token-checked playback edge. Then freeze the legacy app safely.",
 pockets=[
 "**Freeze the legacy app.**\n  - Tag `legacy/tribe-21-final` on the current HEAD.\n  - Record the HEAD hash, the auto-commit history and the dirty files.\n  - Change no code.",
 "**Legacy preservation note** `try/P001/legacy.md`:\n  - what runs today (FastAPI :8001, CRA :3000, Expo :3001, MongoDB);\n  - a one-command restore;\n  - read-only counts: 2 real accounts and 26 tombstones (never touched).",
 "**Resource budget.**\n  - Measure free disk on /app (6.4 GB at the start), RAM and CPU.\n  - Set budgets for node_modules, the PostgreSQL data dir and the media scratch space.\n  - Record the decision.",
 "**PostgreSQL install spike.**\n  - Install PostgreSQL 15 or 16 in the pod, with the data dir under `/app` (persistent).\n  - Record the version and the install command.",
 "**PostgreSQL survives a restart.** Restart the service and the pod-level processes. If PostgreSQL is lost, write an idempotent bootstrap script and prove it.",
 "**NestJS spike** on a side port (:8002). Measure the boot time and `curl` the health endpoint.",
 "**Worker spike.** A Node worker claims one job from PostgreSQL with `FOR UPDATE SKIP LOCKED` and re-reads it before acting.",
 "**Preview routing ladder.** Find out how `/api/*` on the preview URL can reach NestJS:\n  - (1) a supervisor program on :8001;\n  - (2) a reversible FastAPI reverse-proxy shim;\n  - (3) external hosting.\n  - Measure persistence across a restart. Do not switch the live preview yet.",
 "**Expo spike.** A fresh Expo SDK app in a scratch dir:\n  - `expo export --platform android` succeeds;\n  - the bundle size is recorded;\n  - `/app/mobile` is untouched.",
 "**App calls the API.** The spike app calls the spike NestJS through the preview URL (or the side port in the pod). Record which path works.",
 "**Media edge spike.**\n  - A resumable (tus-style, offset-based) upload server runs as its own process, outside the API, with private storage.\n  - A 60-second clip is uploaded in parts, interrupted, and resumed from the server offset.",
 "**FFmpeg spike.**\n  - Install or verify FFmpeg.\n  - Package a 60-second vertical clip into HLS with 2 renditions and a manifest.\n  - Record the time on 16 cores, and the output sizes.",
 "**Signed playback spike.**\n  - The edge checks a short-lived token on the manifest, every segment and the key path.\n  - An expired token and another subject's token get zero protected bytes (measured).",
 "**Emergent Object Storage as a private origin.** Check resumable direct upload, signed reads and deletion. Record what it can and cannot do.",
 "**LiveKit feasibility.** Can `livekit-server` (dev mode) run in the pod, and can the Node SDK mint a room-scoped, subscribe-only token? Otherwise record that a LiveKit Cloud sandbox is needed (a visit item).",
 "**Payment sandbox feasibility.**\n  - Design the test-connector double.\n  - Record what Razorpay test mode and Google Play Billing license testing would need (visit items).\n  - No live keys.",
 "**Identity issuer feasibility.**\n  - Spike a local OIDC issuer double: ephemeral keys, PKCE S256, nonce.\n  - Record the real-issuer candidates (Supabase Auth, Google OIDC, Keycloak) for the visit.",
 "**Supabase.** Check the secret inventory only. If no project secrets exist, write a ready-to-sign setup sheet (Mumbai; preview and prod projects). Never block on it.",
 "**Android build path.** Record read-only how Emergent's Publish to Play Store flow reads `/app/mobile`. The package-name decision goes on the visit list.",
 "**Baseline numbers.** Cold start and memory of each spike process, labelled measured.",
 "**Findings report** `try/P001/findings.md`. Label every claim measured, inferred or guessed.",
 "**Switch-over ADR.** The exact method, the order, the verification and the rollback for moving the preview to the new stack in P002 (API) and P006 (app).",
 "**Delete the spike code.** This is the books' throwaway-prototype exception. Keep only the findings and any config or bootstrap scripts that are proven.",
 "**Decision register.** Add an entry (D-13x) for each finding.",
 "**Update `try/STATUS.md` and `HANDOFF.md`.**",
 "**Close.** Commit, docs and scripts only. E3 checks every claimed number against the command output."]),
2: dict(goal="Create the monorepo and the contract spine (OpenAPI 3.1 per operation, RFC 9457 errors, shared typed validators and client), then switch the preview `/api` to NestJS with a tested rollback to legacy.",
 pockets=[
 "**Restate the scope** (no business tables) and get E3's approval.",
 "**Layout ADR (D-125).**\n  - `/app/apps/api` (NestJS), `/app/apps/worker`, `/app/apps/web` (deferred placeholder);\n  - `/app/mobile` (Expo; Emergent's required path);\n  - `/app/packages/{contracts,validators,policy,fixtures}`, `/app/db/migrations`.",
 "**Workspace tooling.** Shared packages consumable by the API, the worker and Expo without Metro hoisting breakage. Proven with a build.",
 "**Shared TypeScript strict config.** Scoped lint and format. Legacy folders are never reformatted.",
 "**RED→GREEN: the health endpoint.** The test comes first, then the NestJS module.",
 "**RED→GREEN: `/api/openapi.json`** serves an OpenAPI 3.1 document with one operation contract per endpoint.",
 "**RED→GREEN: RFC 9457 errors.** An unknown route and a validation failure return `application/problem+json` with type, title, status, code and correlationId.",
 "**RED→GREEN: shared validators** (`packages/validators`), used by the API and the app. Malformed input is rejected identically in both.",
 "**RED→GREEN: the generated typed client** (`packages/contracts`). `contract check` fails on drift and returns `[]` when clean.",
 "**RED→GREEN: correlation IDs and log redaction.** No bearer token, code, email, phone, media link or payment detail ever reaches a log line.",
 "**RED→GREEN: the config registry.** One registry, no duplicate keys. Secrets come only from the environment and the secret store.",
 "**RED→GREEN: the worker skeleton.** Starts, heartbeats and stops gracefully on SIGTERM without losing a claimed job.",
 "**RED→GREEN: graceful API shutdown.** In-flight requests finish and new ones get 503 with a retry hint.",
 "**Rate-limit primitive.** Per actor and per IP, a 429 problem response, no memory leak.",
 "**Security headers.** CORS allowlist, no-store on private responses, request body limits (media never through the API).",
 "**Dependency approval files** for each new dependency: version pinned, licence, exit path.",
 "**Preview wiring per the P001 ADR.** NestJS serves `/api` on :8001; the worker runs supervised.",
 "**Legacy rollback script.** One command puts FastAPI back on :8001, and is proven.",
 "**Switch-over rehearsal:** switch, verify, roll back, verify, switch. Record timings.",
 "**`make verify`.** Typecheck, lint, unit, contract and migration checks in one command. Clean output.",
 "**CI-style run on a fresh clone** of the repo inside the pod. It passes.",
 "**Speed baseline.** p95 of health and openapi under 50 concurrent requests, measured.",
 "**Converge** with the scope. Append any missing task.",
 "**Evidence pack** in `try/P002/evidence/`.",
 "**The tester** reaches `/api/openapi.json` and the health endpoint through the preview URL.",
 "**Close.** Commit and update STATUS."]),
3: dict(goal="Build the database spine every feature stands on: roles without bypass, forced RLS conventions, transaction-local actor context, a pool that forgets, and migrations that go up, down and up with written rollbacks (V3 p006, Step 04; ED03 p027–031).",
 pockets=[
 "**Restate.** Spine only, no business tables beyond `_spine_probe` test fixtures.",
 "**Roles.** `owner_migrator` (DDL only), `app_user`, `app_worker`, `app_guest` and `app_staff`, none of them superuser or BYPASSRLS. RED test: a query on `pg_roles` must show none of them owns a protected table.",
 "**Migration runner.** Numbered pairs `NNNN_name.sql` and `NNNN_name.down.sql`, with a checksum ledger. RED test: missing rollback, so the run fails.",
 "**Up, down, up harness** on a copy with seeded data. Fails if the schema diff after down is non-empty.",
 "**Transaction-local context.** `set_config('try.actor_id', …, true)` and `try.session_epoch` inside BEGIN, never on the session (V3 p006).",
 "**Context resolver.** Only server-validated values bind identity. An arbitrary string payload is refused before SQL.",
 "**RLS convention.** ENABLE plus FORCE, a USING and a WITH CHECK clause, an absent or malformed context means deny, and the sub-select is evaluated once per query (ED03 p027).",
 "**RED→GREEN: pool-of-one isolation.** Alternate A and B over commit, rollback and exception. The next transaction has no context, so zero private rows (V3 Step 04).",
 "**RED→GREEN: forged actor.** Zero rows, failed writes, no existence leak.",
 "**RED→GREEN: expired session epoch** is denied at read time.",
 "**RED→GREEN: cross-owner insert and update** through WITH CHECK are refused.",
 "**Policy inventory query.** `pg_class.relrowsecurity` and `relforcerowsecurity` for every protected relation. A missing table fails the check.",
 "**Naming and types.** uuid ids, timestamptz, bigint paise plus currency, text states with CHECK, snake_case. A lint over migrations enforces them.",
 "**Index lint.** Every FK has an index. A missing one fails `make verify`.",
 "**Append-only helper.** `revoke update, delete` from app roles, with a test proving an UPDATE fails.",
 "**NOT VALID then VALIDATE** pattern for constraints on big tables, documented with a test.",
 "**One lock order** documented (class, then batch, then enrolment, then order) and lint-checked where possible.",
 "**No network inside transactions.** A guard throws if an outbound adapter is called inside an open transaction (test).",
 "**`pg_stat_statements` on.** A slow-query report script.",
 "**`EXPLAIN (ANALYZE, BUFFERS)` helper** for tests, run under the app role.",
 "**Disposable database per test file.** A template DB clone, fast, measured.",
 "**Backup and restore smoke.** A logical dump and restore into a spare DB (deep drills are G22).",
 "**Converge.**",
 "**Evidence:** role query output, policy inventory, red and green transcripts, connection PIDs.",
 "**The tester** runs the isolation suite independently.",
 "**Close.** Commit and STATUS."]),
4: dict(goal="Build the command and job spine: scoped idempotency with body hashes, the transactional outbox, a SKIP LOCKED worker that re-reads before acting, an authenticated provider inbox, and a controllable clock (ED03 p028–029, V3 p007).",
 pockets=[
 "**Restate and approve.**",
 "**`idempotency_keys` table** (owned engine-wide): actor, operation, key, request_hash, response_ref, status, expiry. Migration pair and RLS.",
 "**RED→GREEN:** the same key and the same body return the stored response, with one effect.",
 "**RED→GREEN:** the same key with a different body gives 409 IDEMPOTENCY_CONFLICT.",
 "**RED→GREEN:** a concurrent duplicate waits or gets a pending handle, never a second effect (barrier test).",
 "**RED→GREEN:** keys are scoped by actor and operation. A key from account A is unusable by B.",
 "**No long-lived secret** stored as a replay response (V3 p007). Test.",
 "**`outbox_events` table:** topic, payload, run_after, attempts, done_at, op_key. Migration and RLS for `app_worker`.",
 "**RED→GREEN:** a rolled-back transaction leaves no outbox row.",
 "**Worker claim** with `FOR UPDATE SKIP LOCKED LIMIT n`; two workers never take the same job (test).",
 "**Re-read hook.** The consumer must re-read the current rows. A withdrawn item is not acted on (test).",
 "**At-least-once.** A job run twice gives one effect, through the deterministic op key (test).",
 "**Retry with backoff and jitter;** a dead-letter state with a reason; a replay command (audited).",
 "**`provider_inbox` table:** channel, merchant, event id, digest. Unique intake. A repeat with another digest goes to review (test).",
 "**Raw-body preservation** for signature verification (adapter interface), test-double signer.",
 "**Remote calls stay outside DB transactions;** after a worker crash, reconcile before retrying (test).",
 "**Controllable clock** (`Clock` port), used by the API and the worker. Tests move time exactly.",
 "**Time rules.** UTC storage; IST display only at the edge. 18:00 IST must equal 12:30 UTC (test).",
 "**Metrics:** outbox age, queue depth, retries, DLQ. Exposed for tests.",
 "**Graceful drain:** the worker finishes or releases leases on shutdown (test).",
 "**Load sanity:** 10k outbox jobs at measured throughput. No lock waits over the budget.",
 "**Docs:** how every later feature uses these spines (a one-page usage contract).",
 "**Converge.**",
 "**Evidence pack.**",
 "**The tester** runs the idempotency and outbox suites independently.",
 "**Close.** Commit and STATUS."]),
5: dict(goal="Build the test and evidence machinery the books demand for every feature: real PostgreSQL tests, provable concurrency, fault injection, the two-phone fixture and the five-item evidence pack (ED03 p023–026, p041–042; V3 p985–986).",
 pockets=[
 "**Restate and approve.**",
 "**Test runner layout:** api unit, api integration (real PG), worker, mobile unit. One command each, plus `make verify`.",
 "**Fixtures** (ED03 p041): one creator, one buyer, a second buyer on the same device, one expired session, one staff reviewer, all synthetic.",
 "**Concurrency barrier helper.** It records transaction IDs and overlap, and fails the harness if the overlap never happened (V3 p986).",
 "**Fault injection:** drop the response after the server acts, kill the worker mid-job, provider timeout, slow network.",
 "**Expired and revoked permission helper:** a session, a grant, a consent or a staff access used after expiry.",
 "**Second-account device harness** for RN logic: queue a mutation on A, switch to B, release the late response, then assert rejection by both the reducer and the persisted cache (V3 p011).",
 "**Android UI test runner** chosen and proven on one screen (Expo web or emulator, evidence-backed).",
 "**Screenshot capture** of the failure states, named per feature.",
 "**Test-double policy.** Doubles only for paid providers. The report lists which parts were doubles.",
 "**Measured, inferred, guessed labels** in reports. A lint flags any unlabelled number.",
 "**Evidence pack generator:** `evidence/<feature>/{scope.md, contract.diff, red.log, green.log, restore.md, device.md}`.",
 "**Red-log authenticity.** A red log must show the intended assertion failing, not an import error (checker).",
 "**Full-suite reporter.** Every failing test by name; warnings counted as failures.",
 "**Stop rule tracker.** The same failing point 3 times blocks that pocket and writes it to `VISIT-LIST.md`.",
 "**Contract-diff tool** for OpenAPI changes per feature.",
 "**Migration rehearsal report** (up, down, up, with row counts).",
 "**Founder-check script format:** six steps, two phones, pass boxes, generated from the Product pages.",
 "**Tester briefing template:** at most 8 criteria per run, seed facts, deviations.",
 "**Log-redaction scanner** over test output: emails, tokens, media URLs.",
 "**Secrets scanner** over the repo and the evidence.",
 "**Flaky-test quarantine is forbidden.** A failing test is fixed, never skipped (a lint catches skips).",
 "**Converge.**",
 "**Evidence for the harness itself:** planted failures are caught.",
 "**The tester** confirms that the harness reports planted failures.",
 "**Close.** Commit and STATUS."]),
6: dict(goal="Build the new Expo Android app shell at /app/mobile with privacy built in: per-account, per-generation partitions for cache, drafts, uploads, notifications and deep links; the five-state screen model; Hindi and English; accessibility; then switch the preview's Expo to it with the legacy app restorable (V3 p011; ED03 p032–035).",
 pockets=[
 "**Restate and approve.** Archive the legacy `/app/mobile` to `/app/legacy/mobile` (git-tracked, restorable).",
 "**Fresh Expo app** (current SDK, Android first) at `/app/mobile` using the shared packages.",
 "**Navigation:** a resolve-after-account-known pattern (S18). Deep links carry route ids only, never URLs.",
 "**Design tokens:** colour, type, spacing, dark and light, from the Tribe design notes. A Hindi-safe font stack.",
 "**Five-state screen kit:** loading, empty, ready, failed, access_changed. Each needs words (lint).",
 "**i18n** with i18next: en, hi, fallback hi-IN to hi to en. A missing key falls back (test).",
 "**Accessibility base:** TalkBack labels, a 48dp touch target, focus order, font scaling to 200% (test).",
 "**Secure storage** for session material (platform keystore). No private facts in plain storage.",
 "**Session generation counter;** every async callback captures (account, generation) and is rejected when stale (test).",
 "**Query cache** partitioned by account and generation, persisted with a version number (test).",
 "**Draft store and upload queue** partitioned likewise, cleared on switch (test).",
 "**Notification handler** resolves against the current account only (test).",
 "**Sign-out and switch:** cancel, clear, revalidate, then render (V3 p011 model; test).",
 "**Late-response test:** pause a request, switch accounts, release it; the reducer and the cache reject it.",
 "**Typed API client** from `packages/contracts`. RFC 9457 errors mapped to failure-state copy.",
 "**Network:** offline detection; a pending action resumes the same authorised intent only.",
 "**Performance:** a light first screen, lazy heavy modules, virtualised lists. Bundle size recorded.",
 "**Crash-free start** on a low-memory profile; startup time measured.",
 "**Preview switch-over:** the Expo preview serves the new app, and the legacy app is restorable with one command (rehearsed).",
 "**Android export** (`expo export --platform android`) green. EAS settings untouched (`eas.json` rule).",
 "**Empty home screen** with Tribe branding and the five states demonstrated.",
 "**Second-account sweep** of the shell.",
 "**Converge.**",
 "**Evidence pack** with screenshots in English and Hindi, dark and light.",
 "**The tester** checks the Expo preview: shell, language switch, states.",
 "**Close.** Commit and STATUS."]),
}

LAUNCH_POCKETS = [
 "**Freeze scope.** Every switch is closed by default; the evidence packs for all 111 features exist.",
 "**Full regression:** every suite, every migration chain (up, down, up), the RLS inventory, contract `[]`.",
 "**Public-launch gate (ED03 p995):** a report reaches a reviewer and produces a notice and an appeal (rehearsed again).",
 "**Every staff read of personal data** is in the audit history (sampled and verified).",
 "**A real backup is restored** into a spare database and a video plays from it (V3 p995 drill).",
 "**Recovery from a snapshot** cannot revive a revoked grant or a deleted link (V3 p995).",
 "**Classes gate re-run** before any drama or club switch (V3 p996 order).",
 "**Micro-drama gate re-run.**",
 "**Fan club gate re-run** against two independent creator memberships.",
 "**The fail-closed launch gate function:** approval current, evidence matches the build, zero critical failures, restore proven, seller and channel authorised (V3 p996).",
 "**Android release candidate:** an AAB and APK through Emergent's Publish flow (internal testing track only), once the owner gives the package name.",
 "**Play listing pack:** description, screenshots, content rating, the Data safety form, the privacy policy link, the 18+ declaration, the UGC moderation statement.",
 "**Legal pack prepared for the owner's lawyer and accountant:** terms, refund policy, fee table, grievance officer contact (IT Rules), creator terms.",
 "**Production hosting ready-to-sign sheet:** Supabase Mumbai prod, API and worker hosting near Mumbai, the media and live providers, the secrets list. Nothing is deployed without the owner's word.",
 "**Payment provider and Play Billing approvals checklist** (the owner's accounts). The live adapter stays disabled until approved.",
 "**Incident runbook and on-call card:** who stops what (G21), in Hinglish.",
 "**Load-readiness verdict** from G20 re-read; a cross-account read or a duplicate debit is an automatic stop.",
 "**Accessibility and Hindi sweep** across every screen.",
 "**Performance sweep:** first screen, playback start and stall rates computed from attempted plays.",
 "**Security sweep:** redaction, secrets, signed-link TTLs, no media through the API (API body sizes measured).",
 "**Independent e2e_tester run** over the launch criteria in batches of 8 or fewer.",
 "**Fix loop.** Every fix starts with a failing test.",
 "**Decision record (V3 p996):** commit, builds, schema, worker and policy versions, evidence digests, an empty blocking list.",
 "**Owner visit packet:** two-phone script, screenshots, plain Hinglish summary, `VISIT-LIST.md` answered or defaulted.",
 "**The go/no-go decision is recorded.** Switches open only on the owner's explicit word, one product at a time (classes, then drama, then club).",
 "**Tag `release/candidate-1`.** Update HANDOFF and STATUS."]

GATE_GENERIC = [
 "**Freeze the wave.** No new feature work. Confirm an evidence pack exists for every feature in the wave.",
 "**Full suite.** Report every failure by name; clean output.",
 "**Migration chain rehearsal** (up, down, up) on a copy with representative data.",
 "**RLS inventory:** every protected table enabled and forced; the runtime roles are not owners and have no BYPASSRLS.",
 "**Pool-of-one isolation drill** across every endpoint of the wave.",
 None, None, None, None,  # F-I: the V3 weekly review drills, filled per wave
 "**ED03 gate on two Android phones** (scripted for the tester, plus a checklist for the owner's real phones).",
 "**ED03 release-gate checklist** items for this wave (p994–995), where they apply.",
 "**Second-account device sweep** across every screen of the wave.",
 "**Lost-connection sweep** across every money, order and upload action of the wave.",
 "**Race sweep:** every race test re-run 50 times; zero flakes (measured).",
 "**Performance:** `pg_stat_statements` top queries reviewed with EXPLAIN; p95 per endpoint; first-screen bundle size.",
 "**Accessibility and Galaxy Glass design sweep:**\n  - TalkBack, focus, font scale;\n  - the design-review score;\n  - the contrast lint on glass;\n  - fps and tap budgets;\n  - en/hi screenshots in dark and light, across the full, lite and static tiers (`GALAXY-GLASS.md` §11).",
 "**Copy sweep:** the exact English and Hindi words for every state and hard moment.",
 "**Failure-state gallery** complete: every visible failure state has a screenshot.",
 "**Security sweep:** log redaction, secrets scan, signed-link TTLs, API body sizes (no media bytes).",
 "**Switch drill.** Turn off each product or action switch touched by the wave in the middle of a flow. New actions are refused, existing purchases and receipts keep working, and an unrelated product is untouched (V3 p019).",
 "**Restore drill (lite).** Restore the latest snapshot into a spare database. Re-run the isolation and access suites against it. No revoked right is revived (V3 p995).",
 "**Independent e2e_tester run** (8 criteria or fewer per batch) and report triage.",
 "**Fix loop.** Each fix starts with a failing test; at most 2 rounds, then the visit list.",
 "**Decision record (V3 p996)** with an empty blocking list. Switch states recorded: off by default.",
 "**Owner visit packet** for this wave (two-phone script, screenshots, Hinglish summary).",
 "**Tag `wave-N-gate`.** Update STATUS and HANDOFF."]
GATE_PAGES = {1: (977, 947), 2: (978, 948), 3: (979, 949), 4: (980, 950), 5: (981, 951), 6: (982, 952), 7: (983, 953), 8: (984, 954), 9: (None, 955)}

def gate_pockets(wave):
    rv, gp = GATE_PAGES[wave]; P = list(GATE_GENERIC)
    if rv:
        L = clean(VE[rv]); title = L[1] + " " + L[2] if len(L) > 2 else ""
        paras = []; cur = []
        for l in L[3:]:
            if "Approval and evidence" in l: break
            if re.match(r"^[A-Z][a-z]+( [a-z]+){0,4}$", l) and len(l) < 30 and cur:
                paras.append(" ".join(cur)); cur = [l + ":"]
            else: cur.append(l)
        if cur: paras.append(" ".join(cur))
        paras = (paras + ["", "", "", ""])[:4]
        for i in range(4): P[5 + i] = f"**V3 weekly review p{rv}, drill {i+1}.** {paras[i]}"
    else:
        extra = ["**Finish gate:** search for a class by a misspelt name; the exact handle ranks first (A08).",
                 "**Save it** without creating any order, hold or grant (A09).",
                 "**Switch the app to Hindi:** fallback hi-IN to hi to en, no missing keys (A11).",
                 "**Open it on a slow connection and offline:** a queued order is rejected through offline sync (A12)."]
        for i in range(4): P[5 + i] = extra[i]
    return P, gp

LET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
os.makedirs(f"{T}/phases", exist_ok=True)
rows = []
for i, p in enumerate(PH, 1):
    pid = f"P{i:03d}"; feats = p["feats"]
    title = p["title"] or " + ".join(f"{x} {ix[x]['title']}" for x in feats)
    deps = sorted({d for x in feats for d in re.findall(r"\b([A-G]\d\d)\b", ix[x]["build_after"])} - set(feats))
    lines = [f"# {pid} · {title}", "", f"**Wave:** {W[p['wave']]}  ·  **Kind:** {p['kind']}  ·  **Plan:** `../ROADMAP-100.md`", ""]
    lines += ["> **Rules for this phase** (the owner's golden rules and the books' build rules):",
              "> - work one pocket at a time, in order;",
              "> - tests before code;",
              "> - never touch files outside this phase;",
              "> - never stop work to ask; record the question in `../VISIT-LIST.md` with a default;",
              "> - a phase is done only when every pocket has evidence and the independent tester agrees;",
              "> - no deployment;",
              "> - money moves in sandbox only.", ""]
    npk = 0
    if p["kind"] == "foundation":
        F = FOUND[i]; lines += [f"## Goal\n{F['goal']}", "", "## Pockets"]
        for L, txt in zip(LET, F["pockets"]): lines.append(f"- **{L}.** {txt}"); npk += 1
    elif p["kind"] == "gate":
        P, gp = gate_pockets(p["wave"]); gl = clean(E[gp])
        gate_line = next((gl[k + 1] for k, l in enumerate(gl) if l.startswith("THE GATE")), "")
        lines += [f"## Goal\nProve the whole wave together, as the books require, before the next wave starts. ED03 gate (p{gp}): *{gate_line}*.", "",
                  "## Features proven in this gate"]
        wf = [x for q in PH if q["wave"] == p["wave"] for x in q["feats"]]
        lines += [", ".join(f"{x} {ix[x]['title']}" for x in wf), "", "## Pockets"]
        for L, txt in zip(LET, P): lines.append(f"- **{L}.** {txt}"); npk += 1
    elif p["kind"] == "launch":
        lines += ["## Goal\nTurn 111 proven features into an Android release candidate and a go/no-go decision. Prepare, without performing, every owner-only step: accounts, money, legal, production hosting.", "", "## Pockets"]
        for L, txt in zip(LET, LAUNCH_POCKETS): lines.append(f"- **{L}.** {txt}"); npk += 1
    else:
        lines += [f"## Goal\nDeliver {' and then '.join(feats)} exactly as the books specify. Each feature is built and proven on its own before the next starts.", "",
                  f"**Depends on (proven earlier):** {', '.join(deps) or 'the foundation (P001–P006)'}", ""]
        for x in feats:
            for sn in EXT.get(x, []): lines.append(f"**Extension from V3, folded in:** {EXT_TXT[sn]}")
        lines.append("")
        for k, x in enumerate(feats, 1):
            lines.append(feature_header(x))
            pre = f"{k}" if len(feats) > 1 else ""
            lines.append(f"#### Pockets for {x}")
            pk = feature_pockets(x, pre); lines += pk; npk += len(pk); lines.append("")
    lines += ["", "## Done means proven",
              "Every pocket above has its evidence:",
              "- the change list;",
              "- the migration and its rollback, run both ways;",
              "- the test record with the original red, the green, and the full-suite run;",
              "- a screenshot of every failure state;",
              "- the second-account proof.",
              "",
              "The independent tester's report is read and every blocker is resolved."]
    open(f"{T}/phases/{pid}.md", "w").write("\n".join(lines) + "\n")
    rows.append((pid, W[p["wave"]], p["kind"], title, npk))
    assert npk >= 26, (pid, npk)

md = ["# Tribe: the final 100-phase plan (from the TRY books, E3, 2026-12-07)", "",
      "> - **Source:** the four TRY books (`../sources/books/`).",
      ">   - ED03 supplies the 111 features and their 8-week order.",
      ">   - V3 supplies 180 design units, 36 adversarial build steps and 8 weekly reviews, folded into the matching phases.",
      "> - **Rules:** `README.md` (the owner's golden rules, verbatim).",
      "> - **Pockets:** every phase has at least 26 (A–Z). A two-feature phase has 52 (1A–1Z, then 2A–2Z), built strictly one feature after the other.",
      "> - **Order:** a wave starts only when the previous wave's gate passes. A phase starts only when the features in its 'Build after' list are proven.",
      ">   - The order follows ED03 p947–955, with three safety moves taken from V3 (D-128):",
      ">     - audit G16 comes right after A02;",
      ">     - product switches (V3 Step 06) come in W2;",
      ">     - urgent escalation G03 and minors response G08 come in W5, before any real learner is invited.",
      "> - **Products stay closed until they pass:** classes, then micro-drama, then fan club, each behind its own switch (G19), which is off by default.", "",
      "| Phase | Wave | Kind | What | Pockets |", "|---|---|---|---|---|"]
for r in rows: md.append(f"| [{r[0]}](phases/{r[0]}.md) | {r[1]} | {r[2]} | {r[3]} | {r[4]} |")
tot = sum(r[4] for r in rows)
md += ["", f"**Totals:**",
       f"- 100 phases;",
       f"- 111 features (every ED03 feature, exactly once);",
       f"- 180 V3 units and 36 V3 steps mapped;",
       f"- **{tot} pockets** in all."]
open(f"{T}/ROADMAP-100.md", "w").write("\n".join(md) + "\n")
print("phases", len(rows), "pockets", tot, "min", min(r[4] for r in rows), "max", max(r[4] for r in rows))
