// React Native face of the design tokens. Components import from here (or from "@/src/theme" for the
// legacy key names); no component writes a colour literal (enforced by eslint.config.js).
import { useColorScheme } from "react-native";

import { brandFont, gutter, hairline, layout, motion, palette, radius, space, type, type Palette, type Scheme } from "./tokens";

export { brandFont, gutter, layout, motion, palette, radius, space, type };
export type { Palette, Scheme };

export const hairlineWidth = process.env.EXPO_OS === "web" ? hairline.web : hairline.native;

export const fontSources = { [brandFont.family]: require("./fonts/Fraunces-Wordmark.ttf") };

export function useScheme(): Scheme {
  return useColorScheme() === "dark" ? "dark" : "light";
}

export function useColors(): Palette {
  return palette[useScheme()];
}

/** Light raised surface: 1 px ink ring + 0 1px 2px ink/12 %. Dark: hairline only (no shadow). */
export function raised(c: Palette, scheme: Scheme) {
  return scheme === "light"
    ? { boxShadow: `0 0 0 1px ${c.hairline}, 0 1px 2px ${c.shadow}` }
    : { borderWidth: hairlineWidth, borderColor: c.hairline };
}
