// Tribe 19 P3b (CS-136, REQ-150, REQ-151, JRN-109, JRN-110): the claimed case. Severity and a live countdown to
// `due_at` (overdue once past), categories with counts, the reporters' notes, the subject as shared beyond Owner (its
// avatar from memory only, through the staff read grant, D-57), and the actions the server offers for this role.
// Every action takes a reason (the server's codes) and an optional note, then a confirm step. A 409 shows its own
// message and reloads the case, keeping the choice; any 404 means the claim or grant is gone: back to the queues.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";

import { hairlineWidth, radius, space, type, useColors } from "@/src/design";
import { Group, Page } from "@/src/features/auth/manage";
import { Button, ErrorText } from "@/src/features/auth/screens";
import { useAuth } from "@/src/features/auth/session";
import { dataUri } from "@/src/features/profile/logic";
import { t, tMaybe } from "@/src/i18n";
import { TribePressable } from "@/src/shell/pressable";

import { act, caseAvatarBytes, consoleKeys, readCase, release, renew } from "./console-api";
import { type ActionChoice, actionOutcome, type CaseRead, countdown, keepChoice, ready, renewDelay, subjectView } from "./console-logic";
import { NOTE_MAX, noteLength } from "./logic";

const LOST = { pathname: "/moderation", params: { lost: "1" } } as never;

export function CaseScreen() {
  const c = useColors();
  const router = useRouter();
  const qc = useQueryClient();
  const { case_id: id = "" } = useLocalSearchParams<{ case_id: string }>();
  const account = useAuth().account?.id ?? "";
  const [choice, setChoice] = useState<ActionChoice | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const q = useQuery({
    queryKey: consoleKeys.case(account, id), enabled: !!account && !!id, staleTime: 0, retry: false, gcTime: 0,
    queryFn: async () => {
      const r = await readCase(id);
      if (!r.ok && r.problem.status === 404) return null;
      if (!r.ok) throw new Error("case");
      return r.data;
    },
  });
  const data = q.data;
  const settled = useRef(false); // acted, released or lost: nothing left to hand back
  const lost = () => {
    settled.current = true;
    qc.invalidateQueries({ queryKey: consoleKeys.queues(account) });
    router.dismissTo(LOST);
  };
  // leaving the case without acting hands the claim back, so it is not stuck with this moderator until it expires
  const who = useRef({ account, qc });
  useEffect(() => {
    who.current = { account, qc };
  }, [account, qc]);
  useEffect(() => () => { // only on leaving this case (id), never when the account or client object re-renders
    if (!settled.current && id) release(id).then(() => who.current.qc.invalidateQueries({ queryKey: consoleKeys.queues(who.current.account) }));
  }, [id]);
  useEffect(() => {
    if (data === null) lost();
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  // the claim renews while the screen is open, halfway to the server's `claim.until`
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
    const r = await act(data, choice);
    setBusy(false);
    if (r.ok) {
      settled.current = true;
      await qc.invalidateQueries({ queryKey: consoleKeys.queues(account) });
      return router.back();
    }
    const o = actionOutcome(r.problem.status, r.problem.code);
    if (o.kind === "lost") return lost();
    setConfirming(false);
    if (o.kind === "failed") return setErr(t(o.key));
    setMsg(t(o.key));
    const fresh = await q.refetch(); // REQ-151: reload the case, keep what was chosen while the server still offers it
    setChoice((prev) => keepChoice(prev, fresh.data?.vocab));
  }

  async function onRelease() {
    setBusy(true);
    settled.current = true;
    await release(id);
    setBusy(false);
    await qc.invalidateQueries({ queryKey: consoleKeys.queues(account) });
    router.back();
  }

  return (
    <Page testID="moderation-case" title={t("safety.console.case")}>
      {q.isLoading ? <ActivityIndicator testID="moderation-case-loading" color={c.accent} /> : null}
      {q.isError ? (
        <View style={{ gap: space.s }}>
          <ErrorText testID="moderation-case-error" text={t("safety.console.caseFailed")} />
          <Button testID="moderation-case-retry-button" label={t("profile.retry")} onPress={() => q.refetch()} />
        </View>
      ) : null}
      {data ? (
        <>
          <Header data={data} />
          <Facts data={data} />
          <Subject data={data} account={account} />
          {confirming && choice ? (
            <Confirm choice={choice} busy={busy} err={err} onConfirm={onConfirm} onBack={() => setConfirming(false)} />
          ) : (
            <Actions data={data} choice={choice} setChoice={setChoice} err={err} msg={msg} onNext={() => { setErr(null); setConfirming(true); }} />
          )}
        </>
      ) : null}
      {data || q.isError ? (
        <Button testID="moderation-case-release-button" label={t("safety.console.release")} busy={busy && !confirming} onPress={onRelease} />
      ) : null}
    </Page>
  );
}

function Header({ data }: { data: CaseRead }) {
  const c = useColors();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, []);
  const cd = countdown(data.due_at, now);
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.hairline }]}>
      <View style={styles.between}>
        <Text testID="moderation-case-severity" style={[type.title, { color: c.textPrimary }]}>{data.severity}</Text>
        <Text testID="moderation-case-countdown" accessibilityLiveRegion="polite"
          style={[type.uiStrong, { color: cd.overdue ? c.danger : c.accent, fontVariant: ["tabular-nums"] }]}>
          {cd.overdue ? t("safety.console.overdue").replace("{time}", cd.text) : t("safety.console.dueIn").replace("{time}", cd.text)}
        </Text>
      </View>
      <Text style={[type.meta, { color: c.textMuted }]}>{t("safety.console.reports").replace("{n}", String(data.report_count))}</Text>
    </View>
  );
}

