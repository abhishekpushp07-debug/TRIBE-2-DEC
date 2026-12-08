// Tribe 18 P1 (CS-022, REQ-102, REQ-106, JRN-83): another member's card at /u/<handle>, rendered from the card
// endpoint (the policy decides what shows, never the app). More → Block, with a confirm that says what block does.
// P2: More → Mute opens the duration sheet; Unmute shows while I have this person muted.
// T19 P1b (CS-133, JRN-97): More → Report opens the report sheet; reporting is always on, whatever the block state.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { hairlineWidth, radius, space, type, useColors } from "@/src/design";
import { Group, Page } from "@/src/features/auth/manage";
import { Button, ErrorText } from "@/src/features/auth/screens";
import { RestrictionNotice } from "@/src/features/safety/restriction-notice";
import { type Refusal, refusalFrom } from "@/src/features/safety/restriction-logic";
import { useAuth } from "@/src/features/auth/session";
import { AvatarImage } from "@/src/features/profile/avatar-image";
import { ReportSheet } from "@/src/features/safety/report-sheet";
import { isOn, useFlags } from "@/src/flags";
import { t } from "@/src/i18n";

import { block, getCard, keys, mute, unmute } from "./api";
import { blockMessageKey, cardState, DURATIONS, type Duration } from "./logic";

const TEXT = ["display_name", "headline", "pronouns"] as const;

export function MemberCardScreen() {
  const c = useColors();
  const qc = useQueryClient();
  const { handle = "" } = useLocalSearchParams<{ handle: string }>();
  const account = useAuth().account?.id ?? "";
  const flags = useFlags();
  const blocksOn = isOn(flags, "relationships.blocks");
  const mutesOn = isOn(flags, "relationships.mutes");
  const [muteSheet, setMuteSheet] = useState(false);
  const [reportSheet, setReportSheet] = useState(false);
  const [mutedNow, setMutedNow] = useState<boolean | null>(null);
  const [menu, setMenu] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null); // T21 P4b (REQ-199): block and mute only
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
    if (!r.ok) {
      const rf = refusalFrom(r.problem as never);
      return rf ? setRefusal(rf) : setErr(t(blockMessageKey("block", r.problem.status)));
    }
    setConfirming(false);
    setMenu(false);
    setNote(t("relationships.blocked"));
    await qc.invalidateQueries({ queryKey: ["relationships", account] });
  }

  async function onMute(d: Duration) {
    setBusy(true);
    setErr(null);
    const r = await mute(handle, d);
    setBusy(false);
    if (!r.ok) {
      const rf = refusalFrom(r.problem as never);
      return rf ? setRefusal(rf) : setErr(t(r.problem.status === 404 ? "relationships.unavailable" : "relationships.muteFailed"));
    }
    setMuteSheet(false);
    setMenu(false);
    setMutedNow(true);
    setNote(t("relationships.muted"));
    await qc.invalidateQueries({ queryKey: ["relationships", account] });
  }

  async function onUnmute() {
    setBusy(true);
    setErr(null);
    const r = await unmute(handle);
    setBusy(false);
    if (!r.ok && r.problem.status !== 404) return setErr(t("relationships.unmuteFailed"));
    setMenu(false);
    setMutedNow(false);
    setNote(t("relationships.unmuted"));
    await qc.invalidateQueries({ queryKey: ["relationships", account] });
  }

  const card = q.data;
  const isMuted = mutedNow ?? !!card?.muted;
  return (
    <Page testID="member-card" title={t("relationships.card.title")}>
      {reportSheet ? null : (
        <View style={styles.bar}>
          <Button testID="member-card-more-button" label={t("relationships.more")} onPress={() => setMenu(!menu)} />
        </View>
      )}
      {menu ? (
        <Group>
          <View testID="member-card-menu" style={styles.menu}>
            {blocksOn ? <Button testID="member-card-block-button" label={t("relationships.block")} onPress={() => setConfirming(true)} /> : null}
            {mutesOn && isMuted ? <Button testID="member-card-unmute-button" label={t("relationships.unmute")} busy={busy} onPress={onUnmute} /> : null}
            {mutesOn && !isMuted ? <Button testID="member-card-mute-button" label={t("relationships.mute")} onPress={() => setMuteSheet(true)} /> : null}
            <Button testID="member-card-report-button" label={t("safety.report")} onPress={() => { setMenu(false); setReportSheet(true); }} />
          </View>
        </Group>
      ) : null}
      {reportSheet ? <ReportSheet testID="member-card-report-sheet" handle={handle} onClose={() => setReportSheet(false)} /> : null}
      {muteSheet ? (
        <View testID="member-card-mute-sheet" accessibilityRole="menu" style={[styles.prompt, { borderColor: c.hairline, backgroundColor: c.surface }]}>
          <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("relationships.mute.title")}</Text>
          <Text style={[type.meta, { color: c.textSecondary }]}>{t("relationships.mute.body")}</Text>
          {DURATIONS.map((d) => (
            <Button key={d} testID={`member-card-mute-${d}`} label={t(`relationships.mute.${d}`)} busy={busy} onPress={() => onMute(d)} />
          ))}
          <Button testID="member-card-mute-cancel" label={t("relationships.confirm.no")} onPress={() => setMuteSheet(false)} />
        </View>
      ) : null}
      {confirming ? (
        <View testID="member-card-block-confirm" accessibilityRole="alert" style={[styles.prompt, { borderColor: c.hairline, backgroundColor: c.surface }]}>
          <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("relationships.confirm.title")}</Text>
          <Text style={[type.meta, { color: c.textSecondary }]}>{t("relationships.confirm.body")}</Text>
          <Button testID="member-card-block-confirm-yes" label={t("relationships.confirm.yes")} primary busy={busy} onPress={onBlock} />
          <Button testID="member-card-block-confirm-no" label={t("relationships.confirm.no")} onPress={() => setConfirming(false)} />
        </View>
      ) : null}
      <RestrictionNotice capability="relationships.block_mute" refusal={refusal} testID="member-card-restricted" />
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
  prompt: { borderRadius: radius.card, borderWidth: hairlineWidth * 2, padding: space.m, gap: space.s },
  card: { padding: space.m, gap: space.m12 },
});
