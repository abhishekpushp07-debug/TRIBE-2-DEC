// Tribe 19 P3b (CS-136, REQ-149): Profile → Moderation, only when `GET /api/v1/safety/staff/me` answers 200. A 404
// (not staff, grant revoked, console off) hides the row silently: no error, no hint that a console exists.
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { gutter, hairlineWidth, layout, radius, space, type, useColors } from "@/src/design";
import { useAuth } from "@/src/features/auth/session";
import { t } from "@/src/i18n";
import { TribePressable } from "@/src/shell/pressable";

import { consoleKeys, staffMe } from "./console-api";

export function useStaff() {
  const account = useAuth().account?.id ?? "";
  return useQuery({
    queryKey: consoleKeys.me(account), enabled: !!account, staleTime: 60_000, retry: false,
    queryFn: async () => {
      const r = await staffMe();
      return r.ok ? r.data : null; // a 404 is "not staff", never an error
    },
  });
}

export function ModerationRow() {
  const c = useColors();
  const router = useRouter();
  const me = useStaff();
  if (!me.data) return null;
  return (
    <View style={styles.wrap}>
      <View style={[styles.group, { backgroundColor: c.surface, borderColor: c.hairline }]}>
        <TribePressable testID="profile-moderation-row" label={t("safety.console.title")} onPress={() => router.push("/moderation" as never)} style={styles.action}>
          <Text style={[type.ui, { color: c.textPrimary, flex: 1 }]}>{t("safety.console.title")}</Text>
          <Text testID="profile-moderation-role" style={[type.meta, { color: c.textMuted }]}>{t(me.data.role === "lead" ? "safety.console.role.lead" : "safety.console.role.moderator")}</Text>
        </TribePressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", maxWidth: layout.contentMax, alignSelf: "center", paddingHorizontal: gutter.form, paddingTop: space.m },
  group: { borderRadius: radius.card, borderWidth: hairlineWidth, overflow: "hidden" },
  action: { minHeight: 48, paddingHorizontal: space.m, flexDirection: "row", alignItems: "center", gap: space.s },
});
