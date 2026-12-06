---
name: react-web
description: Use when building or reviewing Tribe's React web app (mirror of the Expo app): performance, component APIs, web interface guidelines, forms, accessibility, browser checks.
---

# React web for Tribe

Sources: vercel react-best-practices (ranked by impact), composition-patterns, web-interface-guidelines (AGENTS.md),
anthropic webapp-testing. **Measured stack** (/app/frontend/package.json): react ^19 · react-router-dom ^7.5 · react-scripts 5 (CRA) · tailwindcss ^3.4.
UI rules come from tribe-design; this file covers web engineering.

## 1. Performance, in impact order
1. **Waterfalls (critical):** start independent requests together (parallel queries / Promise.all), fetch at the route level
   rather than deep in the tree, await late, check cheap sync conditions before awaiting remote ones.
2. **Bundle (critical):**
   - No barrel imports (import icons by path).
   - `React.lazy` per route and for heavy parts (media viewer, emoji picker, editor).
   - Load features on activation; defer analytics until after first render; preload on hover/focus.
3. **Fetching:** TanStack Query for dedupe and cache; passive scroll listeners; one global listener per event; version and minimize localStorage.
4. **Re-renders:**
   - Derive state during render (no effect-syncing).
   - Primitive effect deps; functional setState; lazy useState init.
   - Never define components inside components.
   - Refs for high-frequency values; `startTransition` / `useDeferredValue` for search.
   - Memo expensive subtrees; hoist non-primitive default props.
5. **Rendering:** `cond ? <X/> : null`, never `&&` with numbers; virtualize lists > 50 items (or `content-visibility`); hoist static JSX.
6. **JS:** Map/Set for repeated lookups; one pass over arrays; `toSorted()`; `requestIdleCallback` for non-critical work.
- Server/RSC/Next.js rules exist upstream but don't apply to this client SPA.

## 2. Component APIs
- No boolean mode props. Build explicit variants (`<PostComposer/>`, `<ReplyComposer/>`) instead.
- Compound components over shared context; `children` over `renderX` props.
- The provider owns state behind a `{state, actions, meta}` interface; lift state into providers when siblings need it.
- React 19: `use()` instead of `useContext`; `ref` is a prop (no `forwardRef`).

## 3. Interface guidelines
- **Keyboard and focus:**
  - Full keyboard support per WAI-ARIA APG; an instant `:focus-visible` ring and never `outline: none` without a replacement.
  - Dialogs trap focus, move it in and return it on close; Esc closes.
- **Targets:** >= 24px (>= 44px on touch); mobile input font >= 16px; never disable zoom; `touch-action: manipulation`.
- **Forms:**
  - Never block paste. Enter submits (Cmd/Ctrl+Enter in a textarea).
  - Submit stays enabled until the request starts, then shows a spinner next to the same label.
  - Validate after typing; errors inline; focus the first error.
  - Set `autocomplete`, `name`, `type`, `inputmode`. Trim values. Warn on unsaved changes. The label and its control are one hit target.
- **Navigation:** state in the URL (tab, filter, open post); scroll restored on Back/Forward; `<a>`/`<Link>` for navigation, never `div onClick`.
- **Feedback:** optimistic UI with rollback or Undo; confirm destructive actions; toasts in a polite `aria-live` region.
- **Touch and drag:** `overscroll-behavior: contain` in modals and sheets; every gesture has a tap and a keyboard alternative.
- **Motion:** honour `prefers-reduced-motion`; transform/opacity only; never `transition: all`; interruptible.
- **Accessibility and content:**
  - Native semantics before ARIA; `aria-label` on icon-only buttons; never colour alone for status.
  - Heading levels in order + a skip link; `<title>` per route; skeletons mirror the content.
  - `line-clamp` and `min-w-0` on flex children; `Intl.*` for dates and numbers; `…` not `...`; non-breaking space in "10 MB".
- **Performance:** explicit image dimensions (no CLS); preload above-the-fold images and lazy-load the rest; mutations feel < 500ms;
  profile with CPU/network throttling.
- **Theming:** `color-scheme` on `<html>`, `theme-color` per theme, more contrast on hover/active/focus, safe-area insets.

## 4. Browser checks (webapp-testing pattern)
- Look first, then act: wait for `networkidle`, take a full-page screenshot, read the rendered DOM, then choose selectors
  (role/text/`data-testid`). Use explicit waits; capture console errors (a JS error is a bug before any taste call); close the browser.
- A `data-testid` on every interactive element and every state container, matching the mobile `testID` names where screens match.

## 5. Parity with mobile
- One token source shared by both apps. Same copy, same states, same API contracts.
- Web-only additions: hover states, wider layouts (feed column 600-680, rails at >= 1024), keyboard shortcuts only if approved.
