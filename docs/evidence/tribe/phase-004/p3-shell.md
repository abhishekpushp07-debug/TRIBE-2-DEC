# Tribe 4 · P3 · Five-tab shell, Create sheet and title bar (CS-145)

Labels: **observed** = Expo web preview at 390 × 844 and 1280 × 800, driven by Playwright, 2026-12-03 (UTC). Native feel on a device: **unverified**.

## Structure
- **Registry:** `mobile/src/shell/registry.ts` is the versioned registry (v1), with exactly five entries: Home, Colleges, Tribes, Connections, Create.
  - `defineTabs` refuses a sixth entry, a duplicate id, or a route/kind mismatch, and the result is frozen.
  - The `enabled` flag per entry is the client-side seam for Tribe 5 server flags. It lives in the registry only.
- **Routes:**

  | Route | Shows |
  |---|---|
  | `app/(tabs)/` | `home`, `colleges`, `tribes`, `connections`, plus `index`, which redirects to `/home` and is hidden from the bar |
  | `app/search.tsx`, `app/inbox.tsx`, `app/profile.tsx` | stacked screens in the root stack |
  | `app/+not-found.tsx` | the not-available screen |

- **Back paths:** the root stack anchor is `(tabs)` and the tabs anchor is `home` (`backBehavior="initialRoute"`). Cold deep links to stacked screens therefore go back to Home.
- **Create** is an action, not a route. It opens a native `Modal` sheet over the current tab, so the selected tab and its scroll position never change.
  - Reduced motion uses `fade` (opacity only); otherwise the sheet slides in.
- **Tab bar:** a custom bar on expo-router JS `Tabs`. At 1024 px or wider it becomes a side rail (`tabBarPosition: left`), in the same order.
  - **Ruling:** `NativeTabs` cannot host an action entry (Create), and tribe-design §1 says tabs never animate. So JS `Tabs` is used on every platform, including iOS 26.
- **Icons:** expo-symbols — SF Symbols on iOS, Material Symbols outlined at weight 400 on Android and web. It is already a dependency.
  - **Ruling:** this is one outline set per platform. It is not a single cross-platform set; see the deviations in the summary.

## Browser checks [observed]
| Check | Result |
|---|---|
| `/` | redirects to `/home`; one tab bar in the DOM |
| Tap Colleges, then Create | the sheet opens; the URL stays `/colleges`; `aria-selected` is Colleges |
| Escape on the open sheet | the sheet closes and focus returns to Create |
| Colleges, then Inbox, then Back | back on `/colleges`, Colleges selected |
| Cold `/profile`, then Back | `/home`, Home selected |
| Cold `/connections` | Connections selected |
| Cold `/does-not-exist` | the not-available screen with 0 visible tabs; "Back to Home" reaches `/home` with a single Home in the DOM |
| 1280 px | the side rail is present and there is no bottom bar |
| Hindi browser plus dark scheme | Hindi tabs, sheet rows and stamps; dark ground |
| Console on reload | no errors; no backend URL or environment value printed |
