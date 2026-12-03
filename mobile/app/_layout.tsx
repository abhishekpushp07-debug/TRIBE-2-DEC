import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { LogBox, StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { ErrorBoundary } from "@/src/components/error-boundary";
import { fontSources, palette, type, useColors, useScheme } from "@/src/design";
import { language, t } from "@/src/i18n";
import { queryClient } from "@/src/query-client";
import { BackButton } from "@/src/shell/back-button";

// Disable logbox errors etc so that users can see the app
// and agent works as expected.
LogBox.ignoreAllLogs(true);

// A cold deep link to a stacked screen (/search, /inbox, /profile) gets the tabs underneath, so back is predictable.
export const unstable_settings = { anchor: "(tabs)" };

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontSources);
  const scheme = useScheme();
  const c = useColors();

  useEffect(() => {
    if (process.env.EXPO_OS !== "web" || typeof document === "undefined") return;
    document.documentElement.lang = language;
    document.documentElement.style.colorScheme = scheme;
    document.body.style.backgroundColor = palette[scheme].ground;
  }, [scheme]);

  if (!fontsLoaded && !fontError) return null;

  const stackedOptions = (id: string, title: string) => ({
    headerShown: true,
    title,
    headerLeft: process.env.EXPO_OS === "web" ? () => <BackButton testID={`${id}-back-button`} /> : undefined,
    headerBackTitle: t("action.back"),
    headerStyle: { backgroundColor: c.ground },
    headerTintColor: c.textPrimary,
    headerTitleStyle: { fontFamily: "System", fontSize: type.title.fontSize - 4, fontWeight: "500" as const, color: c.textPrimary },
    headerShadowVisible: false,
    contentStyle: { backgroundColor: c.ground },
  });

  // One app level ErrorBoundary; a render crash shows a reload screen instead of a blank app.
  // GestureHandlerRootView must wrap the whole tree or any gesture screen crashes in Expo Go.
  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: c.ground }]}>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <KeyboardProvider>
            <StatusBar style={scheme === "dark" ? "light" : "dark"} />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.ground } }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="search" options={stackedOptions("search", t("action.search"))} />
              <Stack.Screen name="inbox" options={stackedOptions("inbox", t("action.inbox"))} />
              <Stack.Screen name="profile" options={stackedOptions("profile", t("action.profile"))} />
              <Stack.Screen name="+not-found" />
            </Stack>
          </KeyboardProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
