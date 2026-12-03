// Legacy key names for the starter components (error boundary). Every value is mapped from the canonical
// Tribe tokens in src/design/tokens.ts; this file holds no colour of its own. New code imports "@/src/design".
//
// Styling: build sheets with makeStyles so colours follow the active scheme. Never call StyleSheet.create
// with colour values at module level.

import { useMemo } from "react";
import { palette, type Palette } from "./design/tokens";
import { Appearance, StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from "react-native";

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

export type ColorScheme = "light" | "dark";

function fromTokens(p: Palette) {
  return {
    surface: p.ground,
    onSurface: p.textPrimary,
    surfaceSecondary: p.surface,
    onSurfaceSecondary: p.textSecondary,
    surfaceTertiary: p.sunken,
    onSurfaceTertiary: p.textSecondary,
    surfaceInverse: p.textPrimary,
    onSurfaceInverse: p.ground,
    muted: p.textMuted,
    brand: p.accent,
    onBrand: p.onAccent,
    brandPrimary: p.accent,
    onBrandPrimary: p.onAccent,
    brandSecondary: p.sunken,
    onBrandSecondary: p.textPrimary,
    brandTertiary: p.sunken,
    onBrandTertiary: p.textPrimary,
    success: p.accent,
    onSuccess: p.onAccent,
    warning: p.danger,
    onWarning: p.ground,
    error: p.danger,
    onError: p.ground,
    info: p.stampInk,
    onInfo: p.ground,
    border: p.hairline,
    borderStrong: p.focusRing,
    divider: p.hairline,
  };
}

const light = fromTokens(palette.light);

export type ThemeColors = typeof light;

export const defaultScheme = "light" satisfies ColorScheme;

export const themes: { light: ThemeColors; dark?: ThemeColors } = { light, dark: fromTokens(palette.dark) };

// In-app theme toggle, only after `dark` exists in `themes`. Call
// setColorScheme("dark"), setColorScheme("light"), or setColorScheme(null) to
// follow the device. Every useTheme() consumer re-renders. Persisting the
// choice and re-applying it on launch is the toggle's job.
export function setColorScheme(scheme: ColorScheme | null) {
  // RN 0.86 re-reads the device scheme only for the literal "unspecified";
  // null would pin useColorScheme() to null and the app to light.
  Appearance.setColorScheme?.(scheme ?? "unspecified");
}

// Keep native surfaces (alerts, pickers, navigation chrome) on the schemes this
// app ships: light only forces light; once `dark` exists the device decides.
// Optional call because react-native-web does not implement it.
setColorScheme?.(themes.dark ? null : defaultScheme);

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  const system = useColorScheme();
  const scheme: ColorScheme = (system === "light" || system === "dark") && themes[system] ? system : defaultScheme;
  return { scheme, colors: themes[scheme] ?? themes.light };
}

// Themed StyleSheet: returns a hook that builds the sheet from the active
// scheme's colors and memoizes it until the scheme changes.
export function makeStyles<T extends NamedStyles<T>>(factory: (colors: ThemeColors) => T): () => T {
  return function useStyles(): T {
    const { colors } = useTheme();
    return useMemo(() => StyleSheet.create(factory(colors)), [colors]);
  };
}


