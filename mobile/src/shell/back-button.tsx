// Web back control for stacked screens: an explicit labelled button with a predictable path. Native keeps the
// platform back button and edge-swipe / Android Back untouched (REQ-23).
import { useRouter } from "expo-router";

import { useColors } from "@/src/design";
import { t } from "@/src/i18n";

import { Icon } from "./icon";
import { TribePressable } from "./pressable";

const backIcon = { ios: "chevron.left", android: "arrow_back", web: "arrow_back" };

export function BackButton({ testID }: { testID: string }) {
  const c = useColors();
  const router = useRouter();
  return (
    <TribePressable
      testID={testID}
      label={t("action.back")}
      icon
      onPress={() => (router.canGoBack() ? router.back() : router.replace("/home"))}
      style={{ alignItems: "center", justifyContent: "center", marginLeft: 4 }}
    >
      <Icon name={backIcon} color={c.textPrimary} />
    </TribePressable>
  );
}
