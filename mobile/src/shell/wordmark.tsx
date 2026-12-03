import { Text } from "react-native";

import { brandFont, useColors } from "@/src/design";
import { t } from "@/src/i18n";

/** The wordmark: the only place Fraunces appears in the shell. */
export function Wordmark({ testID = "wordmark" }: { testID?: string }) {
  const c = useColors();
  return (
    <Text
      testID={testID}
      accessibilityRole="header"
      accessibilityLabel={t("wordmark.label")}
      maxFontSizeMultiplier={1.3}
      style={{ fontFamily: brandFont.family, fontSize: brandFont.size, lineHeight: brandFont.lineHeight, color: c.textPrimary }}
    >
      Tribe
    </Text>
  );
}
