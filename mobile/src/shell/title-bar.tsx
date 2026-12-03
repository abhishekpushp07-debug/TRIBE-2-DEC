// Title bar on every destination tab (REQ-13): wordmark on the left (bar layout) or the tab title (rail layout,
// where the wordmark lives in the rail), then Search, Inbox and the Avatar, each a 44 × 44 pt target.
import { useRouter } from "expo-router";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { gutter, hairlineWidth, layout, space, type, useColors } from "@/src/design";
import { t } from "@/src/i18n";

import { Icon } from "./icon";
import { TribePressable } from "./pressable";
import { stacked } from "./registry";
import { Wordmark } from "./wordmark";

export function TitleBar({ id, wide, title }: { id: string; wide: boolean; title: string }) {
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View
      testID={`${id}-title-bar`}
      style={{
        paddingTop: insets.top,
        paddingHorizontal: wide ? 0 : gutter.feed - space.s6,
        backgroundColor: c.ground,
        borderBottomWidth: hairlineWidth,
        borderBottomColor: c.hairline,
      }}
    >
      <View style={{ minHeight: layout.titleBar, flexDirection: "row", alignItems: "center", gap: space.xs, width: "100%", maxWidth: wide ? layout.contentMax : undefined, alignSelf: "center", paddingLeft: wide ? gutter.feed : 0, paddingRight: wide ? gutter.feed - space.s6 : 0 }}>
        <View style={{ flex: 1, paddingLeft: wide ? 0 : space.s6 }}>
          {wide ? (
            <Text accessibilityRole="header" numberOfLines={1} style={[type.title, { color: c.textPrimary }]}>{title}</Text>
          ) : (
            <Wordmark testID={`${id}-wordmark`} />
          )}
        </View>
        <TribePressable testID={`${id}-search-button`} label={t("action.search")} icon onPress={() => router.push("/search")} style={iconButton}>
          <Icon name={stacked.search.icon} color={c.textPrimary} />
        </TribePressable>
        <TribePressable testID={`${id}-inbox-button`} label={t("action.inbox")} icon onPress={() => router.push("/inbox")} style={iconButton}>
          <Icon name={stacked.inbox.icon} color={c.textPrimary} />
        </TribePressable>
        <TribePressable testID={`${id}-avatar-button`} label={t("action.profile")} icon focusRadius={999} onPress={() => router.push("/profile")} style={iconButton}>
          <View style={{ width: 32, height: 32, borderRadius: 999, backgroundColor: c.sunken, alignItems: "center", justifyContent: "center" }}>
            <Icon name={stacked.profile.icon} color={c.textSecondary} size={20} />
          </View>
        </TribePressable>
      </View>
    </View>
  );
}

const iconButton = { alignItems: "center", justifyContent: "center" } as const;
