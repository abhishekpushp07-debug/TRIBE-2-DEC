---
name: tribe-design
description: Use when building or changing any Tribe screen, component, copy or motion (Expo mobile or React web). Native-feeling, tactile, human-made social UI with exact numbers; bans the AI-generated look.
---

> **SUPERSEDED IN PART (owner, 2026-12-07; D-150):** the visual direction is now **Galaxy Glass** (transparent, lucid glass over a living galaxy). See `try/GALAXY-GLASS.md`, which overrides any rule here on colour, purple, gradients, glow, Magic UI, Glow Border, Marquee or Bounce, and the paper/ink/teal look. The contrast floors, reduced motion, platform patterns, five states and Hindi parity in this file still apply.

# Tribe design: native, tactile, human-made

Distilled (Dec 2026) from impeccable (Operate mode, craft floor, ios.md, android.md), tactile-design, emilkowalski
(animate-expo, gestures, mobile-native, emil-design-eng), unslop, hallmark floor, taste-skill "Never", deslop
slop-checklist, anthropic frontend-design, expo-design-system, open-design mobile-onboarding.
Numbers beat adjectives. **Ruling** = our call where sources disagree (cost if wrong noted where it matters).

## 0. Mode and direction
- App screens are **Operate** surfaces: people scroll, post, reply, DM. Familiar platform patterns win and the UI
  disappears into the task. Brand lives in precise details and in user content, not decoration.
- Landing or marketing pages are **Persuade**: more expressive. Then also read taste-skill/hallmark notes in INDEX.md.
- Quiet chrome, rich content: colour and richness go into photos, avatars, event art. Never into bars, buttons,
  borders. One bright element per screen.
- Before pixels, write the 5-line direction once in `/app/memory/product/DESIGN.md` with the user:
  Product (one sentence) · Character (2-3 concrete words; banned: clean, modern, sleek, minimal, premium) ·
  World (the campus material it belongs to) · Moments (1-2 rich places per screen) · Signature (one detail only Tribe has).

## 1. Platform structure (mobile)
- Tab bar: 3-5 top-level sections, never actions. Stack for hierarchy. Sheet/modal for self-contained tasks (compose, filters).
- Never disable iOS edge-swipe back or hijack Android Back. Content stays inside safe areas and above the keyboard.
- Large titles on top-level screens, collapsing on scroll; detail screens use inline titles.
- Platform controls (switch, segmented control, menus, action sheets, alerts, swipe actions). Never reinvented for flavour.
- Grouped/inset lists for settings; no bespoke card stacks.
- **Ruling:** one Expo codebase ships iOS, Android and web, and is tested on Expo web. Every native-only API needs a
  working web fallback (see expo-engineering §0).

## 2. Touch and controls
- Targets >= 44x44pt (48dp Android) via `hitSlop`, not bigger visuals; >= 8 between adjacent targets.
- Phone heights: buttons and fields 44 (primary CTA 48-52), list rows >= 44, sheet rows 48, switch 51x31.
- Input text >= 16 (iOS zoom). Never disable zoom on web.
- Press feedback on press-in, commit on press-out: scale 0.97 (icon buttons 0.92), 100-150ms, strong ease-out.
  Disabled = no scale. Use `pressRetentionOffset` so finger drift doesn't cancel.
- One primary action per surface. A loading spinner sits inside the pressed button and the label stays. Show the disabled reason as text.
- Every control has default, pressed/hover, focus (web: instant visible `:focus-visible`), disabled, loading, error, selected.

## 3. Tokens (exact)
- **Spacing:** 4px grid; ladder 2, 4, 6, 8, 12, 16, 20, 24, 32, 48, 64. In-control 4-8, between items 8-12,
  between fields 16-20, between sections 24-32. Same thing, same size. Space inside a group < space between groups.
- **Ruling, gutters:** 16 on feed screens (media can bleed edge to edge), 20 on forms and settings.
- **Type (phone):** post body 16/24, UI text 15/20, meta 13/18 (floor 11, never lower), titles 20-24, large title per platform.
  One display size per screen. Weights 400/500, 600 rarely; hierarchy from size and colour, never 700-900.
  Sentence case everywhere. No tracked ALL-CAPS labels, no italic emphasis, no negative tracking at <= 16px.
  `tabular-nums` for counts. Layouts survive Dynamic Type / font scale at 130%.
