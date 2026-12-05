// Tribe 17 P2 (CS-020): Profile → Edit profile and Preview my card rows; shown while profile.cards is on.
import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { gutter, hairlineWidth, layout, radius, space, type, useColors } from "@/src/design";
import { isOn, useFlags } from "@/src/flags";
import { t } from "@/src/i18n";
import { TribePressable } from "@/src/shell/pressable";

export function ProfileRows() {
  const c = useColors();
  const router = useRouter();
  const flags = useFlags();
  if (!isOn(flags, "profile.cards")) return null;
  const rows = [
    { id: "edit", href: "/profile-edit", label: t("profile.edit") },
    { id: "preview", href: "/profile-preview", label: t("profile.preview") },
  ];
  return (
    <View testID="profile-card-rows" style={styles.wrap}>
      <View style={[styles.group, { backgroundColor: c.surface, borderColor: c.hairline }]}>
        {rows.map((r, i) => (
          <View key={r.id}>
            {i > 0 ? <View style={{ height: hairlineWidth, backgroundColor: c.hairline }} /> : null}
            <TribePressable testID={`profile-${r.id}-row`} label={r.label} onPress={() => router.push(r.href as never)}
              style={styles.action}>
              <Text style={[type.ui, { color: c.textPrimary }]}>{r.label}</Text>
            </TribePressable>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", maxWidth: layout.contentMax, alignSelf: "center", paddingHorizontal: gutter.form, paddingTop: space.l },
  group: { borderRadius: radius.card, borderWidth: hairlineWidth, overflow: "hidden" },
  action: { minHeight: 48, paddingHorizontal: space.m, flexDirection: "row", alignItems: "center" },
});
