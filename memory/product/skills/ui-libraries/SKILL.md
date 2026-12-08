---
name: ui-libraries
description: Use when choosing or reviewing a UI library, component, animation, chart, toast, command menu, carousel, drag-and-drop, design-system generator or UI test tool for Tribe web, Tribe Expo or AItools. Also covers the "advisor" second-opinion method.
---

> **SUPERSEDED IN PART (owner, 2026-12-07; D-150):** the visual direction is now **Galaxy Glass** (transparent, lucid glass over a living galaxy). See `try/GALAXY-GLASS.md`, which overrides any rule here on colour, purple, gradients, glow, Magic UI, Glow Border, Marquee or Bounce, and the paper/ink/teal look. The contrast floors, reduced motion, platform patterns, five states and Hindi parity in this file still apply.

# UI libraries for Tribe (from the owner's list of 17 GitHub repos, 2026-12-03)

- **Status:** a stack fact (measured) plus research (inferred).
- **Stack fact:** `/app/frontend` already ships shadcn/ui, Radix, Tailwind 3.4, Lucide, Sonner, cmdk, Embla and input-otp (`src/components/ui/*`).
- **The rule:** the existing Tribe tokens come first.
  - A library supplies **behaviour** (focus, keyboard, positioning, gestures), never a new look.
  - Every visual passes `tribe-design` (warm paper, ink green, no purple, gradients or glow).

## 1. The 17, mapped (web → Expo equivalent → verdict)
| # | Repo | Use for | Web | Expo / React Native | Verdict |
|---|---|---|---|---|---|
| 01 | nextlevelbuilder/ui-ux-pro-max-skill | generating a design system (style, palette, type, anti-patterns, tokens as DTCG/CSS) | — | — | **Reference only.** Tribe's system is decided (`DESIGN.md`, D-tokens). Use its anti-pattern and pre-delivery checklists in review, and for the AItools brand if needed. |
| 02 | excalidraw | hand-drawn wireframes | yes | — | **Use for planning** wireframes, and as an AItools "whiteboard" candidate (MIT). |
| 03 | shadcn/ui | copy-in components | **in use** | — | **Use.** Restyle with Tribe tokens. |
| 04 | Radix Primitives | accessible headless primitives | **in use** | — | **Use** (dialogs, menus, popovers). |
| 05 | Tailwind CSS | responsive layout | **in use** (3.4) | NativeWind possible | **Web yes.** Mobile keeps `src/design/tokens.ts` StyleSheet, with one token source exported to both. |
| 06 | Lucide | icons | yes | `lucide-react-native` **in use** | **The only icon set** (1.75 px, 22 px, `icons.ts`). |
| 07 | Motion (framer) | layout and interaction animation | yes | Reanimated (already used by the sheet) | **Use**, honouring reduced motion; 150–250 ms. |
| 08 | Magic UI | glowing borders, shimmer | — | — | **Don't use for Tribe** (no-glow rule). AItools marketing only, after review. |
| 09 | Floating UI | tooltip and popover positioning | via Radix | — | Already inside Radix; no direct dependency. |
| 10 | cmdk | command or search menu | **in use** | custom list + `TextInput` | **Use** for web search (⌘K) and an AItools tool finder. |
| 11 | Sonner | toasts | **in use** | `sonner-native` (needs Reanimated 4) or `react-native-toast-message` | **Use.** One toast API per platform; copy from i18n. |
| 12 | Embla | swipeable gallery | **in use** | `react-native-reanimated-carousel` | **Use** for media galleries (Tribe 16+). |
| 13 | dnd kit | drag to reorder | yes | gesture-handler + Reanimated (no direct port) | **Use when needed** (pin order, AItools PDF page order). Always offer a keyboard path. |
| 14 | Recharts | charts | yes | `victory-native` (Skia, Reanimated 4) | **Use** for creator and admin stats and AItools reports. |
| 15 | Storybook | every component state in one place | yes | Storybook RN | **Candidate:** a component-state gallery covering the AItools showcase and design-review evidence. |
| 16 | axe-core | accessibility scan | yes | — | **Use.** Every web route has 0 serious/critical results in CI and in e2e checks. |
| 17 | Playwright | cross-browser tests | yes | — (Expo web only) | **Use** (the tester's tool already). Add WebKit and Firefox runs for the web mirror. |

## 2. Showcase patterns worth stealing (Muse UI Lab grid)
- **A11y check, Type pairing, Color tokens, Button states, Focus ring:** a living "design system" page.
  - Candidate for an internal `/design` route (preview-only) and the AItools tool showcase.
- **Count up, Progress ring, Donut, Line chart:** AItools result screens (saved size, progress). They respect reduced motion.
- **Quick search, Confirm dialog, Toast stack, Checklist, Accordion:** standard Tribe patterns built on Radix/cmdk/Sonner.
- **Not for Tribe:** Glow border, Bounce loader, Marquee (they break the no-glow and calm-motion rules).

## 3. The "advisor" method (from Claude Code `/advisor`, docs code.claude.com/docs/en/advisor)
- **What it is:** in Claude Code, a stronger model (for example Fable) reviews the conversation at key points.
- **Here:** E3 cannot switch its own model, so the **method** is adopted instead. A fresh, independent reviewer gets the full context at three points:
  1. **Before committing to an approach on a big phase:** a written plan with options and the reason for the choice.
  2. **When the same error repeats twice:** stop, write down the root cause, and change the approach rather than retrying.
  3. **Before declaring done or deploy-safe:** an independent tester run (`e2e_tester`). Run a code or security review only when the owner asks for one, per platform rules.
- **Unavailable or timed-out reviewer:** that means **unverified**, never a pass. Retry it with a smaller scope.
