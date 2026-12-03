// Honest empty state (REQ-18, tribe-design §7): one 24 icon, unboxed; two lines (what's missing, what will be
// here); no fake people, counts or content. Left-aligned on the reading line, not centred.
import { Text, View } from "react-native";

import { space, type, useColors } from "@/src/design";
import { t, type StringKey } from "@/src/i18n";

import { Icon } from "./icon";
import type { IconKey } from "@/src/design/icons";

export function EmptyState({ icon, line1, line2, testID }: { icon: IconKey; line1: StringKey; line2: StringKey; testID: string }) {
  const c = useColors();
  return (
    <View testID={testID} style={{ gap: space.s, paddingVertical: space.l, maxWidth: 520 }}>
      <Icon name={icon} color={c.textMuted} size={24} />
      <Text accessibilityRole="text" style={[type.uiStrong, { color: c.textPrimary, marginTop: space.xs }]} testID={`${testID}-line1`}>
        {t(line1)}
      </Text>
      <Text style={[type.ui, { color: c.textSecondary }]} testID={`${testID}-line2`}>
        {t(line2)}
      </Text>
    </View>
  );
}
