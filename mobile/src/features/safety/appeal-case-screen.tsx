// Tribe 20 P2b (CS-137, REQ-175, JRN-122): the claimed appeal case (lane A). The original decision, its evidence
// snapshot and the appellant's statement, then Uphold or Reverse with a reason from the server's vocab, an optional
// note and a confirm step. Each 409 shows its own message and reloads the case, keeping the choice; any 404 means
// the claim or grant is gone: back to the queues, which say "This case is no longer yours".
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";

import { hairlineWidth, radius, space, type, useColors } from "@/src/design";
import { Page } from "@/src/features/auth/manage";
import { Button, ErrorText } from "@/src/features/auth/screens";
import { useAuth } from "@/src/features/auth/session";
import { t, tMaybe } from "@/src/i18n";
import { TribePressable } from "@/src/shell/pressable";

import { appealKeys, decideAppeal, readAppeal } from "./appeal-api";
import { type AppealCase, type AppealChoice, appealDecisionOutcome, appealReady, istDate, keepAppealChoice, snapshotFields } from "./appeal-logic";
import { consoleKeys, release, renew } from "./console-api";
import { countdown, renewDelay } from "./console-logic";
import { NOTE_MAX, noteLength } from "./logic";
import { NOTICE_LOCALE } from "./notices-screen";

const LOST = { pathname: "/moderation", params: { lost: "1" } } as never;
const QUEUES = "/moderation" as never;

