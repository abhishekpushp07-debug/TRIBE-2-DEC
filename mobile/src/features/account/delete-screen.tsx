// Tribe 18 P3c (CS-024, REQ-111/112, JRN-85): Settings → Delete account.
// - Explain what is deleted and what is kept, and why, then "Delete my account".
// - That first tries without a code: a sign-in on this device under 10 minutes old is proof enough. Otherwise
//   (403) it emails a purpose-bound code and asks for it. The code can't be used to sign in.
// - Pending: the date and Cancel (DELETE ?rev=). A 409 means the erase began ("Deletion has already started"),
//   unless the server still says pending (another device moved the rev): then the status reloads.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";

import { hairlineWidth, radius, space, type, useColors } from "@/src/design";
import { Group, Page } from "@/src/features/auth/manage";
import { Button, ErrorText } from "@/src/features/auth/screens";
import { useAuth } from "@/src/features/auth/session";
import { language, t, type StringKey } from "@/src/i18n";
import { TribePressable } from "@/src/shell/pressable";

import { cancelDeletion, getDeletion, keys, remember, requestDeletion, sendCode } from "./api";
import { DELETED, deletionMessageKey, digits, dueDate, KEPT, stepFor, type Deletion, type Problem } from "./logic";

export const LOCALE = language === "hi" ? "hi-IN" : "en-IN";

export function useDeletion(on = true) {
  const account = useAuth().account?.id ?? "";
  return useQuery({
    queryKey: keys.deletion(account), enabled: on && !!account, staleTime: 0,
    queryFn: async () => {
      const r = await getDeletion();
      if (!r.ok) throw new Error("deletion");
      await remember(r.data);
      return r.data;
    },
  });
}

function List({ title, items, testID }: { title: StringKey; items: StringKey[]; testID: string }) {
  const c = useColors();
  return (
    <View testID={testID} style={{ gap: space.s }}>
      <Text accessibilityRole="header" style={[type.uiStrong, { color: c.textPrimary }]}>{t(title)}</Text>
      <Group>
        {items.map((k, i) => (
          <View key={k}>
            {i > 0 ? <View style={{ height: hairlineWidth, backgroundColor: c.hairline }} /> : null}
            <Text style={[type.ui, styles.item, { color: c.textSecondary }]}>{t(k)}</Text>
          </View>
        ))}
      </Group>
    </View>
  );
}

