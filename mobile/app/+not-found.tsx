// Unknown routes get Tribe's own words in the current language, never the router's default page.
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Button, Screen, Txt } from "../src/ui/kit";
export default function NotFound() {
  const { t } = useTranslation();
  return (
    <Screen>
      <Txt v="title" role="header">{t("notFound.title")}</Txt><Txt muted style={{ marginTop: 8 }}>{t("notFound.body")}</Txt>
      <Button label={t("notFound.home")} onPress={() => router.replace("/")} testID="not-found-home" style={{ marginTop: 24, alignSelf: "flex-start" }} />
    </Screen>
  );
}
