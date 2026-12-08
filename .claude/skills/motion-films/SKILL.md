---
name: "motion-films"
description: "Use for any animation, motion graphics, explainer, launch film or code-rendered video: Fable 5.2 motion rules, the 15-repo toolkit, render pipeline and motion QA."
---

# Motion films: the toolkit + the rules

Abhishek asked (6 Dec 2026) that this stays in use for all his animation and video work.
Flow for every film: **Sketch → script → animate → polish → post.**

## 0. Route first
- **In claude.ai:** have Artifact list the types. If a Motion type is listed, make the film from it and follow its own instructions; use this skill for the craft rules (sections 3-7). If not, build one HTML film + the render pipeline (section 5).
- **A Meta ad or brand creative:** ugc-studio owns concept and script, this skill owns motion craft, and ad-qa-gate runs before anything is called ready (India AI-label rules live there).
- **Repos that need his PC** (Blender MCP, a GPU render): give him the exact commands; GitHub, npm and pip are reachable from the cloud sandbox for everything else.
- **Editing footage that already exists** (clips, captions, reframing, cleanup): use video-edit-kit.
- **Client or paid work:** check the licence column below before using a repo.

## 1. Pick the tool (verified 6 Dec 2026)

| Job | Repo | Install | Licence |
|---|---|---|---|
| Launch film with music | alchaincyf/huashu-motion | `npx skills add alchaincyf/huashu-motion --skill huashu-motion` | check LICENSE |
| Topic → voiced explainer (Remotion, TTS, subtitles) | Vincentwei1021/anything2explainer | `git clone` then `ln -s "$PWD/anything2explainer" ~/.claude/skills/anything2explainer` | **PolyForm Noncommercial: commercial use needs the author's OK** |
| One continuous shot, no slideshow cuts | feitangyuan/onetake | `git clone https://github.com/feitangyuan/onetake.git ~/.claude/skills/onetake` | **PolyForm Noncommercial (custom)** |
| Film looks (43 core styles, 98 in OPUSCAR 98) | lemomo-ai/lemo-opuscar | `claude plugin marketplace add lemomo-ai/lemo-opuscar` then `claude plugin install lemo-opuscar@lemolab` (Node 20+, FFmpeg, Python 3.11+) | MIT |
| 15 ready motion styles + prompts | Vincentwei1021/mg-styles-15 | `git clone`, `npm install`, `pip install -r requirements.txt` (Node 22.12+, Chrome, ffmpeg) | MIT, fonts not included |
| Sharpen or upscale blurry clips | xinntao/Real-ESRGAN | clone; video: `inference_realesrgan_video.py`, model `realesr-animevideov3` for animation | BSD-3 |
| Sketch scenes / storyboard | excalidraw/excalidraw | excalidraw.com, no install | MIT |
| Math animation (3Blue1Brown style) | ManimCommunity/manim | `pip install manim` | MIT |
| Code animations, editable timeline | motion-canvas/motion-canvas | `npm init @motion-canvas@latest` | MIT |
| Real 3D in the browser | mrdoob/three.js | `npm install three` | MIT |
| Claude drives Blender | ahujasid/mcp-for-blender (ex blender-mcp) | `claude mcp add blender uvx mcp-for-blender`, then `uvx mcp-for-blender install-addon`, enable add-on; set `DISABLE_TELEMETRY=true` | MIT |
| HTML → video, built for agents | heygen-com/hyperframes | `claude plugin marketplace add heygen-com/hyperframes` then `claude plugin install hyperframes@hyperframes` | check LICENSE |
| React → MP4 | remotion-dev/remotion | `npx create-video@latest` | free for individuals and companies up to 3 people, else company licence |
| Remotion agent skills | remotion-dev/skills | `npx skills add remotion-dev/skills` | as Remotion |
| Final design polish | pbakaus/impeccable | `npx skills add pbakaus/impeccable --skill impeccable` | Apache-2.0 |

Scripted Blender without MCP also works: `blender -b --factory-startup -P script.py`, render a turnaround sheet, check it, fix at most twice, export GLB for three.js.

## 2. Effort and cost
- Storyboards, stills, notes: `/effort medium`. The full build and long unattended runs: `/effort high`. Xhigh only when High measurably fell short. **Never Max for visuals:** it can think for minutes and draw nothing.
- Pin `--model` in every script (`claude -p --model sonnet` for batch chores) so runs don't bill Fable silently.
- Keep one project folder and one long conversation so the prompt cache stays warm.
- Fast mode only for deadlines (about 2x the price).
- For runs of hours: Fable writes the plan and shot list, a cheaper model (Sonnet 5.5) grinds through the files.
- Give it a budget in time or money before pressing enter, and tell it to stop and report when close.
- Typical bills reported at API prices: short 2D intro from a brief about $3, a Reels post about $3, a 30 s 3D cartoon about $9, a big 3D scene $80+, an overnight Max run in the thousands.

