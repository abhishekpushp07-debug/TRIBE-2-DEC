import { Tabs } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { gutter, layout, space, useColors } from "@/src/design";
import { DeletionBanner } from "@/src/features/account/banner";
import { t } from "@/src/i18n";
import { CreateSheet } from "@/src/shell/create-sheet";
import { tabs } from "@/src/shell/registry";
import { useWide } from "@/src/shell/screens";
import { ShellBar } from "@/src/shell/tab-bar";

// Deep links to a tab land on that tab with Home underneath.
export const unstable_settings = { anchor: "home" };

export default function TabsLayout() {
  const c = useColors();
  const wide = useWide();
  const [createOpen, setCreateOpen] = useState(false);
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.ground }}>
      <Tabs
        backBehavior="initialRoute"
        screenOptions={{ headerShown: false, tabBarPosition: wide ? "left" : "bottom", animation: "none", sceneStyle: { backgroundColor: c.ground } }}
        tabBar={(props) => <ShellBar {...props} wide={wide} onCreate={() => setCreateOpen(true)} />}
      >
        <Tabs.Screen name="index" options={{ href: null }} />
        {tabs
          .filter((e) => e.kind === "destination")
          .map((e) => (
            <Tabs.Screen key={e.id} name={e.id} options={{ title: t(e.labelKey), href: e.enabled ? undefined : null }} />
          ))}
      </Tabs>
      {/* T18 P3c: the pending-deletion banner, under the title bar on every tab (sign-in never cancels silently) */}
      <DeletionBanner id="tabs" style={{ position: "absolute", top: insets.top + layout.titleBar + space.s,
        left: (wide ? layout.railWidth : 0) + gutter.feed, right: gutter.feed }} />
      <CreateSheet visible={createOpen} onClose={() => setCreateOpen(false)} />
    </View>
  );
}