function Facts({ data }: { data: CaseRead }) {
  const c = useColors();
  return (
    <>
      <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("safety.console.categories")}</Text>
      <Group>
        {Object.entries(data.categories).map(([k, n], i) => (
          <View key={k}>
            {i > 0 ? <View style={{ height: hairlineWidth, backgroundColor: c.hairline }} /> : null}
            <View testID={`moderation-case-category-${k}`} style={styles.line}>
              <Text style={[type.ui, { color: c.textPrimary, flex: 1 }]}>{tMaybe(`safety.category.${k}`, k)}</Text>
              <Text style={[type.uiStrong, { color: c.textSecondary }]}>{n}</Text>
            </View>
          </View>
        ))}
      </Group>
      <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("safety.console.notes")}</Text>
      {data.notes.length ? data.notes.map((n, i) => (
        <View key={`${n.received_at}-${i}`} testID={`moderation-case-note-${i}`} style={[styles.card, { backgroundColor: c.sunken, borderColor: c.hairline }]}>
          <Text style={[type.meta, { color: c.textMuted }]}>{tMaybe(`safety.category.${n.category}`, n.category)}</Text>
          <Text style={[type.ui, { color: c.textPrimary }]}>{n.note}</Text>
        </View>
      )) : <Text testID="moderation-case-no-notes" style={[type.meta, { color: c.textMuted }]}>{t("safety.console.noNotes")}</Text>}
    </>
  );
}

function Subject({ data, account }: { data: CaseRead; account: string }) {
  const c = useColors();
  const s = subjectView(data.subject.fields);
  const img = useQuery({
    queryKey: consoleKeys.avatar(account, s.avatar?.assetId ?? "none"), enabled: !!s.avatar, staleTime: Infinity, gcTime: 0,
    queryFn: async () => {
      const b = s.avatar ? await caseAvatarBytes(s.avatar.assetId, s.avatar.grant) : null;
      return b ? dataUri(b) : null;
    },
  });
  return (
    <>
      <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("safety.console.subject")}</Text>
      <View testID="moderation-case-subject" style={[styles.card, styles.subject, { backgroundColor: c.surface, borderColor: c.hairline }]}>
        {img.data ? (
          <Image testID="moderation-case-avatar" source={{ uri: img.data }} cachePolicy="none" style={[styles.avatar, { borderColor: c.hairline }]} accessibilityIgnoresInvertColors />
        ) : (
          <View testID="moderation-case-avatar-placeholder" style={[styles.avatar, { backgroundColor: c.sunken, borderColor: c.hairline }]} />
        )}
        <View style={{ flex: 1, gap: space.xxs }}>
          {s.text.length ? s.text.map((f) => (
            <View key={f.field} testID={`moderation-case-field-${f.field}`}>
              <Text style={[type.meta, { color: c.textMuted }]}>{tMaybe(`profile.field.${f.field}`, f.field)}</Text>
              <Text style={[type.ui, { color: c.textPrimary }]}>{f.value}</Text>
            </View>
          )) : <Text testID="moderation-case-subject-empty" style={[type.meta, { color: c.textMuted }]}>{t("safety.console.subjectEmpty")}</Text>}
        </View>
      </View>
    </>
  );
}

function Chip({ testID, label, on, onPress }: { testID: string; label: string; on: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <TribePressable testID={testID} label={label} selected={on} onPress={onPress}
      style={[styles.option, { borderColor: on ? c.accent : c.hairline }]}>
      <Text style={[type.ui, { color: on ? c.accent : c.textPrimary }]}>{label}</Text>
    </TribePressable>
  );
}