export function DeleteAccountScreen() {
  const c = useColors();
  const qc = useQueryClient();
  const account = useAuth().account?.id ?? "";
  const q = useDeletion();
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const step = stepFor(q.data, codeSent);

  async function settle(d: Deletion) {
    await remember(d);
    qc.setQueryData(keys.deletion(account), d);
  }

  async function emailCode(resend = false) {
    const r = await sendCode();
    if (!r.ok) return setErr(t(deletionMessageKey("code", r.problem as Problem)));
    setCodeSent(true);
    if (resend) setNote(t("account.delete.resent"));
  }

  async function start() {
    setBusy(true);
    setErr(null);
    setNote(null);
    const r = await requestDeletion();
    if (r.ok) await settle(r.data);
    else if (r.problem.status === 403) await emailCode();  // no fresh sign-in here: confirm with the emailed code
    else setErr(t(deletionMessageKey("request", r.problem as Problem)));
    setBusy(false);
  }

  async function confirm(value: string) {
    if (busy || value.length !== 6) return;
    setBusy(true);
    setErr(null);
    const r = await requestDeletion(value);
    setBusy(false);
    if (r.ok) {
      setCodeSent(false);
      setCode("");
      return settle(r.data);
    }
    setCode("");
    setErr(t(deletionMessageKey("request", r.problem as Problem)));
  }

  async function cancel() {
    if (!q.data) return;
    setBusy(true);
    setErr(null);
    setNote(null);
    const r = await cancelDeletion(q.data.rev);
    setBusy(false);
    if (r.ok) {
      setNote(t("account.delete.cancelled"));
      return settle(r.data);
    }
    const p = r.problem as Problem;
    setErr(t(deletionMessageKey("cancel", p)));
    if (p.status === 409 && p.state === "pending") await q.refetch();
  }

  return (
    <Page testID="delete-account" title={t("account.delete")}>
      {q.isLoading ? <ActivityIndicator testID="delete-account-loading" color={c.accent} /> : null}
      {q.isError ? (
        <View style={{ gap: space.s }}>
          <ErrorText testID="delete-account-status-error" text={t("account.delete.statusFailed")} />
          <Button testID="delete-account-retry-button" label={t("profile.retry")} onPress={() => q.refetch()} />
        </View>
      ) : null}
      {q.isSuccess && step === "pending" ? (
        <View testID="delete-account-pending" style={[styles.card, { backgroundColor: c.surface, borderColor: c.hairline }]}>
          <Text accessibilityRole="header" style={[type.title, { color: c.textPrimary }]}>{t("account.delete.pendingTitle")}</Text>
          <Text testID="delete-account-pending-date" style={[type.ui, { color: c.textSecondary }]}>
            {t("account.delete.pendingBody").replace("{date}", dueDate(q.data?.effective_at ?? null, LOCALE))}
          </Text>
          <Button testID="delete-account-cancel-button" label={t("account.delete.cancel")} primary busy={busy} onPress={cancel} />
        </View>
      ) : null}
      {q.isSuccess && step !== "pending" ? (
        <>
          <Text testID="delete-account-intro" style={[type.body, { color: c.textPrimary }]}>{t("account.delete.intro")}</Text>
          <List testID="delete-account-deleted" title="account.delete.goneTitle" items={DELETED} />
          <List testID="delete-account-kept" title="account.delete.keptTitle" items={KEPT} />
          <Text style={[type.meta, { color: c.textMuted }]}>{t("account.delete.otherDevices")}</Text>
        </>
      ) : null}
      {q.isSuccess && step === "explain" ? (
        <Button testID="delete-account-confirm-button" label={t("account.delete.confirm")} primary busy={busy} onPress={start} />
      ) : null}
      {q.isSuccess && step === "code" ? (
        <View testID="delete-account-code-step" style={{ gap: space.s }}>
          <Text accessibilityRole="header" style={[type.uiStrong, { color: c.textPrimary }]}>{t("account.delete.codeTitle")}</Text>
          <Text style={[type.meta, { color: c.textMuted }]}>{t("account.delete.codeHint")}</Text>
          <TextInput
            testID="delete-account-code-input"
            value={code}
            onChangeText={(v) => {
              const d = digits(v);
              setCode(d);
              setErr(null);
              if (d.length === 6) void confirm(d);
            }}
            accessibilityLabel={t("account.delete.codeLabel")}
            placeholder="000000"
            placeholderTextColor={c.textMuted}
            autoFocus
            keyboardType="number-pad"
            inputMode="numeric"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={12}
            editable={!busy}
            style={[styles.field, type.title, { backgroundColor: c.sunken, color: c.textPrimary, borderColor: err ? c.danger : c.hairline }]}
          />
          <Button testID="delete-account-code-submit-button" label={t("account.delete.confirm")} primary busy={busy}
            disabled={code.length !== 6} onPress={() => confirm(code)} />
          <TribePressable testID="delete-account-resend-button" label={t("account.delete.resend")} role="link"
            onPress={() => emailCode(true)} style={styles.link}>
            <Text style={[type.ui, { color: c.accent }]}>{t("account.delete.resend")}</Text>
          </TribePressable>
        </View>
      ) : null}
      <ErrorText testID="delete-account-error" text={err} />
      {note && !err ? <Text testID="delete-account-note" accessibilityLiveRegion="polite" style={[type.meta, { color: c.textMuted }]}>{note}</Text> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  item: { paddingHorizontal: space.m, paddingVertical: space.m12 },
  card: { borderRadius: radius.card, borderWidth: hairlineWidth, padding: space.m, gap: space.m },
  field: { minHeight: 56, borderRadius: radius.control, borderWidth: hairlineWidth, paddingHorizontal: space.m, letterSpacing: 8 },
  link: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
});
