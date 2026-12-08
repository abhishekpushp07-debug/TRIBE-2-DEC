import { Stack } from "expo-router";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppProvider, useApp } from "../src/app-state";
import { OfflineBanner } from "../src/ui/kit";
import { FONT_FILES } from "../src/ui/theme";
void SplashScreen.preventAutoHideAsync();
function Shell() {
  const { colors, dark } = useApp();
  return (<>
    <StatusBar style={dark ? "light" : "dark"} />
    <OfflineBanner />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: "fade" }} />
  </>);
}
export default function RootLayout() {
  const [loaded, error] = useFonts(FONT_FILES);
  useEffect(() => { if (loaded || error) void SplashScreen.hideAsync(); }, [loaded, error]);
  // Android: the fonts ship in the app, so wait for them (a few ms). Web: paint at once with the fallback stack and
  // swap when the Noto files arrive, so the first screen never waits on font downloads (Q-1502).
  if (!loaded && !error && Platform.OS !== "web") return null;
  return <SafeAreaProvider><AppProvider><Shell /></AppProvider></SafeAreaProvider>;
}
