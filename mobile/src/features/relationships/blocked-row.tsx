// Tribe 18 P1 (REQ-106): the Settings entry point on Profile → Blocked accounts; shown while relationships.blocks is on.
import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { gutter, hairlineWidth, layout, radius, space, type, useColors } from "@/src/design";
import { isOn, useFlags } from "@/src/flags";
import { t } from "@/src/i18n";
import { TribePressable } from "@/src/shell/pressable";

export function BlockedRow() {
  const c = useColors();
  const router = useRouter();
  if (!isOn(useFlags(), "relationships.blocks")) return null;
  return (
    <View style={styles.wrap}>
      <View style={[styles.group, { backgroundColor: c.surface, borderColor: c.hairline }]}>
        <TribePressable testID="profile-blocked-row" label={t("relationships.blockedAccounts")}
          onPress={() => router.push("/blocked-accounts" as never)} style={styles.action}>
          <Text style={[type.ui, { color: c.textPrimary }]}>{t("relationships.blockedAccounts")}</Text>
        </TribePressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", maxWidth: layout.contentMax, alignSelf: "center", paddingHorizontal: gutter.form, paddingTop: space.m },
  group: { borderRadius: radius.card, borderWidth: hairlineWidth, overflow: "hidden" },
  action: { minHeight: 48, paddingHorizontal: space.m, flexDirection: "row", alignItems: "center" },
});
