// P006: Settings: language (en, hi), appearance, and the fixture accounts that stand in for sign-in until P007.
import { router } from "expo-router";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { FIXTURE_ACCOUNTS, useApp } from "../src/app-state";
import { Button, Screen, StateView, Txt } from "../src/ui/kit";
import { space } from "../src/ui/theme";
function Row({ title, children }: { title: string; children: React.ReactNode }) {
  return <View style={{ marginTop: space.xl }}><Txt v="label">{title}</Txt><View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.sm }}>{children}</View></View>;
}
export default function Settings() {
  const { t } = useTranslation(); const { lang, setLang, mode, setMode, tag, ready, switchTo, signOut } = useApp();
  const name = tag ? t(FIXTURE_ACCOUNTS[tag.account as keyof typeof FIXTURE_ACCOUNTS]) : t("settings.signedOut");
  return (
    <Screen title={t("settings.title")} back={() => (router.canGoBack() ? router.back() : router.replace("/"))}>
      <StateView screen="settings" state={ready ? "ready" : "loading"} />
      <Row title={t("settings.language")}>
        {(["en", "hi"] as const).map((l) => <Button key={l} kind="chip" selected={lang === l} label={t(`lang.${l}`)} onPress={() => setLang(l)} testID={`lang-${l}`} />)}
      </Row>
      <Row title={t("settings.theme")}>
        {(["system", "light", "dark"] as const).map((m) => <Button key={m} kind="chip" selected={mode === m} label={t(`settings.theme${m[0].toUpperCase()}${m.slice(1)}`)} onPress={() => setMode(m)} testID={`theme-${m}`} />)}
      </Row>
      <Row title={t("settings.account")}>
        <Button kind="chip" selected={tag?.account === "acct-a"} label={t("settings.accountA")} onPress={() => void switchTo("acct-a")} testID="account-a" />
        <Button kind="chip" selected={tag?.account === "acct-b"} label={t("settings.accountB")} onPress={() => void switchTo("acct-b")} testID="account-b" />
        <Button kind="quiet" label={t("settings.signOut")} onPress={() => void signOut()} testID="sign-out" />
      </Row>
      <Txt v="small" muted style={{ marginTop: space.sm }} testID="current-account">{t("settings.current", { name })}</Txt>
      <Txt v="small" muted style={{ marginTop: space.xs }}>{t("settings.accountHint")}</Txt>
    </Screen>
  );
}
