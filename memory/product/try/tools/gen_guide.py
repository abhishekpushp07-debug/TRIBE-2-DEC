#!/usr/bin/env python3
"""Build the TRIBE BUILD GUIDE (new-project edition) for a fresh agent that builds Tribe from zero.
Outputs to /app/memory/product/TRIBE-BUILD-GUIDE/: GUIDE.md, START-HERE.md, ROADMAP-100.md, phases/, and TRIBE-BUILD-GUIDE.zip.
Re-uses the definitions in gen_roadmap.py (verbatim book data), overriding only the phases that differ in a fresh project."""
import os, re, shutil, zipfile, json, hashlib, datetime
HERE = os.path.dirname(os.path.abspath(__file__))
MEM = "/app/memory/product"
OUT = f"{MEM}/TRIBE-BUILD-GUIDE"
src = open(f"{HERE}/gen_roadmap.py").read()
head, gen = src.split('LET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"', 1)
g = {"__file__": f"{HERE}/gen_roadmap.py"}
exec(head, g)
FOUND = g["FOUND"]; PH = g["PH"]

# ---------- new-project overrides ----------
FOUND[1]["goal"] = ("In a FRESH Emergent project, prove with measured evidence that every runtime the TRY books need works in this pod's preview: "
    "NestJS, the worker, PostgreSQL, a new Expo Android app, the private media edge, FFmpeg packaging and token-checked playback. "
    "Map and strip the platform template so the project stays light. The facts in GUIDE Part 4 were measured in the first build; re-measure them here, never assume.")
p1 = FOUND[1]["pockets"]
p1[0] = ("**Read and re-measure the platform facts** (GUIDE Part 4):\n"
         "  - CPU architecture;\n"
         "  - the cgroup CPU quota (`/sys/fs/cgroup/cpu.max`);\n"
         "  - the memory limit;\n"
         "  - which paths persist across a pod restart (`/app`, `/root`, `/data/db` in the first build).\n"
         "  - Record everything in `findings.md`.")
p1[1] = ("**Map the Emergent template:**\n"
         "  - the supervisor programs and their commands;\n"
         "  - which file serves `/api` on :8001 (`backend/server.py` in the first build);\n"
         "  - which folder the Expo preview serves (`/app/mobile` in the first build; a mobile-first job may use `/app/frontend`);\n"
         "  - ports, `.env` URL keys and `eas.json` (absent: never create or edit it).\n"
         "  - List the template parts that will be removed once their replacements are proven (the lightness rule).")
p1[7] = ("**Preview routing.** Prove that `/api/*` on the preview URL can reach NestJS.\n"
         "  - In the first build, supervisor programs added by hand were lost at a pod restart.\n"
         "  - The proven method was a **shim at `backend/server.py`**. It is a plain ASGI app with an aiohttp stream proxy, started by the platform's own backend program. It:\n"
         "    - runs `pg-bootstrap.sh`;\n"
         "    - runs the migrations;\n"
         "    - starts the NestJS and worker children only if :8002 `/health` is not already answering (a guard against `--reload` duplicates);\n"
         "    - supervises them with backoff.\n"
         "  - Re-prove that method here, or find a better one.")
p1[21] = ("**Wiring ADR:**\n"
          "  - the exact method by which `/api` and the Expo preview reach the new stack;\n"
          "  - restart behaviour;\n"
          "  - crash recovery;\n"
          "  - how to undo it.")
FOUND[2]["goal"] = ("Create the monorepo and the contract spine (OpenAPI 3.1 per operation, RFC 9457 errors, shared typed validators and client), "
    "then wire the preview `/api` to NestJS through the shim, with crash recovery rehearsed.")
p2 = FOUND[2]["pockets"]
p2[16] = "**Preview wiring per the P001 ADR.** NestJS serves `/api` on :8001 through the shim; the worker is supervised by the shim."
p2[17] = "**Shim fallback.** When the NestJS child is down, the shim answers 503 problem+json and restarts the child with backoff (tested)."
p2[18] = "**Recovery rehearsal.** Restart the backend program, kill the child, stop PostgreSQL: each must recover within 30 s, over 3 trials each. Record the times."
p2[1] = ("**Layout ADR:**\n"
         "  - `/app/apps/api` (NestJS), `/app/apps/worker`, `/app/apps/web` (deferred placeholder);\n"
         "  - the RN app in the folder the Expo preview serves (`/app/mobile` in the first build);\n"
         "  - `/app/packages/{contracts,validators,policy,fixtures}`;\n"
         "  - `/app/db/migrations`.")
