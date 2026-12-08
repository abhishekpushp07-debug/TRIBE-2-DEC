// The target of links and notifications: opened by route id only.
import { router, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { useApp } from "../../src/app-state";
import { Button, Screen, StateView, Txt } from "../../src/ui/kit";
import { isRoute } from "../../src/core/deeplink";
export default function Item() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { t } = useTranslation(); const { ready } = useApp();
  return (
    <Screen title={t("item.title")} back={() => router.replace("/")}>
      {ready && !isRoute({ name: "item", id }) ? <>
        <Txt v="title">{t("badLink.title")}</Txt><Txt muted>{t("badLink.body")}</Txt>
        <Button label={t("notFound.home")} onPress={() => router.replace("/")} testID="item-bad-home" style={{ marginTop: 24, alignSelf: "flex-start" }} />
      </> :
      <StateView screen="item" state={ready ? "ready" : "loading"}><Txt style={{ marginTop: 16 }} testID="item-body">{t("item.body", { id })}</Txt></StateView>}
    </Screen>
  );
}
