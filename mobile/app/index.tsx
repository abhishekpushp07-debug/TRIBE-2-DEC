// P006 U (REQ-1503, REQ-1519): the Tribe Home placeholder: brand, a subtle connection status, the way to the demo and settings.
import { router } from "expo-router";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { useApp } from "../src/app-state";
import { useHealth } from "../src/api/health";
import { Button, Screen, StateView, StatusPill, Txt } from "../src/ui/kit";
import { space } from "../src/ui/theme";
export default function Home() {
  const { t } = useTranslation(); const { ready, online, colors } = useApp(); const conn = useHealth(online);
  return (
    <Screen>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: space.sm }}>
        <Txt v="display" role="header" testID="brand-wordmark" color={colors.accent}>{t("home.title")}</Txt>
        <StatusPill status={conn} />
      </View>
      <Txt v="title" style={{ marginTop: space.lg }}>{t("home.tagline")}</Txt>
      <Txt muted style={{ marginTop: space.sm }}>{t("home.comingSoon")}</Txt>
      <StateView screen="home" state={ready ? "empty" : "loading"} />
      <View style={{ marginTop: space.xl, gap: space.md }}>
        <Button label={t("home.demo")} onPress={() => router.push("/demo")} testID="home-demo" />
        <Button kind="quiet" label={t("home.settings")} onPress={() => router.push("/settings")} testID="home-settings" />
      </View>
    </Screen>
  );
}