PH[5]["title"] = "Android app shell and the Galaxy Glass design language"
FOUND[6]["goal"] = ("Build the Expo React Native **Android-first** app shell with privacy built in (account and generation partitions, five screen states, Hindi and English, accessibility), "
    "and, from the very start, the owner's **Galaxy Glass** design language: transparent, lucid glass over a living galaxy, beautiful and still 60 fps on a ₹10–15k Android (D-150).")
shell = FOUND[6]["pockets"]
shell[0] = ("**Restate and approve.** Locate the folder the Expo preview serves (P001 B) and replace the template app there with a fresh Expo app (Android first).\n"
            "  - Keep the platform's Expo program and the `.env` URLs untouched.\n"
            "  - Keep the Android package name unless the owner has chosen one (it can never change after the first store build).")
shell[18] = "**Expo preview** serves the new app. The template app and its unused dependencies are removed (lightness); measure the size before and after."
shell[3] = "**Design tokens:** a temporary minimal set. Section 2 (Galaxy Glass) replaces it in one place. A Hindi-safe font stack."
GLASS = [
 "**Restate and read `GALAXY-GLASS.md` in full (the design bible) plus the owner's references:**\n"
 "  - Liquid Glass and its 10-direction workflow;\n"
 "  - the 36 micro-interactions;\n"
 "  - the Sky altitude palette;\n"
 "  - the micro-dashboards (staff surfaces only).\n"
 "  - Sources: `ui-references/ui-inspiration-2026-12.md` and the images, plus D-150. This supersedes the old paper/ink/teal DESIGN.md.",
 "**World-best research note, with sources:**\n"
 "  - Apple Liquid Glass principles and Material 3 Expressive;\n"
 "  - Android blur performance, using `expo-blur` with `dimezisBlurViewSdk31Plus`, blur reduction factor 4 and cropped regions only;\n"
 "  - Skia shaders for the material and the galaxy;\n"
 "  - how Instagram and YouTube make taps and feeds feel instant.",
 "**Baseline.** Score the shell screens with the `design-review` skill (beauty, hierarchy, contrast, motion, fps).",
 "**10 candidate directions** in writing: name, palette, glass recipe (tint, blur, border, highlight), galaxy layer, type pairing, motion character.",
 "**Render all 10** on the same 5 real screens (Home, Sign-in, Class page, Drama player, Club page) as static mocks or Expo-web screenshots.",
 "**Score matrix:**\n"
 "  - beauty;\n"
 "  - WCAG AA readability on glass over the worst-case background;\n"
 "  - fps cost;\n"
 "  - bundle cost;\n"
 "  - Hindi typography;\n"
 "  - distinctness.\n"
 "  - Pick one and record why. The owner may override (V-52).",
 "**Token system v2** (DTCG-style JSON generated into TypeScript):\n"
 "  - galaxy colour ramps, with the Sky altitude palette adapted;\n"
 "  - glass levels: tint, blur radius, border, highlight;\n"
 "  - elevation, radii and spacing;\n"
 "  - type: a display face (OFL licence) plus Noto Sans Devanagari;\n"
 "  - motion durations and easings.",
 "**`GlassSurface` primitive** on `expo-blur`:\n"
 "  - Android 12+ uses `dimezisBlurViewSdk31Plus` with a reduction factor of 4, over cropped regions only;\n"
 "  - below SDK 31, or on a low-RAM device, fall back to a tinted, non-blurred view.\n"
 "  - Tests: contrast and fallback selection.",
 "**`GalaxyBackdrop` on Skia:** a nebula and starfield shader with a slow drift. It pauses when hidden, caps its frame rate, and falls back to a static image for reduced motion and low-end devices.",
 "**Device quality tiers** (full, lite, static) from RAM, SDK level and refresh rate, decided once at start-up (tested).",
 "**Type system:** the display face and the Devanagari pairing, Hindi line-height rules, numerals, and a dynamic type scale up to 200%.",
 "**Iconography:** one outline set, one stroke rule, a 22 px base, tuned for glass.",
 "**Interaction kit I** (from the 36): tab bar, segmented control, skeleton, toast, upload, pulse and ring dots (live), story ring, like with count, swipe actions, mini player.\n"
 "  - Built with Reanimated 4 worklets;\n"
 "  - each under 300 ms;\n"
 "  - reduced motion is honoured.",
 "**Interaction kit II:**\n"
 "  - a haptics map;\n"
 "  - press feedback under 100 ms;\n"
 "  - sheet and modal physics;\n"
 "  - pull to refresh;\n"
 "  - page transitions (shared elements only where cheap).",
 "**Five-state kit restyled:** skeleton shimmer on glass for loading, plus the empty, failed and access_changed states, in English and Hindi.",
 "**Contrast lint.** Every text-on-glass pair is computed against the worst-case galaxy region: AA 4.5:1 for body text, 3:1 for large text. A failing pair fails `make verify`.",
 "**Performance tests:**\n"
 "  - 60 fps scroll of a list under glass headers (frame timing in the runner);\n"
 "  - tap feedback under 100 ms;\n"
 "  - the JS thread stays free during animations;\n"
 "  - the bundle-size change is recorded.",
 "**Apply to every shell screen** (Home, Settings, Demo, states, offline, not-found) through tokens only. No per-screen styling.",
 "**Two themes:** dark-first Galaxy, and a light 'Daylight Sky' variant (from the Sky palette). Both pass the contrast lint.",
 "**App icon, splash and wordmark** in Galaxy Glass, with adaptive Android icon layers.",
 "**Accessibility re-check on glass:** TalkBack labels, focus order, 200% font, reduced motion.",
 "**Screenshot gallery:** English and Hindi, dark and light, and the full, lite and static tiers.",
 "**Design-system page** (preview-only route) showing the tokens, primitives and interactions.",
 "**Galaxy Glass rules doc:**\n"
 "  - where glass is allowed;\n"
 "  - at most 2 accents per screen;\n"
 "  - the motion rules;\n"
 "  - anti-patterns.\n"
 "  - Every later phase must follow it.",
 "**Converge.** Full suite and lints, with clean output.",
 "**Close.** Evidence pack, the tester run, the commit, and an owner visit packet showing the 10 directions."]
