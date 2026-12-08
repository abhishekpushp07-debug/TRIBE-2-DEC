// P006 H (REQ-1507): session material lives only in the platform keystore (expo-secure-store on Android).
// The web preview has no keystore: it keeps the fixture session in sessionStorage for this tab only (V-46).
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
const web = () => (globalThis as { sessionStorage?: Storage }).sessionStorage;
export const secure = {
  get: async (k: string) => (Platform.OS === "web" ? web()?.getItem(k) ?? null : SecureStore.getItemAsync(k)),
  set: async (k: string, v: string) => { if (Platform.OS === "web") web()?.setItem(k, v); else await SecureStore.setItemAsync(k, v); },
  remove: async (k: string) => { if (Platform.OS === "web") web()?.removeItem(k); else await SecureStore.deleteItemAsync(k); },
};
