# Tribe 4 · P4 · States, accessibility, large screens

Labels: **observed** = Expo web preview, driven by Playwright, 2026-12-03 (UTC). **Unverified** = needs a real device.

| REQ | What | Result | Label |
|---|---|---|---|
| 18 | Honest empty states | One 24 icon, two lines from the string table, no people, counts or content. Covers the 4 tabs, the 3 stacked screens, and the not-available screen | observed |
| 19 | Labels and roles | Tabs: `role=tab` + `aria-selected`; bar/rail: `role=tablist` + label; buttons: `role=button` + `aria-label`; sheet: `role=dialog` + `aria-modal`; rows: `listitem` with an `aria-label` that spells out type, audience and state. All from `t()`, so labels are Hindi in Hindi | observed |
| 19 | Keyboard | DOM order: title bar (Search, Inbox, Avatar), then the tab bar or rail. Opening the sheet moves focus to Close, and focus is trapped there. Enter on Close or Escape closes it, and focus returns to Create | observed |
| 19 | Focus ring | 2 px `focusRing` outline, offset −2 so a screen edge never clips it, on every shell control | observed |
| 20 | 130 % font scale | At 300 px, the layout equivalent of 130 % at 390, all five tab labels fit (`scrollWidth ≤ clientWidth`). Tab items size to their labels. Native: tab labels and stamps cap at 1.3×; titles and empty states scale freely | observed (web proxy); native unverified |
| 21 | Reduced motion | `useReducedMotion()` switches the sheet from `slide` to `fade`, so there is no translate or scale | code; behaviour on device unverified |
| 22 | Side rail at ≥ 1024 px | The rail shows the wordmark and the five entries in order; the content column and title bar are capped at 680 px and centred | observed |
| 23 | Safe areas and back | Insets on the title bar, bottom bar, rail, sheet and not-available screen. Native stacked screens keep the platform back button and edge-swipe; Android Back closes the sheet (`onRequestClose`). Web has an explicit labelled Back with a predictable path | observed (web); native unverified |

**Fix in this pocket:** the sheet now moves focus to Close on open. The scrim is no longer a focus stop: tapping outside still closes it, while Close and Escape/Back are the accessible paths.
