// Tribe design tokens: the single source of every colour, spacing, radius, type, motion and hairline value.
// Light and dark live side by side and use the same keys. Pure TypeScript (no React Native import), so the
// contrast test can load it in plain Node. Direction: /app/memory/product/DESIGN.md · numbers: tribe-design §3–5.

export type Scheme = "light" | "dark";

/** Warm paper neutrals, ink text, one ink-green accent. Never pure #FFF for the page, never #000 for dark. */
export const palette = {
  light: {
    ground: "#F6F3EC", // the page: notice-board paper
    surface: "#FCFAF5", // raised: sheets, bars, the side rail
    sunken: "#ECE7DC", // fields, toggle tracks, pressed rows (one step darker in light)
    textPrimary: "#1D1B17",
    textSecondary: "#4A463E",
    textMuted: "#635E54",
    accent: "#0E6E5C", // ink green: primary action, selected state, the one number that matters (≤ 2 per screen)
    onAccent: "#FCFAF5",
    stampInk: "#46625A", // the audience stamp: muted stamp-pad ink, not the accent
    danger: "#9E3328",
    focusRing: "#0E6E5C",
    hairline: "rgba(29, 27, 23, 0.09)", // ink at 9 %
    shadow: "rgba(29, 27, 23, 0.12)", // raised: 0 1px 2px ink/12 %
    scrim: "rgba(29, 27, 23, 0.32)", // behind sheets
  },
  dark: {
    ground: "#121211",
    surface: "#1B1B19",
    sunken: "#262622", // one step lighter in dark
    textPrimary: "#ECE9E2",
    textSecondary: "#BEB9AF",
    textMuted: "#9A958B",
    accent: "#63B7A2", // lighter, desaturated sibling of the ink green
    onAccent: "#0F1A17",
    stampInk: "#95AAA3",
    danger: "#E8968A",
    focusRing: "#63B7A2",
    hairline: "rgba(236, 233, 226, 0.10)",
    shadow: "rgba(0, 0, 0, 0)", // dark elevation = lighter surface + hairline, no shadow
    scrim: "rgba(0, 0, 0, 0.5)",
  },
} as const;

export type ColorToken = keyof (typeof palette)["light"];
export type Palette = { [K in ColorToken]: string };

/** Text and icon roles, and the backgrounds they may sit on. The contrast test walks every pair. */
export const textRoles = ["textPrimary", "textSecondary", "textMuted", "accent", "stampInk", "danger"] as const;
export const backgrounds = ["ground", "surface", "sunken"] as const;
/** Fill/on-fill pairs that must also pass as body text. */
export const fillPairs = [["onAccent", "accent"]] as const;
/** Non-text UI that must reach 3:1 against every background (WCAG 1.4.11). */
export const uiRoles = ["focusRing"] as const;

/** 4 px grid ladder. Gutters: 16 on feed screens, 20 on forms and settings. */
export const space = { xxs: 2, xs: 4, s6: 6, s: 8, m12: 12, m: 16, l20: 20, l: 24, xl: 32, xxl: 48, xxxl: 64 } as const;
export const gutter = { feed: 16, form: 20 } as const;

export const radius = { control: 8, stamp: 4, card: 12, sheet: 14, pill: 999 } as const;

/** Phone type scale (size / line height). Weights 400 / 500, 600 rarely. Never 700–900. */
export const type = {
  largeTitle: { fontSize: 28, lineHeight: 34, fontWeight: "500" },
  title: { fontSize: 22, lineHeight: 28, fontWeight: "500" },
  body: { fontSize: 16, lineHeight: 24, fontWeight: "400" },
  ui: { fontSize: 15, lineHeight: 20, fontWeight: "400" },
  uiStrong: { fontSize: 15, lineHeight: 20, fontWeight: "500" },
  meta: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
  tab: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
  stamp: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
} as const;

/** The brand face: Fraunces, wordmark and rare display moments only. */
export const brandFont = { family: "Fraunces-Wordmark", size: 26, lineHeight: 32 } as const;

/** Motion: durations in ms, easings as cubic-bezier control points. UI < 300 ms; exit faster than enter. */
export const motion = {
  press: 120,
  toggle: 180,
  popover: 150,
  swap: 200,
  modal: 240,
  sheetEnter: 300,
  sheetExit: 220,
  pressScale: 0.97,
  iconPressScale: 0.92,
  easeOut: [0.23, 1, 0.32, 1],
  onScreen: [0.77, 0, 0.175, 1],
  sheet: [0.32, 0.72, 0, 1],
} as const;

export const hairline = { native: 0.5, web: 1 } as const;

/** Shell geometry. Targets ≥ 44 pt; the rail replaces the bottom bar at ≥ 1024 px. */
export const layout = { target: 44, iconSize: 22, iconStroke: 1.75, titleBar: 52, railWidth: 232, railBreakpoint: 1024, contentMax: 680, sheetRow: 56 } as const;