export function AppealCaseScreen() {
  const c = useColors();
  const router = useRouter();
  const qc = useQueryClient();
  const { case_id: id = "" } = useLocalSearchParams<{ case_id: string }>();
  const account = useAuth().account?.id ?? "";
  const [choice, setChoice] = useState<AppealChoice | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const q = useQuery({
    queryKey: appealKeys.case(account, id), enabled: !!account && !!id, staleTime: 0, retry: false, gcTime: 0,
    queryFn: async () => {
      const r = await readAppeal(id);
      if (!r.ok && r.problem.status === 404) return null;
      if (!r.ok) throw new Error("appeal");
      return r.data;
    },
  });
  const data = q.data;
  const settled = useRef(false);
  const lost = () => {
    settled.current = true;
    qc.invalidateQueries({ queryKey: consoleKeys.queues(account) });
    router.dismissTo(LOST);
  };
  useEffect(() => () => {
    if (!settled.current && id) release(id);
  }, [id]);
  useEffect(() => {
    if (data === null) lost();
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const until = data?.claim.until;
  useEffect(() => {
    if (!until) return;
    const h = setTimeout(async () => {
      const r = await renew(id);
      if (!r.ok && r.problem.status === 404) return lost();
      q.refetch();
    }, renewDelay(until, Date.now()));
    return () => clearTimeout(h);
  }, [until, id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function onConfirm() {
    if (!data || !choice) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    const r = await decideAppeal(data, choice);
    setBusy(false);
    if (r.ok) {
      settled.current = true;
      await qc.invalidateQueries({ queryKey: consoleKeys.queues(account) });
      return router.dismissTo(QUEUES);
    }
    const o = appealDecisionOutcome(r.problem.status, r.problem.code);
    if (o.kind === "lost") return lost();
    setConfirming(false);
    if (o.kind === "failed") return setErr(t(o.key));
    setMsg(t(o.key));
    const fresh = await q.refetch(); // reload, keep the decision and reason while the server still offers them
    if (fresh.data === null) return lost();
    setChoice((prev) => keepAppealChoice(prev, fresh.data?.vocab));
  }

  async function onRelease() {
    setBusy(true);
    settled.current = true;
    await release(id);
    setBusy(false);
    await qc.invalidateQueries({ queryKey: consoleKeys.queues(account) });
    router.dismissTo(QUEUES);
  }

  return (
    <Page testID="moderation-appeal" title={t("safety.appeal.title")}>
      {q.isLoading ? <ActivityIndicator testID="moderation-appeal-loading" color={c.accent} /> : null}
      {q.isError ? (
        <View style={{ gap: space.s }}>
          <ErrorText testID="moderation-appeal-error" text={t("safety.console.caseFailed")} />
          <Button testID="moderation-appeal-retry-button" label={t("profile.retry")} onPress={() => q.refetch()} />
        </View>
      ) : null}
      {data ? (
        <>
          <Original data={data} />
          {confirming && choice ? (
            <Confirm choice={choice} busy={busy} err={err} onConfirm={onConfirm} onBack={() => setConfirming(false)} />
          ) : (
            <Decide data={data} choice={choice} setChoice={setChoice} err={err} msg={msg} onNext={() => { setErr(null); setConfirming(true); }} />
          )}
          <Button testID="moderation-appeal-release-button" label={t("safety.console.release")} busy={busy && !confirming} onPress={onRelease} />
        </>
      ) : null}
    </Page>
  );
}

function Original({ data }: { data: AppealCase }) {
  const c = useColors();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, []);
  const cd = countdown(data.due_at, now);
  const o = data.original;
  const snap = snapshotFields(data.evidence.fields);
  const card = [styles.card, { backgroundColor: c.surface, borderColor: c.hairline }];
  return (
    <>
      <View style={card}>
        <View style={styles.between}>
          <Text testID="moderation-appeal-lane" style={[type.title, { color: c.textPrimary }]}>A</Text>
          <Text testID="moderation-appeal-countdown" accessibilityLiveRegion="polite"
            style={[type.uiStrong, { color: cd.overdue ? c.danger : c.accent, fontVariant: ["tabular-nums"] }]}>
            {cd.overdue ? t("safety.console.overdue").replace("{time}", cd.text) : t("safety.console.dueIn").replace("{time}", cd.text)}
          </Text>
        </View>
        {data.lead_only ? <Text testID="moderation-appeal-lead-only" style={[type.meta, { color: c.danger }]}>{t("safety.appeal.leadOnly")}</Text> : null}
      </View>
      <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("safety.appeal.original")}</Text>
      <View testID="moderation-appeal-original" style={card}>
        <Text testID="moderation-appeal-original-action" style={[type.uiStrong, { color: c.textPrimary }]}>
          {tMaybe(`safety.console.action.${o.action}`, o.action)}{o.fields.length ? ` · ${o.fields.map((f) => tMaybe(`profile.field.${f}`, f)).join(", ")}` : ""}
        </Text>
        <Text testID="moderation-appeal-original-reason" style={[type.ui, { color: c.textSecondary }]}>
          {t("safety.console.reasonIs").replace("{reason}", tMaybe(`safety.console.reasonCode.${o.reason_code}`, o.reason_code))}
        </Text>
        <Text testID="moderation-appeal-original-date" style={[type.meta, { color: c.textMuted }]}>{istDate(o.decided_at, NOTICE_LOCALE, true)}</Text>
      </View>
      <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("safety.appeal.snapshot")}</Text>
      <View testID="moderation-appeal-snapshot" style={card}>
        {snap.length ? snap.map((f) => (
          <View key={f.field} testID={`moderation-appeal-snapshot-${f.field}`}>
            <Text style={[type.meta, { color: c.textMuted }]}>{tMaybe(`profile.field.${f.field}`, f.field)}</Text>
            <Text style={[type.ui, { color: c.textPrimary }]}>{f.value}</Text>
          </View>
        )) : <Text testID="moderation-appeal-snapshot-empty" style={[type.meta, { color: c.textMuted }]}>{t("safety.console.subjectEmpty")}</Text>}
        {data.evidence.avatar ? <Text testID="moderation-appeal-snapshot-avatar" style={[type.meta, { color: c.textMuted }]}>{t("safety.appeal.hadPhoto")}</Text> : null}
        {data.subject.changed_since_decision ? (
          <Text testID="moderation-appeal-changed" style={[type.meta, { color: c.textSecondary }]}>{t("safety.appeal.changed")}</Text>
        ) : null}
      </View>
      <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("safety.appeal.statement")}</Text>
      <View testID="moderation-appeal-statement" style={card}>
        <Text style={[type.ui, { color: data.statement ? c.textPrimary : c.textMuted }]}>{data.statement || t("safety.appeal.noStatement")}</Text>
        <Text style={[type.meta, { color: c.textMuted }]}>{istDate(data.received_at, NOTICE_LOCALE, true)}</Text>
      </View>
    </>
  );
}

function Chip({ testID, label, on, onPress }: { testID: string; label: string; on: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <TribePressable testID={testID} label={label} selected={on} onPress={onPress} style={[styles.option, { borderColor: on ? c.accent : c.hairline }]}>
      <Text style={[type.ui, { color: on ? c.accent : c.textPrimary }]}>{label}</Text>
    </TribePressable>
  );
}

