// Plain storage for non-private data only (preferences, versioned partitions without private fields).
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { KV } from "../core/partition";
export const plainKV: KV = {
  getItem: (k) => AsyncStorage.getItem(k), setItem: (k, v) => AsyncStorage.setItem(k, v), removeItem: (k) => AsyncStorage.removeItem(k),
  keys: async () => [...(await AsyncStorage.getAllKeys())],
};
