// Tribe 17 P2 (CS-020, REQ-94, JRN-72): Profile → Preview my card. A toggle between a guest and a same-campus
// member; the card is rendered exactly as the server's preview answers (the policy decides, never the app).
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { hairlineWidth, radius, space, type, useColors } from "@/src/design";
import { Group, Page } from "@/src/features/auth/manage";
import { Button, ErrorText } from "@/src/features/auth/screens";
import { useAuth } from "@/src/features/auth/session";
import { t } from "@/src/i18n";
import { TribePressable } from "@/src/shell/pressable";

import { getPreview, keys } from "./api";
import { AvatarImage } from "./avatar-image";
import { avatarId, TEXT_FIELDS } from "./logic";

export function PreviewCardScreen() {
  const c = useColors();
  const account = useAuth().account?.id ?? "";
  const [as, setAs] = useState<"guest" | "campus">("guest");
  const q = useQuery({ queryKey: keys.preview(account, as), queryFn: async () => {
    const r = await getPreview(as);
    if (!r.ok) throw r.problem;
    return r.data;
  }, enabled: !!account, staleTime: 0 });
  const shown = TEXT_FIELDS.filter((f) => q.data?.fields[f] !== undefined);
  const photo = avatarId(q.data?.fields.avatar);
  return (
    <Page testID="profile-preview" title={t("profile.preview")}>
      <Text style={[type.meta, { color: c.textMuted }]}>{t("profile.preview.as")}</Text>
      <View style={styles.toggle}>
        {(["guest", "campus"] as const).map((k) => (
          <TribePressable key={k} testID={`profile-preview-as-${k}`} selected={as === k}
            label={t(`profile.preview.${k}`)} onPress={() => setAs(k)}
            style={[styles.opt, { borderColor: as === k ? c.accent : c.hairline, backgroundColor: as === k ? c.sunken : c.surface }]}>
            <Text style={[type.ui, { color: as === k ? c.accent : c.textPrimary }]}>{t(`profile.preview.${k}`)}</Text>
          </TribePressable>
        ))}
      </View>
      {q.isLoading ? <ActivityIndicator testID="profile-preview-loading" color={c.accent} /> : null}
      {q.isError ? (
        <View style={{ gap: space.s }}>
          <ErrorText testID="profile-preview-error" text={t("profile.loadFailed")} />
          <Button testID="profile-preview-retry-button" label={t("profile.retry")} onPress={() => q.refetch()} />
        </View>
      ) : null}
      {q.data ? (
        <Group>
          <View testID={`profile-preview-card-${as}`} accessibilityLabel={t("profile.card.label")} style={styles.card}>
            <Text style={[type.stamp, { color: c.stampInk }]}>{t("profile.card.label")}</Text>
            {photo ? <AvatarImage testID="profile-preview-photo" assetId={photo} size={64} /> : null}
            {shown.length === 0 && !photo ? (
              <Text testID="profile-preview-empty" style={[type.ui, { color: c.textMuted }]}>{t("profile.preview.empty")}</Text>
            ) : shown.map((f) => (
              <View key={f} testID={`profile-preview-field-${f}`} style={styles.row}>
                <Text style={[type.meta, { color: c.textMuted }]}>{t(`profile.field.${f}`)}</Text>
                <Text style={[f === "display_name" ? type.title : type.ui, { color: c.textPrimary }]}>{String(q.data.fields[f] ?? "")}</Text>
              </View>
            ))}
          </View>
        </Group>
      ) : null}
      <Text style={[type.meta, { color: c.textMuted }]}>{t("profile.preview.note")}</Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  toggle: { flexDirection: "row", gap: space.s },
  opt: { minHeight: 44, flex: 1, borderRadius: radius.card, borderWidth: hairlineWidth * 2, alignItems: "center", justifyContent: "center" },
  card: { padding: space.m, gap: space.m12 },
  row: { gap: space.xxs },
});