- **Radius:** controls 6-8, cards/media 12, sheet top 14, avatars/pills 999. Nested radius = outer - padding (min 4).
- **Colour:** one neutral ramp lightly tinted toward Tribe's world; three text roles (primary, secondary, muted);
  one accent for the primary action, selection and the one number that matters, <= 2 uses per screen. Semantic colours
  only carry meaning. Contrast: body >= 4.5:1, large >= 3:1, in both themes. Tokens only, no literal hex in components.
- **Hairlines:** 0.5px native / 1px web, ink at 6-10%.
- **Ruling, fonts:** the mobile UI uses the platform face (SF / Roboto) for body, labels and controls, plus one chosen brand face
  for the wordmark and rare display moments. Web: one deliberately chosen family (not Inter, Roboto, Space Grotesk
  or Geist by reflex) + at most one partner. The same brand face appears on both.

## 4. Surfaces, depth, dark mode
- **Light:** raised = surface + 1px ring ink/8% + `0 1px 2px` ink/12%. No big soft blurs, and never a border plus a wide shadow on one element.
- **Dark** is first-class, not an inversion. Ground #0a0a0a-#121212 (not #000), text off-white (not #FFF). Elevation = lighter
  surface steps + hairline. No glows or lit top edges. Accents are lighter, desaturated siblings that still pass contrast.
- Fields and toggle tracks sink: one step darker in light, one lighter in dark.
- Theme differences live in tokens. No animation on theme switch.

## 5. Motion
- **Gate by frequency.** 100+/day (tab switch, scroll, keyboard, typing): none. Tens/day (press, like, select): <= 150ms.
  Occasional (sheet, modal, toast): standard. Rare (first post, onboarding done): may delight.
- Name the purpose in one word (feedback, spatial, state, explain, delight) or don't build it.
- **Easing:** default ease-out `cubic-bezier(.23,1,.32,1)`; on-screen move `(.77,0,.175,1)`; sheet `(.32,.72,0,1)`.
  Never ease-in on UI; linear only for progress.
- **Durations:** press 100-150, toggle 150-200, popover 150, content swap 200, modal 240, sheet ~300. UI < 300ms. Exit faster than enter.
- **Springs** for finger-driven motion: default {duration 400, dampingRatio 1}; snap-back {400, 0.8, + velocity};
  sheet {300, 0.8, + velocity}. Bounce only when a gesture carried momentum, never on button-triggered closes.
- Enter from scale 0.95 + opacity, never scale(0). Transform-origin at the trigger. Transform and opacity only. Always interruptible.
- Stagger 30-80ms only on a list's first load, never while scrolling.
- Reduced motion: keep opacity and colour, drop translate, scale and overshoot.
- **Never:** looping pulse on non-live things, shimmer on text, parallax, scroll-jacking, fade-in on every section,
  `transition: all`, animating width/height/top/left/margins, blur intensity or Android elevation.

## 6. Gestures and haptics
- During a drag, map 1:1 (no easing). On release, spring with the release velocity. Rubber-band at edges (max ~32px).
  Dismiss on distance (min(64px, 15% of height)) or flick velocity, in the direction it entered.
- Every gesture has a visible tap alternative (and a keyboard one on web).
- **Haptics** (expo-haptics, no-op on web): selection = step/detent; light impact = commit (like, send); medium = destructive confirm;
  notification = success/error. Fire on the same frame as the visual, once per event, never on scroll, never as the only feedback.

