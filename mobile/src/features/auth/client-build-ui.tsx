// Tribe 12 P4 (REQ-14, D-35): the plain upgrade screen (426) and the one-per-session deprecation notice.
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";

import { gutter, hairlineWidth, layout, space, type, useColors } from "@/src/design";
import { t } from "@/src/i18n";
import { TribePressable } from "@/src/shell/pressable";

import { dismissDeprecation, getClientBuild, showDeprecationNotice, subscribeClientBuild } from "./client-build";
import { signOut, useAuth } from "./session";

function useClientBuild() {
  return useSyncExternalStore(subscribeClientBuild, getClientBuild, getClientBuild);
}

/** While this build is blocked, the upgrade screen replaces the app; sign-out stays reachable. */
export function UpgradeGate({ children }: { children: ReactNode }) {
  const build = useClientBuild();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const auth = useAuth();
  const [busy, setBusy] = useState(false);
  if (!build.upgradeRequired) return <>{children}</>;
  return (
    <View testID="upgrade-required-screen" style={[styles.page, { backgroundColor: c.ground, paddingTop: insets.top + space.xl,
      paddingBottom: insets.bottom + space.l }]}>
      <View style={styles.column}>
        <Text testID="upgrade-required-title" accessibilityRole="header" style={[type.title, { color: c.textPrimary }]}>
          {t("update.title")}
        </Text>
        <Text testID="upgrade-required-body" style={[type.body, { color: c.textSecondary }]}>{t("update.body")}</Text>
        {auth.status === "signed_in" ? (
          <TribePressable testID="upgrade-required-sign-out-button" label={t("auth.signOut")} aria-busy={busy || undefined}
            onPress={busy ? undefined : () => { setBusy(true); void signOut().finally(() => setBusy(false)); }}
            style={[styles.button, { borderColor: c.hairline }]}>
            {busy ? <ActivityIndicator color={c.textPrimary} /> : null}
            <Text style={[type.ui, { color: c.textPrimary }]}>{t("auth.signOut")}</Text>
          </TribePressable>
        ) : null}
      </View>
    </View>
  );
}

/** One dismissible notice per session while the server says this build is deprecated. T12-R2: an inline banner that
 *  takes the top safe area; everything below (the stack, its header and Back, the tabs) gets a top inset of 0, so
 *  navigation is never covered. */
export function DeprecationFrame({ children }: { children: ReactNode }) {
  const build = useClientBuild();
  const c = useColors();
  const insets = useSafeAreaInsets();
  if (!showDeprecationNotice(build)) return <>{children}</>;
  return (
    <View style={styles.frame}>
      <View testID="deprecation-notice" style={[styles.notice, { paddingTop: insets.top, backgroundColor: c.surface,
        borderBottomColor: c.hairline }]}>
        <Text style={[type.body, styles.noticeText, { color: c.textPrimary }]}>{t("update.notice")}</Text>
        <TribePressable testID="deprecation-notice-dismiss-button" label={t("update.dismiss")} onPress={dismissDeprecation}
          style={styles.dismiss}>
          <Text style={[type.ui, { color: c.textPrimary }]}>{t("update.dismiss")}</Text>
        </TribePressable>
      </View>
      <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
        <View style={styles.frame}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: gutter.form },
  column: { width: "100%", maxWidth: layout.contentMax, alignSelf: "center", gap: space.m },
  button: { minHeight: layout.target, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.s,
    borderWidth: hairlineWidth, borderRadius: 8, paddingHorizontal: space.m, alignSelf: "flex-start" },
  frame: { flex: 1 },
  notice: { flexDirection: "row", alignItems: "center", gap: space.s, borderBottomWidth: hairlineWidth,
    paddingLeft: gutter.form },
  noticeText: { flex: 1 },
  dismiss: { minHeight: layout.target, minWidth: layout.target, justifyContent: "center", paddingHorizontal: space.m },
});
