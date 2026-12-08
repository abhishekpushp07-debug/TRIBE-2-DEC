// Shell screen bodies: the four destination tabs, the three stacked screens and the not-available screen.
import { useRouter } from "expo-router";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { gutter, layout, radius, space, type, useColors } from "@/src/design";
import { useFlags } from "@/src/flags";
import { t, type StringKey } from "@/src/i18n";

import { EmptyState } from "./empty-state";
import { Icon } from "./icon";
import { TribePressable } from "./pressable";
import { applyFlags, stacked, tabStatus, tabs, type TabEntry } from "./registry";
import { TitleBar } from "./title-bar";

export function useWide() {
  return useWindowDimensions().width >= layout.railBreakpoint;
}

const column = { width: "100%", maxWidth: layout.contentMax, alignSelf: "center", paddingHorizontal: gutter.feed } as const;

export function TabScreen({ id }: { id: TabEntry["id"] }) {
  const c = useColors();
  const wide = useWide();
  const { flags } = useFlags();
  const entry = tabs.find((x) => x.id === id)!;
  if (tabStatus(id, applyFlags(tabs, flags)) === "unavailable") return <NotAvailable />;
  const title = t(entry.labelKey);
  return (
    <View testID={`screen-${id}`} style={{ flex: 1, backgroundColor: c.ground }}>
      <TitleBar id={id} wide={wide} title={title} />
      <ScrollView testID={`${id}-scroll`} contentContainerStyle={[column, { paddingBottom: space.l }]} keyboardShouldPersistTaps="handled">
        {!wide ? (
          <Text accessibilityRole="header" testID={`${id}-title`} style={[type.largeTitle, { color: c.textPrimary, paddingTop: space.l }]}>
            {title}
          </Text>
        ) : (
          <View testID={`${id}-title`} />
        )}
        <EmptyState testID={`${id}-empty-state`} icon={entry.icon} line1={`empty.${id}.1` as StringKey} line2={`empty.${id}.2` as StringKey} />
      </ScrollView>
    </View>
  );
}

export function StackedScreen({ id }: { id: keyof typeof stacked }) {
  const c = useColors();
  return (
    <ScrollView testID={`screen-${id}`} style={{ flex: 1, backgroundColor: c.ground }} contentContainerStyle={[column, { paddingTop: space.s }]}>
      <EmptyState testID={`${id}-empty-state`} icon={stacked[id].icon} line1={`empty.${id}.1` as StringKey} line2={`empty.${id}.2` as StringKey} />
    </ScrollView>
  );
}

export function NotAvailable() {
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View testID="not-available-screen" style={{ flex: 1, backgroundColor: c.ground, paddingTop: insets.top + space.xxl, paddingBottom: insets.bottom }}>
      <View style={[column, { paddingHorizontal: gutter.form, gap: space.s }]}>
        <Icon name="unavailable" color={c.textMuted} size={24} />
        <Text accessibilityRole="header" testID="not-available-title" style={[type.title, { color: c.textPrimary, marginTop: space.xs }]}>
          {t("missing.title")}
        </Text>
        <Text style={[type.ui, { color: c.textSecondary }]}>{t("missing.body")}</Text>
        <TribePressable
          testID="not-available-home-button"
          label={t("action.backHome")}
          onPress={() => (router.canDismiss() ? router.dismissTo("/home") : router.replace("/home"))}
          style={{ marginTop: space.l, alignSelf: "flex-start", minHeight: 48, paddingHorizontal: space.l, borderRadius: radius.control, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}
        >
          <Text style={[type.uiStrong, { color: c.onAccent }]}>{t("action.backHome")}</Text>
        </TribePressable>
      </View>
    </View>
  );
}