function Actions({ data, choice, setChoice, err, msg, onNext }: {
  data: CaseRead; choice: ActionChoice | null; setChoice: (c: ActionChoice | null) => void; err: string | null;
  msg: string | null; onNext: () => void;
}) {
  const c = useColors();
  const v = data.vocab;
  const n = noteLength(choice?.note ?? "");
  const pick = (action: string) => setChoice({ action, reason: choice?.reason ?? null, lane: null, fields: [], note: choice?.note ?? "" });
  return (
    <View testID="moderation-case-actions" style={[styles.card, { backgroundColor: c.surface, borderColor: c.hairline }]}>
      <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("safety.console.actions")}</Text>
      <View style={styles.wrap}>
        {v.actions.map((a) => (
          <Chip key={a} testID={`moderation-action-${a}`} label={tMaybe(`safety.console.action.${a}`, a)} on={choice?.action === a} onPress={() => pick(a)} />
        ))}
      </View>
      {choice?.action === "escalate" ? (
        <>
          <Text style={[type.meta, { color: c.textMuted }]}>{t("safety.console.lanePick")}</Text>
          <View style={styles.wrap}>
            {v.escalate_lanes.map((l) => (
              <Chip key={l} testID={`moderation-lane-${l}`} label={l} on={choice.lane === l} onPress={() => setChoice({ ...choice, lane: l })} />
            ))}
          </View>
        </>
      ) : null}
      {choice?.action === "clear_fields" ? (
        <>
          <Text style={[type.meta, { color: c.textMuted }]}>{t("safety.console.fieldsPick")}</Text>
          <View style={styles.wrap}>
            {v.clearable_fields.map((f) => {
              const on = choice.fields.includes(f);
              return <Chip key={f} testID={`moderation-field-${f}`} label={tMaybe(`profile.field.${f}`, f)} on={on}
                onPress={() => setChoice({ ...choice, fields: on ? choice.fields.filter((x) => x !== f) : [...choice.fields, f] })} />;
            })}
          </View>
        </>
      ) : null}
      {choice ? (
        <>
          <Text style={[type.meta, { color: c.textMuted }]}>{t("safety.console.reason")}</Text>
          <View testID="moderation-reason-picker" style={styles.wrap}>
            {v.reason_codes.map((r) => (
              <Chip key={r} testID={`moderation-reason-${r}`} label={tMaybe(`safety.console.reasonCode.${r}`, r)} on={choice.reason === r}
                onPress={() => setChoice({ ...choice, reason: r })} />
            ))}
          </View>
          <Text style={[type.meta, { color: c.textMuted }]}>{t("safety.console.note")}</Text>
          <TextInput testID="moderation-note-input" value={choice.note} onChangeText={(note) => setChoice({ ...choice, note })} multiline
            maxLength={NOTE_MAX + 50} accessibilityLabel={t("safety.console.note")} placeholder={t("safety.console.notePlaceholder")}
            placeholderTextColor={c.textMuted} style={[type.ui, styles.input, { color: c.textPrimary, backgroundColor: c.sunken }]} />
          <Text testID="moderation-note-counter" style={[type.meta, { color: n > NOTE_MAX ? c.danger : c.textMuted, alignSelf: "flex-end" }]}>{`${n}/${NOTE_MAX}`}</Text>
        </>
      ) : null}
      {msg ? <Text testID="moderation-case-conflict" accessibilityRole="alert" style={[type.uiStrong, { color: c.danger }]}>{msg}</Text> : null}
      <ErrorText testID="moderation-action-error" text={err} />
      <Button testID="moderation-next-button" label={t("safety.console.next")} primary disabled={!ready(choice, n, NOTE_MAX)} onPress={onNext} />
    </View>
  );
}

function Confirm({ choice, busy, err, onConfirm, onBack }: {
  choice: ActionChoice; busy: boolean; err: string | null; onConfirm: () => void; onBack: () => void;
}) {
  const c = useColors();
  const detail = [choice.lane, ...choice.fields.map((f) => tMaybe(`profile.field.${f}`, f))].filter(Boolean).join(", ");
  return (
    <View testID="moderation-confirm" accessibilityRole="alert" style={[styles.card, { backgroundColor: c.surface, borderColor: c.accent }]}>
      <Text style={[type.uiStrong, { color: c.textPrimary }]}>{t("safety.console.confirmTitle")}</Text>
      <Text testID="moderation-confirm-action" style={[type.ui, { color: c.textPrimary }]}>
        {tMaybe(`safety.console.action.${choice.action}`, choice.action)}{detail ? ` · ${detail}` : ""}
      </Text>
      <Text testID="moderation-confirm-reason" style={[type.meta, { color: c.textSecondary }]}>
        {t("safety.console.reasonIs").replace("{reason}", tMaybe(`safety.console.reasonCode.${choice.reason}`, choice.reason ?? ""))}
      </Text>
      <ErrorText testID="moderation-confirm-error" text={err} />
      <Button testID="moderation-confirm-button" label={t("safety.console.confirm")} primary busy={busy} onPress={onConfirm} />
      <Button testID="moderation-confirm-back-button" label={t("safety.console.back")} onPress={onBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: hairlineWidth * 2, padding: space.m, gap: space.s },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.s },
  line: { minHeight: 44, paddingHorizontal: space.m, flexDirection: "row", alignItems: "center", gap: space.s },
  subject: { flexDirection: "row", alignItems: "flex-start", gap: space.m },
  avatar: { width: 64, height: 64, borderRadius: 32, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  option: { minHeight: 44, borderWidth: hairlineWidth * 2, borderRadius: radius.card, paddingHorizontal: space.m, paddingVertical: space.s, justifyContent: "center" },
  input: { minHeight: 88, borderRadius: radius.card, padding: space.m, textAlignVertical: "top" },
});
