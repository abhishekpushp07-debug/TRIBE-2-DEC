// Tribe 21 P4b (CS-139, REQ-199): the restriction banner itself (capability, until in IST, a link to Account
// notices). No data of its own, so Account notices can use it without a module cycle.
import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { hairlineWidth, radius, space, type, useColors } from "@/src/design";
import { Button } from "@/src/features/auth/screens";
import { language, t, tMaybe } from "@/src/i18n";

import { type Refusal, untilShown } from "./restriction-logic";

const LOCALE = language === "hi" ? "hi-IN" : "en-IN";

export function RestrictionBanner({ notice, testID }: { notice: Refusal | null; testID: string }) {
  const c = useColors();
  const router = useRouter();
  if (!notice) return null;
  const cap = tMaybe(`safety.capability.${notice.capability}`, notice.capability);
  return (
    <View testID={testID} accessibilityRole="alert" style={[styles.banner, { backgroundColor: c.surface, borderColor: c.danger }]}>
      <Text testID={`${testID}-title`} style={[type.uiStrong, { color: c.textPrimary }]}>{t("safety.restricted.title")}</Text>
      <Text testID={`${testID}-text`} style={[type.ui, { color: c.textPrimary }]}>
        {t("safety.restricted.body").replace("{capability}", cap).replace("{date}", untilShown(notice.until, LOCALE))}
      </Text>
      <Button testID={`${testID}-open-button`} label={t("safety.notices.title")} onPress={() => router.push("/account-notices" as never)} />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { borderRadius: radius.card, borderWidth: hairlineWidth * 2, padding: space.m, gap: space.s },
});
