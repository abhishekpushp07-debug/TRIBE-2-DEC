// Bottom bar (< 1024 px) or side rail (≥ 1024 px): the five registry entries in the same order (REQ-9, REQ-22).
// Destinations switch tabs; Create is an action that opens the sheet without changing the selected tab (REQ-11).
import type { BottomTabBarProps } from "expo-router/tabs";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { hairlineWidth, layout, radius, space, type, useColors } from "@/src/design";
import { useFlags } from "@/src/flags";
import { t } from "@/src/i18n";

import { Icon } from "./icon";
import { TribePressable } from "./pressable";
import { applyFlags, tabs, visibleTabs, type TabEntry } from "./registry";
import { Wordmark } from "./wordmark";

type Props = BottomTabBarProps & { wide: boolean; onCreate: () => void };

export function ShellBar({ state, emitter, navigateToTab, wide, onCreate }: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const current = state.routes[state.index]?.name;
  const { flags } = useFlags();

  const press = (e: TabEntry) => {
    if (e.kind === "action") return onCreate();
    const route = state.routes.find((r) => r.name === e.id);
    if (!route) return;
    const ev = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
    if (current !== e.id && !ev.defaultPrevented) navigateToTab(route.key);
  };

  const items = visibleTabs(applyFlags(tabs, flags)).map((e) => {
    const selected = e.kind === "destination" && current === e.id;
    const tint = selected ? c.accent : c.textMuted;
    const label = t(e.labelKey);
    return (
      <TribePressable
        key={e.id}
        testID={`tab-${e.id}`}
        label={label}
        role={e.kind === "action" ? "button" : "tab"}
        selected={selected}
        onPress={() => press(e)}
        style={
          wide
            ? { flexDirection: "row", alignItems: "center", gap: space.m12, paddingHorizontal: space.m12, minHeight: 48, borderRadius: radius.control, backgroundColor: selected ? c.sunken : "transparent" }
            : { flexGrow: 1, flexShrink: 1, flexBasis: "auto", alignItems: "center", justifyContent: "center", paddingTop: space.s6, paddingBottom: space.xs, paddingHorizontal: space.xs, gap: space.xxs }
        }
      >
        <Icon name={e.icon} color={tint} />
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={[wide ? type.uiStrong : type.tab, { color: selected ? c.accent : wide ? c.textSecondary : c.textMuted }]}
        >
          {label}
        </Text>
      </TribePressable>
    );
  });

  if (wide) {
    return (
      <View
        testID="side-rail"
        role="tablist"
        aria-label={t("nav.primary")}
        style={{ width: layout.railWidth, paddingTop: insets.top + space.l, paddingHorizontal: space.m12, gap: space.xs, backgroundColor: c.surface, borderRightWidth: hairlineWidth, borderRightColor: c.hairline }}
      >
        <View style={{ paddingHorizontal: space.m12, paddingBottom: space.l }}>
          <Wordmark testID="rail-wordmark" />
        </View>
        {items}
      </View>
    );
  }
  return (
    <View
      testID="bottom-tab-bar"
      role="tablist"
      aria-label={t("nav.primary")}
      style={{ flexDirection: "row", paddingBottom: insets.bottom, paddingHorizontal: space.xs, backgroundColor: c.surface, borderTopWidth: hairlineWidth, borderTopColor: c.hairline }}
    >
      {items}
    </View>
  );
}
