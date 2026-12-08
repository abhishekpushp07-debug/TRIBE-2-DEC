// P006 L (REQ-1512): opening a notification (simulated here by its payload in the URL) resolves against the current account.
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useApp } from "../src/app-state";
import { resolveNotification } from "../src/core/notifications";
import { Button, Screen, StateView, Txt } from "../src/ui/kit";
export default function Notify() {
  const p = useLocalSearchParams<{ account: string; route: string; id: string }>(); const { t } = useTranslation(); const { ready, session } = useApp(); const [neutral, setNeutral] = useState(false);
  useEffect(() => { if (!ready) return; const r = resolveNotification({ account: String(p.account), route: { name: p.route, id: p.id } }, session.current());
    if ("route" in r) router.replace(`/item/${r.route.id}`); else setNeutral(true); }, [ready, p.account, p.route, p.id, session]);
  return (
    <Screen>
      {!neutral ? <StateView screen="item" state="loading" /> : <>
        <Txt v="title">{t("neutral.title")}</Txt><Txt muted>{t("neutral.body")}</Txt>
        <Button label={t("neutral.home")} onPress={() => router.replace("/")} testID="neutral-home" style={{ marginTop: 24, alignSelf: "flex-start" }} />
      </>}
    </Screen>
  );
}