## 3. Prompt shape: numbers, never adjectives
Every brief carries these fields:
```
SUBJECT   one idea per shot, as an action on a frame
TIME      length, fps, frame count, resolution, BPM; frames per beat = fps x 60 / BPM
PALETTE   exact hex: background, ink, one accent
TYPE      face, weight, px size, tracking
SHOTS     what moves, from frame to frame
EASING    a bezier, not a word
HOLDS     0.3 s per word + 0.5 s while text is read
CAMERA    lens mm, f-stop, focus follows the hero's real depth
HERO      minimum px width at 1080p per main shot (170 px default), measured
BANS      named defaults: glow orbs, purple gradients, fade-in on everything, zooms, whip pans, unlisted text
LOOP      frame N-1 flows into frame 0 (pose, velocity, camera, light)
QA        the stills and checks to run before saying done
```
Translations: premium → roughness 0.38, clearcoat 0.35. Cool → key 3200 K, rim 7500 K. Smooth → cubic-bezier(0.16, 1, 0.3, 1). Bouncy → spring, damping 0.5.

Write few rules, all precise. No CAPS or "NEVER" walls, no "think less" (lower effort instead), no hard word limits. Name exactly what is approved without asking (drafts, QA scripts, camera, light and timing inside the brief) and what needs a check first (story beats, length).

### The simple director's brief (for quick 2D pieces)
```
Make a [N]-second animated video as one HTML file I can open in Chrome.
Everything drawn in code: no images, no video files. Do it in one go without asking questions.
WHAT:     what it is and who it's for, one sentence (one line gets Fable's taste; this gets yours)
SIZE:     1920x1080 or 1080x1920, 60 fps; plays once and holds the last frame / loops with no seam
LOOK:     background, text and one accent in hex; one Google Font
TIMELINE: one line per moment with seconds, until the end
MOTION:   nothing moves in a straight line at constant speed; entrances ease out, exits ease in;
          every bounce settles within 0.4 s
SOUND:    none / made in code, each hit 1 frame after its picture
```
Stuck on the timeline: describe the video out loud, second by second, and write that down.

### Feed it real material
A PDF, photos, style images or a floor plan beat any adjective. Rule to add: "use them for the look and the facts; don't copy any image directly; no external assets other than these". Before a big piece, ask for "a task brief I can hand to an engineer, plus what I haven't thought through", not "optimize my prompt".

### Follow-ups: what's wrong, where, and the number that fixes it
| Problem | Type this |
|---|---|
| Too fast | "Slow everything between 3 and 6 s by 30%." |
| Stiff | "Small overshoot on every landing, settle within 0.4 s." |
| Slideshow feel | "Nothing enters with a plain fade; every element enters with a move." |
| Hard to read | "Title 30% bigger, hold 1.5 s before anything else moves." |
| Empty ending | "From 8 s keep something moving, 6 px up and down." |
| Overlap | "Tagline overlaps the record at 7 s; move it 40 px right." |
| Off colour | "Exactly #D9541E for the accent, no other orange anywhere." |
| Looks cheap | "Soft shadows under every shape, very subtle grain on the background." |
| Boring start | "Frame 1 already moving, no empty first second." |
| Cut off | "Every word fully inside the frame, at least 80 px margin." |
| New version | "Keep this file; copy to v2.html and try the title in mustard." |
One or two changes per message, so it's clear which one helped.

## 4. Craft numbers
- **Springs by damping ratio:** 1.0 no overshoot (UI, text); 0.8 one small bounce (products, logos); 0.5 two bounces (characters, comedy). Every spring closed-form in t, never integrated frame to frame.
- **Easing:** in cubic-bezier(0.16, 1, 0.3, 1); out cubic-bezier(0.7, 0, 0.84, 0), 40-50% shorter than the entrance; pop cubic-bezier(0.34, 1.56, 0.64, 1).
- **Durations:** UI feedback 100-200 ms, hero reveal 600-900 ms. Stagger letters 1 frame, words 60-120 ms, list items 40-80 ms. The next move starts at 30-50% of the last.
- **Squash and stretch, volume kept:** crouch 1.2x0.75, takeoff 0.85x1.28, landing 1.25x0.75. Arms lag 4 frames, tails and ties 6.
- **Camera:** 35 mm room, 50 mm action, 85 mm face. Energy from cuts on the beat, never zooms. A good angle holds a whole beat. Shake only on impact. Text fully in or fully out of frame. The last frame is the image.
- **Design collisions out:** separate lanes or planes so moving things can never meet.

