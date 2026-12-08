// The target of links and notifications: opened by route id only.
import { router, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { useApp } from "../../src/app-state";
import { Screen, StateView, Txt } from "../../src/ui/kit";
import { isRoute } from "../../src/core/deeplink";
export default function Item() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { t } = useTranslation(); const { ready } = useApp();
  return (
    <Screen title={t("item.title")} back={() => router.replace("/")}>
      <StateView screen="item" state={!ready ? "loading" : isRoute({ name: "item", id }) ? "ready" : "failed"} onRetry={() => router.replace("/")}><Txt style={{ marginTop: 16 }} testID="item-body">{t("item.body", { id })}</Txt></StateView>
    </Screen>
  );
}
