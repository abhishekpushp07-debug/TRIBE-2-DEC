// Profile's account section (Tribe 8 P6, REQ-24): the masked email and "Sign out", which returns to Welcome.
import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { gutter, hairlineWidth, layout, radius, space, type, useColors } from "@/src/design";
import { t } from "@/src/i18n";
import { TribePressable } from "@/src/shell/pressable";

import { signOut, useAuth } from "./session";

export function AccountSection() {
  const c = useColors();
  const router = useRouter();
  const auth = useAuth();
  const [busy, setBusy] = useState(false);
  if (auth.status !== "signed_in") return null;

  const out = async () => {
    setBusy(true);
    await signOut();
    setBusy(false);
    router.replace("/welcome");
  };

  return (
    <View testID="profile-account" style={styles.wrap}>
      <View style={[styles.group, { backgroundColor: c.surface, borderColor: c.hairline }]}>
        <View style={styles.row}>
          <Text style={[type.meta, { color: c.textMuted }]}>{t("auth.account.signedInAs")}</Text>
          <Text testID="profile-masked-email" style={[type.ui, { color: c.textPrimary }]}>{auth.account?.email_masked ?? ""}</Text>
        </View>
        <View style={{ height: hairlineWidth, backgroundColor: c.hairline }} />
        <TribePressable testID="profile-sign-out-button" label={t("auth.signOut")} onPress={busy ? undefined : out}
          aria-busy={busy || undefined} style={styles.action}>
          {busy ? <ActivityIndicator color={c.danger} /> : null}
          <Text style={[type.ui, { color: c.danger }]}>{t("auth.signOut")}</Text>
        </TribePressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", maxWidth: layout.contentMax, alignSelf: "center", paddingHorizontal: gutter.form, paddingTop: space.l },
  group: { borderRadius: radius.card, borderWidth: hairlineWidth, overflow: "hidden" },
  row: { paddingHorizontal: space.m, paddingVertical: space.m12, gap: space.xxs },
  action: { minHeight: 48, paddingHorizontal: space.m, flexDirection: "row", alignItems: "center", gap: space.s },
});