## 5. Build and render
1. **Timing first.** `timing.json` (or the note list) is the master clock; every move, cut and sound reads from it. Sound hits land 1 frame after their picture event.
2. **Contract:** the film exposes `window.renderAt(t)`, a pure function of t (no clocks, no Math.random, no carried state), and sets `window.__ready = true` only after fonts, models and textures load. A `?render` URL flag turns off the live loop.
3. **Stills first:** one fix round on framing, hero size and focus before any full render. First stills always come out too wide.
4. **Render frame by frame,** never by screen recording: headless Chromium on the GPU (Playwright), call `renderAt(i / fps)` for i = 0 to N-1 (never frame N), screenshot each frame, pipe PNGs to ffmpeg (libx264, crf 16, yuv420p, +faststart). Motion blur: average 8-32 sub-frames per frame, 0.45 shutter.
5. **A page without renderAt** (for example from the Claude app): inject a fake clock that overrides performance.now, Date.now and requestAnimationFrame so exactly 1/60 s passes per captured frame. Or tell Claude Code: "Turn index.html into a 60 fps MP4, frame by frame, no dropped frames, N seconds." Screen recording is only for drafts.
6. **Music:** pick a track near the film's BPM, then `ffmpeg -i film.mp4 -i music.mp3 -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -af "afade=t=out:st=9:d=1" -shortest final.mp4`. Keep it quieter than feels right; if unsure, a third lower.

## 6. QA gate: measure motion, not stills
A model that only checks stills will pass a frozen film. Before calling it done:
- `ffmpeg -i film.mp4 -vf freezedetect=n=-60dB:d=0.5 -map 0:v:0 -f null -`: any freeze not asked for is a bug.
- Change-per-second graph (mean abs diff between frames, in code): every planned move shows as a bump.
- Seam: frame N-1 vs frame 0 differ less than a normal frame step. Seek: frame 300 cold equals frame 300 after 299.
- Hero width in px per shot; under the minimum is a bug. Contact sheet every 0.25 s.
- Report each check with its number. A reviewer that did not build the work tries to break it.
- Press play yourself (or tell Abhishek to) on anything that moves or makes sound.

## 7. Finish, teams, export
**Done** = the full-length MP4 renders, every QA check passes with its number, NOTES.md lists what changed. Timeouts, missing fonts and failed renders are ordinary obstacles: fix and continue. Stop only for something only he can provide. Commit as you go. Lock the style with examples before the full build.

**Team runs:** director writes no frame code; departments for score (timing.json), layout (approval stills), animation, look, plus a reviewer who builds nothing. Give each its own brief. Limits as numbers: at most 2 render processes, at most 3 revisions per shot. Shared rules under 40 lines.

**Sizes, chosen before the build:** YouTube/X wide 1920x1080 (16:9); X or Instagram feed 1080x1350 (4:5, biggest in a phone feed); Reels, Shorts, TikTok, Stories 1080x1920 (9:16); square 1080x1080. One video for everywhere: 9:16 with all text inside the middle 1080x1350. Vertical: big text, one idea per screen, motion from frame 1, words on the beat (120 BPM = 0.5 s), last frame flows into the first.

**Characters and games:** ask for skeletal animation, then render single frames of the walk and attack cycles and check them one by one until the motion is right; play the game yourself (start, middle, end screenshots) before calling it done.

**Export for X:** H.264 High, yuv420p, up to 60 fps, AAC 192k, +faststart. Sound -14 LUFS integrated, true peak at or below -2 dBTP measured after the AAC encode (`-af ebur128=peak=true`). GIF: up to 15 MB, 1280x1080, 350 frames. For Meta ad placements, ad-qa-gate decides specs.

## 8. When it goes wrong
| Symptom | Fix |
|---|---|
| Stopped and offered to continue | Restate what "done" means and say keep going |
| Thought for minutes, drew nothing | Max → High |
| Hero is a dot | Minimum px width per shot, measured and reported |
| Soft face | Focus follows real depth every frame; 85 mm |
| Frozen but checks passed | freezedetect + change graph; fix every unplanned freeze |
| Sound early or late | Read from timing.json, 1 frame after picture |
| Loop stutters | Render 0 to N-1; match pose, velocity, camera, light |
| Preview and render differ | Everything closed-form in t |
| Things clip | Separate lanes or planes |
| Fake-energy zooms | Ban zooms; cut on the beat |
| Extra labels or subheaders | Only the listed text appears on screen |
| Purple gradients, glow orbs, flares | Name them in BANS |
| Usage gone by lunch | Medium for stills, High only for the build |