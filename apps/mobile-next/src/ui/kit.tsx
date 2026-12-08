// The screen kit: every control is a labelled Button of at least 48dp; every screen shows one of five states with words.
import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type TextStyle, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { useApp } from "../app-state";
import { fontFamily, lineFactor, radius, space, type as T, type TypeName } from "./theme";
export const STATES = ["loading", "empty", "ready", "failed", "access_changed"] as const;
export type ScreenState = (typeof STATES)[number];

export function Txt({ v = "body", muted, color, style, children, testID, role }: { v?: TypeName; muted?: boolean; color?: string; style?: TextStyle; children: React.ReactNode; testID?: string; role?: "header" }) {
  const { colors, lang, fontScale } = useApp(); const t = T[v]; const size = t.size * fontScale;
  return <Text testID={testID} accessibilityRole={role} style={[{ fontFamily: fontFamily(lang, t.weight), fontSize: size, lineHeight: Math.round(size * t.line * lineFactor(lang)), color: color ?? (muted ? colors.muted : colors.ink) }, style]}>{children}</Text>;
}

export function Button({ label, onPress, kind = "primary", selected, testID, style }: { label: string; onPress: () => void; kind?: "primary" | "quiet" | "chip"; selected?: boolean; testID?: string; style?: ViewStyle }) {
  const { colors } = useApp();
  const bg = kind === "primary" ? colors.accent : kind === "chip" && selected ? colors.accentSoft : "transparent";
  const fg = kind === "primary" ? colors.accentInk : kind === "chip" && selected ? colors.accent : colors.ink;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!selected }} onPress={onPress} hitSlop={4}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, borderColor: kind === "primary" ? colors.accent : selected ? colors.accent : colors.border, opacity: pressed ? 0.75 : 1 }, kind === "chip" && s.chip, style]}>
      <Txt v="label" color={fg}>{label}</Txt>
    </Pressable>
  );
}

export function Screen({ children, title, back, scroll = true }: { children: React.ReactNode; title?: string; back?: () => void; scroll?: boolean }) {
  const { colors } = useApp(); const insets = useSafeAreaInsets(); const { t } = useTranslation();
  const head = (title || back) && (
    <View style={[s.head, { paddingTop: insets.top + space.sm, borderBottomColor: colors.border, backgroundColor: colors.bg }]}>
      {back && <Button kind="quiet" label={t("common.back")} onPress={back} testID="nav-back" />}
      {title && <Txt v="title" role="header" style={{ marginLeft: back ? space.sm : 0, flexShrink: 1 }}>{title}</Txt>}
    </View>
  );
  const pad = { paddingHorizontal: space.lg, paddingTop: head ? space.lg : insets.top + space.xl, paddingBottom: insets.bottom + space.xl };
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {head}
      {scroll ? <ScrollView contentContainerStyle={pad}>{children}</ScrollView> : <View style={[{ flex: 1 }, pad]}>{children}</View>}
    </View>
  );
}

/** One of the five states, with its own words from states.<screen>.<state>. */
export function StateView({ screen, state, onRetry, children }: { screen: string; state: ScreenState; onRetry?: () => void; children?: React.ReactNode }) {
  const { t } = useTranslation(); const { colors } = useApp(); const k = `states.${screen}.${state}`;
  return (
    <View testID={`state-view-${state}`} style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]} accessibilityLiveRegion="polite">
      {state === "loading" && <ActivityIndicator color={colors.accent} accessibilityLabel={t(`${k}.title`)} style={{ alignSelf: "flex-start", marginBottom: space.sm }} />}
      <Txt v="title" color={state === "failed" ? colors.danger : undefined}>{t(`${k}.title`)}</Txt>
      <Txt muted style={{ marginTop: space.xs }}>{t(`${k}.body`)}</Txt>
      {state === "ready" && children}
      {(state === "failed" || state === "access_changed") && onRetry && <Button label={t("common.retry")} onPress={onRetry} style={{ marginTop: space.md, alignSelf: "flex-start" }} testID={`state-retry-${state}`} />}
    </View>
  );
}

export function StatusPill({ status }: { status: "checking" | "online" | "degraded" | "offline" }) {
  const { colors } = useApp(); const { t } = useTranslation();
  const dot = { online: colors.ok, checking: colors.muted, degraded: colors.warn, offline: colors.danger }[status];
  return (
    <View testID="connection-status" accessible accessibilityLabel={t(`status.${status}`)} style={[s.pill, { borderColor: colors.border }]}>
      <View style={[s.dot, { backgroundColor: dot }]} /><Txt v="small" muted>{t(`status.${status}`)}</Txt>
    </View>
  );
}

export function OfflineBanner() {
  const { online, colors } = useApp(); const { t } = useTranslation(); const insets = useSafeAreaInsets();
  if (online) return null;
  return (
    <View testID="offline-banner" accessibilityLiveRegion="assertive" style={[s.banner, { paddingTop: insets.top + space.sm, backgroundColor: colors.raised, borderBottomColor: colors.border }]}>
      <Txt v="label">{t("offline.title")}</Txt><Txt v="small" muted>{t("offline.body")}</Txt>
    </View>
  );
}

const s = StyleSheet.create({
  btn: { minHeight: 48, minWidth: 48, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.pill, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  chip: { flexShrink: 0, paddingHorizontal: 14 },
  head: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.md, paddingBottom: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.lg, marginTop: space.md },
  pill: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6, gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  banner: { paddingHorizontal: space.lg, paddingBottom: space.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