assert len(GLASS) == 26 and len(shell) == 26
FOUND[6]["sections"] = [("Section 1 · The Android app shell", shell), ("Section 2 · Galaxy Glass design language (D-150)", GLASS)]

gen = gen.replace('''        F = FOUND[i]; lines += [f"## Goal\\n{F['goal']}", "", "## Pockets"]
        for L, txt in zip(LET, F["pockets"]): lines.append(f"- **{L}.** {txt}"); npk += 1''',
'''        F = FOUND[i]; lines += [f"## Goal\\n{F['goal']}", ""]
        secs = F.get("sections") or [("Pockets", F["pockets"])]
        for si, (sname, plist) in enumerate(secs, 1):
            lines.append(f"## {sname}")
            pre = f"{si}" if len(secs) > 1 else ""
            for L, txt in zip(LET, plist): lines.append(f"- **{pre}{L}.** {txt}"); npk += 1
            lines.append("")''')
assert "secs = F.get" in gen
gen = gen.replace('os.makedirs(f"{T}/phases", exist_ok=True)', 'os.makedirs(f"{OUT}/phases", exist_ok=True)')
gen = gen.replace('open(f"{T}/phases/{pid}.md", "w")', 'open(f"{OUT}/phases/{pid}.md", "w")')
gen = gen.replace('open(f"{T}/ROADMAP-100.md", "w")', 'open(f"{OUT}/ROADMAP-100.md", "w")')
gen = gen.replace("`../VISIT-LIST.md`", "`VISIT-LIST.md`").replace("`../ROADMAP-100.md`", "`ROADMAP-100.md`")
assert 'f"{OUT}/phases/{pid}.md"' in gen and 'f"{OUT}/ROADMAP-100.md"' in gen
if os.path.isdir(f"{OUT}/phases"): shutil.rmtree(f"{OUT}/phases")
os.makedirs(OUT, exist_ok=True)
g["OUT"] = OUT
exec('LET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"' + gen, g)
rows = g["rows"]; total = sum(r[4] for r in rows)
print("phases", len(rows), "pockets", total)
