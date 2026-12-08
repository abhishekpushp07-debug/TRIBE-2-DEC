// P006 D (REQ-1519): the one token file: colour (light and dark), type, spacing, radius and the font stack.
// Calm warm ivory and ink, one confident accent (peacock teal). Fonts: Noto Sans + Noto Sans Devanagari.
import { Platform } from "react-native";
export const palette = {
  light: { bg: "#F6F2EA", surface: "#FFFDF8", raised: "#FFFFFF", ink: "#1B1A17", muted: "#6B655C", border: "#E6DFD3", accent: "#0E6E66", accentInk: "#FFFFFF", accentSoft: "#DCEDEA", ok: "#2F7D4F", warn: "#9A6416", danger: "#B23B32" },
  dark: { bg: "#14120F", surface: "#1E1B17", raised: "#26221D", ink: "#F3EEE5", muted: "#A39C90", border: "#332E27", accent: "#5CC2B5", accentInk: "#0B1A18", accentSoft: "#1D3532", ok: "#6FCF97", warn: "#F2C46D", danger: "#F08A80" },
} as const;
export type Colors = { [K in keyof (typeof palette)["light"]]: string };
export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;
export const type = {
  display: { size: 36, line: 1.2, weight: "semibold" }, title: { size: 22, line: 1.3, weight: "semibold" },
  body: { size: 16, line: 1.5, weight: "regular" }, label: { size: 15, line: 1.3, weight: "semibold" }, small: { size: 13, line: 1.45, weight: "regular" },
} as const;
export type TypeName = keyof typeof type;
export const FONT_FILES = {
  "NotoSans-Regular": require("../../assets/fonts/NotoSans-Regular.ttf"), "NotoSans-SemiBold": require("../../assets/fonts/NotoSans-SemiBold.ttf"),
  "NotoSansDevanagari-Regular": require("../../assets/fonts/NotoSansDevanagari-Regular.ttf"), "NotoSansDevanagari-SemiBold": require("../../assets/fonts/NotoSansDevanagari-SemiBold.ttf"),
};
/** Devanagari-safe stack: on the web the browser falls back glyph by glyph; on Android one family per language. */
export function fontFamily(lang: string, weight: "regular" | "semibold") {
  const w = weight === "semibold" ? "SemiBold" : "Regular";
  if (Platform.OS === "web") return `NotoSans-${w}, NotoSansDevanagari-${w}, "Noto Sans", "Noto Sans Devanagari", sans-serif`;
  return lang === "hi" ? `NotoSansDevanagari-${w}` : `NotoSans-${w}`;
}
/** Devanagari needs taller lines for its matras. */
export const lineFactor = (lang: string) => (lang === "hi" ? 1.12 : 1);
