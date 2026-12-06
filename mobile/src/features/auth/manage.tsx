// Tribe 9 P4 (REQ-26..29, D-35): the plain page frame for Devices and Sign-in methods: back, title, keyboard-aware scroll.
import { type ReactNode } from "react";
import { RefreshControl, StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { gutter, hairlineWidth, layout, radius, space, type, useColors } from "@/src/design";
import { type StringKey } from "@/src/i18n";
import { BackButton } from "@/src/shell/back-button";

import type { Problem } from "./api";

export function Page({ testID, title, children, refresh }: {
  testID: string; title: string; children: ReactNode;
  refresh?: { refreshing: boolean; onRefresh: () => void }; // T19 P3b: pull to refresh, where a page lists live data
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View testID={testID} style={{ flex: 1, backgroundColor: c.ground }}>
      <View style={[styles.header, { paddingTop: insets.top, borderColor: c.hairline }]}>
        <BackButton testID={`${testID}-back-button`} />
        <Text accessibilityRole="header" style={[type.title, { color: c.textPrimary }]}>{title}</Text>
      </View>
      <KeyboardAwareScrollView bottomOffset={space.l} keyboardShouldPersistTaps="handled"
        refreshControl={refresh ? <RefreshControl testID={`${testID}-refresh`} refreshing={refresh.refreshing} onRefresh={refresh.onRefresh} tintColor={c.accent} /> : undefined}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + space.l }]}>
        <View style={styles.column}>{children}</View>
      </KeyboardAwareScrollView>
    </View>
  );
}

export function Group({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={[styles.group, { backgroundColor: c.surface, borderColor: c.hairline }]}>{children}</View>;
}

/** The server's English problem titles for these screens, mapped once to the string table. */
export const TITLE_KEYS = {
  "This email can't be added.": "methods.cantAdd",
  "You can have up to 2 emails and 1 Google sign-in.": "methods.cap",
  "You can't remove your only sign-in method.": "methods.last",
  "Something changed at the same time. Try again.": "methods.busy",
  "Use 1 to 40 characters for the name.": "devices.rename.invalid",
} as const;

export function problemKey(p: Problem): StringKey {
  if (p.status === 0) return "auth.network";
  if (p.busy) return "common.tryAgainMoment"; // T11 REQ-18: still shed after the retries
  if (p.status === 429) return "auth.tryAgainIn";
  if (p.reason === "code_wrong") return "auth.code.wrong";
  if (p.reason === "code_expired") return "auth.code.expired";
  return (TITLE_KEYS as Record<string, StringKey>)[p.title] ?? "devices.failed";
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: space.s, minHeight: layout.titleBar, paddingHorizontal: space.s,
    borderBottomWidth: hairlineWidth },
  scroll: { flexGrow: 1, paddingTop: space.l },
  column: { width: "100%", maxWidth: layout.contentMax, alignSelf: "center", paddingHorizontal: gutter.form, gap: space.l },
  group: { borderRadius: radius.card, borderWidth: hairlineWidth, overflow: "hidden" },
});
