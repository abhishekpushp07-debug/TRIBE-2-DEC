// Tribe 18 P1 (CS-022, REQ-102, REQ-106, JRN-83): another member's card at /u/<handle>, rendered from the card
// endpoint (the policy decides what shows, never the app). More → Block, with a confirm that says what block does.
// Mute is a placeholder until P2.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { hairlineWidth, radius, space, type, useColors } from "@/src/design";
import { Group, Page } from "@/src/features/auth/manage";
import { Button, ErrorText } from "@/src/features/auth/screens";
import { useAuth } from "@/src/features/auth/session";
import { AvatarImage } from "@/src/features/profile/avatar-image";
import { isOn, useFlags } from "@/src/flags";
import { t } from "@/src/i18n";

import { block, getCard, keys } from "./api";
import { blockMessageKey, cardState } from "./logic";

const TEXT = ["display_name", "headline", "pronouns"] as const;

export function MemberCardScreen() {
  const c = useColors();
  const qc = useQueryClient();
  const { handle = "" } = useLocalSearchParams<{ handle: string }>();
  const account = useAuth().account?.id ?? "";
  const blocksOn = isOn(useFlags(), "relationships.blocks");
  const [menu, setMenu] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const q = useQuery({ queryKey: keys.card(account, handle), queryFn: async () => {
    const r = await getCard(handle);
    const s = cardState(r);
    if (s === "error") throw new Error("card");
    return s === "shown" && r.ok ? r.data : null;
  }, enabled: !!account && !!handle, staleTime: 0 });

  async function onBlock() {
    setBusy(true);
    setErr(null);
    const r = await block(handle);
    setBusy(false);
    if (!r.ok) return setErr(t(blockMessageKey("block", r.problem.status)));
    setConfirming(false);
    setMenu(false);
    setNote(t("relationships.blocked"));
    await qc.invalidateQueries({ queryKey: ["relationships", account] });
  }

  const card = q.data;
  return (
    <Page testID="member-card" title={t("relationships.card.title")}>
      {blocksOn ? (
        <View style={styles.bar}>
          <Button testID="member-card-more-button" label={t("relationships.more")} onPress={() => setMenu(!menu)} />
        </View>
      ) : null}
      {menu ? (
        <Group>
          <View testID="member-card-menu" style={styles.menu}>
            <Button testID="member-card-block-button" label={t("relationships.block")} onPress={() => setConfirming(true)} />
            <View testID="member-card-mute-placeholder" style={[styles.soon, { borderColor: c.hairline }]}>
              <Text style={[type.ui, { color: c.textMuted }]}>{t("relationships.mute")}</Text>
              <Text style={[type.meta, { color: c.textMuted }]}>{t("relationships.mute.soon")}</Text>
            </View>
          </View>
        </Group>
      ) : null}
      {confirming ? (
        <View testID="member-card-block-confirm" accessibilityRole="alert" style={[styles.prompt, { borderColor: c.hairline, backgroundColor: c.surface }]}>
          <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("relationships.confirm.title")}</Text>
          <Text style={[type.meta, { color: c.textSecondary }]}>{t("relationships.confirm.body")}</Text>
          <Button testID="member-card-block-confirm-yes" label={t("relationships.confirm.yes")} primary busy={busy} onPress={onBlock} />
          <Button testID="member-card-block-confirm-no" label={t("relationships.confirm.no")} onPress={() => setConfirming(false)} />
        </View>
      ) : null}
      <ErrorText testID="member-card-block-error" text={err} />
      {note ? <Text testID="member-card-blocked-note" style={[type.meta, { color: c.accent }]}>{note}</Text> : null}
      {q.isLoading ? <ActivityIndicator testID="member-card-loading" color={c.accent} /> : null}
      {q.isError ? (
        <View style={{ gap: space.s }}>
          <ErrorText testID="member-card-error" text={t("relationships.card.failed")} />
          <Button testID="member-card-retry-button" label={t("profile.retry")} onPress={() => q.refetch()} />
        </View>
      ) : null}
      {q.isSuccess && !card ? (
        <Text testID="member-card-unavailable" style={[type.ui, { color: c.textMuted }]}>{t("relationships.card.unavailable")}</Text>
      ) : null}
      {card ? (
        <Group>
          <View testID="member-card-shown" style={styles.card}>
            <Text style={[type.stamp, { color: c.stampInk }]}>{t("profile.card.label")}</Text>
            {card.fields.avatar ? <AvatarImage testID="member-card-photo" assetId={card.fields.avatar.asset_id} size={64} /> : null}
            {TEXT.filter((f) => card.fields[f]).map((f) => (
              <View key={f} testID={`member-card-field-${f}`} style={{ gap: space.xxs }}>
                <Text style={[type.meta, { color: c.textMuted }]}>{t(`profile.field.${f}`)}</Text>
                <Text style={[f === "display_name" ? type.title : type.ui, { color: c.textPrimary }]}>{card.fields[f]}</Text>
              </View>
            ))}
          </View>
        </Group>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", justifyContent: "flex-end" },
  menu: { padding: space.m, gap: space.s },
  soon: { minHeight: 48, borderRadius: radius.card, borderWidth: hairlineWidth, padding: space.s, justifyContent: "center" },
  prompt: { borderRadius: radius.card, borderWidth: hairlineWidth * 2, padding: space.m, gap: space.s },
  card: { padding: space.m, gap: space.m12 },
});