function Decide({ data, choice, setChoice, err, msg, onNext }: {
  data: AppealCase; choice: AppealChoice | null; setChoice: (c: AppealChoice | null) => void; err: string | null;
  msg: string | null; onNext: () => void;
}) {
  const c = useColors();
  const v = data.vocab;
  const n = noteLength(choice?.note ?? "");
  return (
    <View testID="moderation-appeal-decide" style={[styles.card, { backgroundColor: c.surface, borderColor: c.hairline }]}>
      <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("safety.appeal.decision")}</Text>
      <View style={styles.wrap}>
        {v.decisions.map((dcs) => (
          <Chip key={dcs} testID={`moderation-appeal-decision-${dcs}`} label={tMaybe(`safety.appeal.decision.${dcs}`, dcs)} on={choice?.decision === dcs}
            onPress={() => setChoice({ decision: dcs, reason: choice?.reason ?? null, note: choice?.note ?? "" })} />
        ))}
      </View>
      {choice ? (
        <>
          <Text style={[type.meta, { color: c.textMuted }]}>{t("safety.console.reason")}</Text>
          <View testID="moderation-appeal-reason-picker" style={styles.wrap}>
            {v.reason_codes.map((r) => (
              <Chip key={r} testID={`moderation-appeal-reason-${r}`} label={tMaybe(`safety.console.reasonCode.${r}`, r)} on={choice.reason === r}
                onPress={() => setChoice({ ...choice, reason: r })} />
            ))}
          </View>
          <Text style={[type.meta, { color: c.textMuted }]}>{t("safety.console.note")}</Text>
          <TextInput testID="moderation-appeal-note-input" value={choice.note} onChangeText={(note) => setChoice({ ...choice, note })} multiline
            maxLength={NOTE_MAX + 50} accessibilityLabel={t("safety.console.note")} placeholder={t("safety.console.notePlaceholder")}
            placeholderTextColor={c.textMuted} style={[type.ui, styles.input, { color: c.textPrimary, backgroundColor: c.sunken }]} />
          <Text testID="moderation-appeal-note-counter" style={[type.meta, { color: n > NOTE_MAX ? c.danger : c.textMuted, alignSelf: "flex-end" }]}>{`${n}/${NOTE_MAX}`}</Text>
        </>
      ) : null}
      {msg ? <Text testID="moderation-appeal-conflict" accessibilityRole="alert" style={[type.uiStrong, { color: c.danger }]}>{msg}</Text> : null}
      <ErrorText testID="moderation-appeal-action-error" text={err} />
      <Button testID="moderation-appeal-next-button" label={t("safety.console.next")} primary disabled={!appealReady(choice, n, NOTE_MAX)} onPress={onNext} />
    </View>
  );
}

function Confirm({ choice, busy, err, onConfirm, onBack }: {
  choice: AppealChoice; busy: boolean; err: string | null; onConfirm: () => void; onBack: () => void;
}) {
  const c = useColors();
  return (
    <View testID="moderation-appeal-confirm" accessibilityRole="alert" style={[styles.card, { backgroundColor: c.surface, borderColor: c.accent }]}>
      <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("safety.appeal.confirmTitle")}</Text>
      <Text testID="moderation-appeal-confirm-decision" style={[type.ui, { color: c.textPrimary }]}>{tMaybe(`safety.appeal.decision.${choice.decision}`, choice.decision)}</Text>
      <Text testID="moderation-appeal-confirm-reason" style={[type.meta, { color: c.textSecondary }]}>
        {t("safety.console.reasonIs").replace("{reason}", tMaybe(`safety.console.reasonCode.${choice.reason}`, choice.reason ?? ""))}
      </Text>
      <ErrorText testID="moderation-appeal-confirm-error" text={err} />
      <Button testID="moderation-appeal-confirm-button" label={t("safety.console.confirm")} primary busy={busy} onPress={onConfirm} />
      <Button testID="moderation-appeal-confirm-back-button" label={t("safety.console.back")} onPress={onBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: hairlineWidth * 2, padding: space.m, gap: space.s },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.s },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  option: { minHeight: 44, borderWidth: hairlineWidth * 2, borderRadius: radius.card, paddingHorizontal: space.m, paddingVertical: space.s, justifyContent: "center" },
  input: { minHeight: 88, borderRadius: radius.card, padding: space.m, textAlignVertical: "top" },
});