## 7. States (every data screen)
- Four states: loading, error, empty, content. Never flash "empty" while loading.
- **Loading:** a skeleton that mirrors the final layout on a slow first load. Spinners only inside buttons or as a subtle refetch hint.
- **Empty:** one block, a 24 icon unboxed, two lines (what's missing, then the next action), one action. Never fake data.
- **Error:** what happened and how to recover. Keep cached content visible with a non-blocking retry. Form errors sit
  under their field, keep the input and focus the first error.
- **Mutations:** block resubmit while pending. On failure, keep the draft and show an inline error. Close only after success.
  Optimistic like/follow/join with rollback.
- **Destructive:** state the consequence ("Delete this post and its 12 comments?") or offer Undo.
- Preview with empty, short, long and worst-case data (long names, counts 0/1/9999, no avatar) in both themes.

## 8. Social patterns (inferred from the rules above + platform norms; no source covers feeds)
- **Feed:** virtualized list with whole-row press. Avatar 36-40 at 999 radius; name 15/500, meta 13 muted.
  **Ruling:** "@handle · 2h" may use one middle dot (platform convention); no other middle-dot chains.
- **Counts:** compact (1.2k, 38k) with tabular-nums. Relative time (now, 2m, 3h, Mon, 12 Mar).
- **Media:** reserve the aspect ratio before load (no layout shift), blurhash/thumb placeholder, resized images in the feed.
  Tap opens a fullscreen viewer with pinch and swipe-to-dismiss.
- **Like:** optimistic, light haptic, <= 150ms pop on the icon only, count tweens. Double-tap-to-like on media is optional.
- **Overflow / long-press menu** (native menu): Report, Block, Mute, Copy link. Destructive item last, in red.
- **Composer:** sheet or modal, autofocus, draft persisted. Counter only near the limit; Post disabled until valid. Toolbar tracks the keyboard.
- **Comments and DMs:** input pinned above the keyboard. DMs show newest at the bottom with grouped timestamps and quiet delivery state.
- **Notifications:** grouped by type and time. Unread = subtle surface tint + count. Tapping lands on the exact item.
- **Paging:** pull-to-refresh, cursor-based infinite scroll, and an explicit end-of-feed state.
- **Onboarding:** 0-3 intro frames, then auth + college verification as a short flow. Segmented 6px progress, one field per line,
  full-width Continue, Skip only where skipping is safe.

## 9. Copy
- Plain words that only fit Tribe. Actions are verb + object ("Post", "Join club", "Send request"). Keep the same name through
  a flow ("Publish" becomes "Published"). Use second person and numerals for counts.
- No exclamation marks, greeting headlines ("Welcome back 👋"), hype words (supercharge, seamless, unlock, magic,
  revolutionize, AI-powered), trailing periods on labels/buttons/headings, em-dash habits, or "..." (use "…").
- Errors name the problem and the fix, without apologising. Empty states invite action. Short labels ("Search").
- Never invent metrics, testimonials, logos, "trusted by" or fake activity. Seed/demo data is approved scope only: plausible, clearly demo.
- Brand voice: write `TONE.md` with the user (voice do/don't, lexicon, channel rules) before any marketing copy.

## 10. Never (AI-slop tells)
- Violet, indigo or purple-to-blue gradients; gradient text; glows and coloured shadows; decorative glass or blur; radial washes, blobs, orbs.
- Emoji as icons, mixed icon sets, or icons with their own colours. One set, one size (20-24 mobile, 16-18 web), one stroke, coloured by text role.
- Cards in cards; same-size icon+heading+text grids as structure; a side-tab accent border on rounded boxes; hero-metric
  triptychs; eyebrows/kickers above headings; 01/02/03 on non-sequences; a uniform 16px radius on everything.
- Arrows glued to link text, decorative status dots, "New ✨" or "PRO 🚀" badges.
- Web-shaped controls in the native app, custom modals where a sheet fits, hover-only affordances.
- **Template test:** swap "Tribe" for another app's name. If the screen still fits, push direction, copy and signature harder.

## 11. Web mirror extras
- Same tokens, vocabulary and states as mobile.
- Instant focus-visible ring everywhere; fully keyboard operable; navigation is `<a>`/`<Link>`, never `div onClick`.
- State in the URL; scroll restored on back.
- `color-scheme` and `theme-color` per theme; `overflow-x: clip` on html and body.
- Grid tracks `minmax(0,1fr)`; explicit image dimensions.
- Respect `prefers-reduced-motion`.
- Layout: feed column 600-680 max, side rails only at >= 1024, container capped and centred.
