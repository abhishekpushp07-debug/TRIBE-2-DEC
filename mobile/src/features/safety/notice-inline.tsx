// Tribe 20 P2b (CS-137, REQ-174): the inline notice on my own Profile while a restriction is still open to appeal
// or under appeal. Inline in the column (the DeletionBanner pattern), never an overlay, stacked under it.
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { radius, space, type, useColors, hairlineWidth } from "@/src/design";
import { Button } from "@/src/features/auth/screens";
import { t } from "@/src/i18n";

import { hasActiveNotice, mergeNotices } from "./appeal-logic";
import { useNotices } from "./notices-screen";

export function NoticeInline({ style }: { style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const router = useRouter();
  const q = useNotices();
  const [now] = useState(() => Date.now()); // fresh on every Profile visit (the screen remounts)
  const rows = mergeNotices((q.data?.pages ?? []).map((p) => p.notices));
  if (!hasActiveNotice(rows, now)) return null;
  return (
    <View style={style} pointerEvents="box-none">
      <View testID="profile-notice-inline" accessibilityRole="alert" style={[styles.banner, { backgroundColor: c.surface, borderColor: c.accent }]}>
        <Text testID="profile-notice-inline-text" style={[type.ui, { color: c.textPrimary, flex: 1 }]}>{t("safety.notices.inline")}</Text>
        <Button testID="profile-notice-inline-open-button" label={t("safety.notices.open")} onPress={() => router.push("/account-notices" as never)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { borderRadius: radius.card, borderWidth: hairlineWidth * 2, padding: space.m, gap: space.s },
});
