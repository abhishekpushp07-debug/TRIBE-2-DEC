// P006 C (REQ-1506): a deep link waits until the account is known, then opens by route id; anything else is neutral.
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useApp } from "../src/app-state";
import { Button, Screen, StateView, Txt } from "../src/ui/kit";
export default function Open() {
  const { link } = useLocalSearchParams<{ link: string }>(); const { t } = useTranslation(); const { links } = useApp(); const [bad, setBad] = useState(false);
  useEffect(() => { if (!links.open(String(link ?? ""), (r) => router.replace(`/item/${r.id}`))) setBad(true); }, [link, links]);
  return (
    <Screen>
      {!bad ? <StateView screen="item" state="loading" /> : <>
        <Txt v="title">{t("badLink.title")}</Txt><Txt muted>{t("badLink.body")}</Txt>
        <Button label={t("neutral.home")} onPress={() => router.replace("/")} testID="neutral-home" style={{ marginTop: 24, alignSelf: "flex-start" }} />
      </>}
    </Screen>
  );
}
