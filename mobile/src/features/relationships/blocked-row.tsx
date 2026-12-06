// Tribe 18 P1/P2/P3c (REQ-106, REQ-110, REQ-111): the Settings entry points on Profile → Blocked accounts, Muted
// accounts and Delete account, each shown while its flag is on. T19 P1b: My reports, always (reporting is never off).
import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { gutter, hairlineWidth, layout, radius, space, type, useColors } from "@/src/design";
import { isOn, useFlags } from "@/src/flags";
import { t } from "@/src/i18n";
import { TribePressable } from "@/src/shell/pressable";

const ROWS = [
  { flag: "relationships.blocks", label: "relationships.blockedAccounts", href: "/blocked-accounts", testID: "profile-blocked-row" },
  { flag: "relationships.mutes", label: "relationships.mutedAccounts", href: "/muted-accounts", testID: "profile-muted-row" },
  { flag: null, label: "safety.mine.title", href: "/my-reports", testID: "profile-my-reports-row" }, // T19 P1b
  { flag: null, label: "safety.notices.title", href: "/account-notices", testID: "profile-account-notices-row" }, // T20 P2b
  { flag: "identity.erasure", label: "account.delete", href: "/delete-account", testID: "profile-delete-account-row" }, // T18 P3c
] as const;

export function BlockedRow() {
  const c = useColors();
  const router = useRouter();
  const flags = useFlags();
  const rows = ROWS.filter((r) => r.flag === null || isOn(flags, r.flag));
  if (!rows.length) return null;
  return (
    <View style={styles.wrap}>
      <View style={[styles.group, { backgroundColor: c.surface, borderColor: c.hairline }]}>
        {rows.map((r, i) => (
          <View key={r.href}>
            {i > 0 ? <View style={{ height: hairlineWidth, backgroundColor: c.hairline }} /> : null}
            <TribePressable testID={r.testID} label={t(r.label)} onPress={() => router.push(r.href as never)} style={styles.action}>
              <Text style={[type.ui, { color: c.textPrimary }]}>{t(r.label)}</Text>
            </TribePressable>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", maxWidth: layout.contentMax, alignSelf: "center", paddingHorizontal: gutter.form, paddingTop: space.m },
  group: { borderRadius: radius.card, borderWidth: hairlineWidth, overflow: "hidden" },
  action: { minHeight: 48, paddingHorizontal: space.m, flexDirection: "row", alignItems: "center" },
});
