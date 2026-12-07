# Skill library: index (load only what the task needs)

Built Dec 2026 from 38 user-shared sources + 7 stronger finds (about 1,100 upstream skills triaged).
**Status:** distilled from the sources and adapted to Tribe's stack. Not yet proven in a build (inferred). Phase 1 is the first real test.

## Which skill for which job
| Job | Load | Lines |
|---|---|---|
| Any session (token discipline + quality floor) | `../lean-context/SKILL.md` (+ `ctx.py` for data work) | 60 |
| Clarify, spec, brief, judge a handback, debug loops | `build-method/SKILL.md` | 75 |
| Any Tribe screen, component, copy or motion | `tribe-design/SKILL.md` | 138 |
| Expo / React Native code | `expo-engineering/SKILL.md` | 101 |
| React web mirror | `react-web/SKILL.md` (+ tribe-design) | 65 |
| Auth, permissions, uploads, DMs, moderation, config | `app-security/SKILL.md` | 73 |
| UI sign-off or "looks AI-made" | `design-review/SKILL.md` | 46 |
| User video or a launch video | `media-video/SKILL.md` | 34 |
| Saving a new reusable skill | `skill-authoring/SKILL.md` | 34 |
| Any third-party model, texture, sprite, animation, sound or music (app, game or test fixture) | `free-assets/SKILL.md` (+ `../research/free-game-assets-2026-12.md`) | 120 |
| Picking a UI library, component, animation, chart, toast or test tool; the "advisor" second-opinion method | `ui-libraries/SKILL.md` | 50 |
| How the team applies all this | `../lean-context/team-rules.md` | 31 |
| **Any feature or bug fix: tests first** (owner's Diamond rule 2) | `test-driven-development/SKILL.md` + `writing-good-tests.md` | 331 + 199 |
| **Anything in PostgreSQL:** schema, migrations, RLS and its tests, indexes, pooling, queues, slow queries (Diamond rule 3) | `supabase-postgres-best-practices/SKILL.md` + `references/*.md` (35 rules) | 65 + refs |
| **Next.js / React web performance:** waterfalls, bundles, server fetching, re-renders (Diamond rule 4) | `vercel-react-best-practices/SKILL.md` (70 rules; full text in `AGENTS.md`) | 149 + rules |

> **Owner-supplied 2026-12-07 (D-120), copied verbatim, unedited:** `test-driven-development`, `supabase-postgres-best-practices` (Supabase, MIT, v1.1.1) and `vercel-react-best-practices` (Vercel, MIT, v1.0.0). The owner uploaded the TDD skill twice; the two copies were byte-identical (measured, `cmp`). They serve `../DIAMOND-RULES.md`, which overrides any older skill here where the two differ.
>
> **Also supplied:** `../sources/ai-ugc-studio/`, the 40-skill "AI UGC Studio by HeyOz" pipeline (casting → writers' room → set → edit bay → sound → QA → launch → lab). Its purpose for Tribe is pending the owner's answer (D-120).

## Source catalog (verdict for every repo reviewed)
**Distilled into the skills above**
| Source | Into |
|---|---|
| pbakaus/impeccable (Operate mode, craft-floor, ios, android, audit.native) | tribe-design, design-review |
| kosta4a/tactile-design (4hands.dev) | tribe-design (tokens, controls, surfaces, motion, mobile) |
| emilkowalski/skill (animate-expo, gestures, mobile-native, emil-design-eng, review-animations) | tribe-design, design-review |
| heydamir/unslop | tribe-design (direction, 9 passes, copy, details) |
| Nutlope/hallmark (Floor) | tribe-design §10-11 |
| Leonxlnx/taste-skill (House rules, Never) | tribe-design §10; marketing site later |
| samber/cc-skills frontend-design-deslop (slop checklist) + tone-of-voice | design-review, tribe-design §9 |
| anthropics/skills frontend-design, webapp-testing, skill-creator | tribe-design, react-web, skill-authoring |
| MengTo/Skills audit-ai-design-slop | design-review |
| nexu-io/open-design (mobile-onboarding, critique) | tribe-design §8, design-review |
| expo/skills (official) | expo-engineering |
| callstackincubator/agent-skills (RN best practices, RN Testing Library) | expo-engineering |
| vercel-labs/agent-skills (react-native-skills, react-best-practices, composition-patterns) + web-interface-guidelines | expo-engineering, react-web |
| obra/superpowers | build-method, skill-authoring |
| trailofbits/skills (insecure-defaults, sharp-edges, differential-review, variant-analysis, supply-chain) | app-security |
| remotion-dev/remotion + skills, heygen-com/hyperframes, browser-use/video-use, Leonxlnx/cinetic, motion-canvas, FFmpeg | media-video |

**Reviewed and parked for later** (not needed for the core build)
- **taste-skill / hallmark full flows:** marketing websites with Node + Chrome gates. Use them for Tribe's public landing page, if one is requested.
- **excalidraw/excalidraw:** an embeddable React whiteboard (MIT). A possible Tribe study-group feature, web-first. Needs approval.
- **mrdoob/three.js:** 3D on the web. Only if a 3D campus map is ever requested.
- **Forward-Future/scarlet:** a desktop video editor app for people, not an agent skill.
- **samber site-launch-checklist, deep-research, copywriting-hooks:** launch and marketing stage.
- **anthropics mcp-builder:** only if Tribe ever exposes an MCP server.

**Reviewed and skipped** (no fit for a college social app)
- **Blender:** ahujasid/blender-mcp, arjun988/blender-skills, EL4CTEO/blender-skills, Nyxera0x/blueprint, viettranx/3dviz-pro-max,
  achimala/dream-loop, princeton-vl/infinigen, agmmnn/awesome-blender.
- **Game dev:** OpenDCAI/GameFactory-3A, IvanMurzak/Unity-MCP, scenario-labs/skills, hi-godot/godot-ai, chongdashu/unreal-mcp,
  TokisanGames/Terrain3D, jrouwe/JoltPhysics, guillaumeblanc/ozz-animation, recastnavigation, zeux/meshoptimizer.
- **Everything else:** MengTo's ~240 3D/WebGL effect skills; open-design's ~560 templates (slides, posters, dashboards);
  anthropics brand-guidelines (Anthropic's own brand), theme-factory; browser-use manim-video.

## Known gaps (no source covers these; handle in phase specs)
- Feed-specific UX numbers, optimistic-update recipes for social actions, real-time chat transport, push notifications in Expo Go,
  NoSQL injection, rate limiting, upload hardening. Our rules there are marked "inferred" or [general].
