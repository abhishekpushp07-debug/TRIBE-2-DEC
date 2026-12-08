// Tribe 17 P3 (REQ-98, D-57): an avatar shown from memory only. The bytes come through a read grant in a header,
// become an in-memory data URI, and expo-image is told not to cache. The query key carries the account id, and
// sign-out clears the whole query cache (T9-R1), so another account never sees a flash of this one (JRN-77).
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { type as typeScale, useColors } from "@/src/design";
import { useAuth } from "@/src/features/auth/session";

import { avatarBytes, keysAvatar } from "./api";
import { dataUri } from "./logic";

export function AvatarImage({ assetId, size = 72, initial = "", testID }: { assetId: string | null; size?: number; initial?: string; testID: string }) {
  const c = useColors();
  const account = useAuth().account?.id ?? "";
  const q = useQuery({
    queryKey: keysAvatar(account, assetId ?? "none"),
    queryFn: async () => {
      const b = assetId ? await avatarBytes(assetId) : null;
      return b ? dataUri(b) : null;
    },
    enabled: !!account && !!assetId,
    staleTime: Infinity, // an asset id never changes its bytes; a new avatar is a new id
  });
  const box = { width: size, height: size, borderRadius: size / 2, backgroundColor: c.sunken, borderColor: c.hairline };
  if (assetId && q.data) {
    return <Image testID={testID} source={{ uri: q.data }} cachePolicy="none" style={[styles.img, box]} accessibilityIgnoresInvertColors />;
  }
  return (
    <View testID={`${testID}-placeholder`} style={[styles.img, styles.ph, box]}>
      <Text style={[typeScale.title, { color: c.textMuted }]}>{initial.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  img: { borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  ph: { alignItems: "center", justifyContent: "center" },
});
