// The "Tools" row on Profile (Tribe 7 P6). It opens AItools in the system browser and passes no identity.
import Constants from "expo-constants";
import * as Linking from "expo-linking";
import { useEffect, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { hairlineWidth, space, type, useColors } from "@/src/design";
import { isOn, useFlags } from "@/src/flags";
import { Icon } from "@/src/shell/icon";
import { TribePressable } from "@/src/shell/pressable";

import { rowState, strings } from "./link";

const APP_VERSION = Constants.expoConfig?.version ?? "0.0.0";

async function fetchLink(): Promise<{ url: unknown } | "error"> {
  try {
    const res = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_URL}/api/v1/integrations/aitools-link`, {
      headers: { "x-tribe-app-version": APP_VERSION },
      credentials: "omit",
      cache: "no-store",
    });
    if (res.status === 404) return { url: null }; // the server says the link is off
    if (!res.ok) return "error";
    return (await res.json()) as { url: unknown };
  } catch {
    return "error";
  }
}

export function ToolsRow() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const flagOn = isOn(useFlags(), "aitools.link");
  const [link, setLink] = useState<{ url: unknown } | "error" | undefined>(undefined);
  const [openFailed, setOpenFailed] = useState(false);

  useEffect(() => {
    let live = true;
    if (flagOn) fetchLink().then((l) => live && setLink(l)); // flag off: rowState hides the row whatever `link` holds
    return () => {
      live = false;
    };
  }, [flagOn]);

  const row = rowState(flagOn, link);
  if (row.kind === "hidden") return null;
  const unavailable = row.kind === "unavailable" || openFailed;

  return (
    <View style={[styles.wrap, { paddingBottom: insets.bottom + space.m, borderTopColor: c.hairline, backgroundColor: c.ground }]}>
      <TribePressable
        testID="profile-tools-row"
        label={strings.title}
        accessibilityHint={strings.a11yHint}
        disabled={unavailable}
        onPress={async () => {
          if (row.kind !== "link") return;
          try {
            if (Platform.OS === "web") {
              // a new tab, without opener or referrer: the app stays open and passes nothing
              window.open(row.url, "_blank", "noopener,noreferrer"); // returns null by design with noopener
            } else {
              await Linking.openURL(row.url); // the system browser; nothing appended
            }
          } catch {
            setOpenFailed(true);
          }
        }}
        style={styles.row}
      >
        <View style={styles.text}>
          <Text style={[type.uiStrong, { color: c.textPrimary }]}>{strings.title}</Text>
          <Text testID={unavailable ? "profile-tools-unavailable" : "profile-tools-subtitle"} style={[type.meta, { color: c.textSecondary }]}>
            {unavailable ? strings.unavailable : strings.subtitle}
          </Text>
        </View>
        {unavailable ? <Icon name="unavailable" color={c.textMuted} /> : null /* no outbound-link key in icons.ts yet */}
      </TribePressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.m, paddingTop: space.s, borderTopWidth: hairlineWidth },
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: space.m12, paddingVertical: space.s },
  text: { flex: 1, gap: space.xxs },
});
