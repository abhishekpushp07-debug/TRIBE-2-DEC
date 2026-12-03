// The audience stamp: Tribe's signature. A small ink-stamp label that says exactly who can see an item:
// 1 px ink border, squared radius 4, sentence case, muted stamp ink, upright (no rotation).
import { Text, View } from "react-native";

import { radius, space, type, useColors } from "@/src/design";
import { t, type StringKey } from "@/src/i18n";

export function AudienceStamp({ audience = "audience.campus", testID }: { audience?: StringKey; testID?: string }) {
  const c = useColors();
  return (
    <View
      testID={testID}
      accessibilityLabel={`${t("audience.label")}: ${t(audience)}`}
      style={{
        borderWidth: 1,
        borderColor: c.stampInk,
        borderRadius: radius.stamp,
        paddingHorizontal: space.s6,
        paddingVertical: 1,
        alignSelf: "flex-start",
      }}
    >
      <Text style={[type.stamp, { color: c.stampInk }]} maxFontSizeMultiplier={1.3}>{t(audience)}</Text>
    </View>
  );
}
