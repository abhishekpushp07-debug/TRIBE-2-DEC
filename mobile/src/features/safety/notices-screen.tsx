// Tribe 20 P2b (CS-137, REQ-173, REQ-174, JRN-122): Profile → Account notices. Each restrictive decision about me:
// the action, the reason, the date and the "Appeal by" date in IST, then an Appeal form (a statement with a
// 1,000-character counter) or the appeal's status (Submitted, In review, Upheld, Reversed) with its date. Never who
// reported or decided. Loading, empty, error with Retry, Show more.
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";

import { radius, space, type, useColors, hairlineWidth } from "@/src/design";
import { newIdempotencyKey } from "@/src/features/auth/retry";
import { Page } from "@/src/features/auth/manage";
import { Button, ErrorText } from "@/src/features/auth/screens";
import { useAuth } from "@/src/features/auth/session";
import { language, t, tMaybe } from "@/src/i18n";

import { listNotices, noticeKeys, submitAppeal } from "./appeal-api";
import { appealBy, appealResult, type AppealResult, istDate, mergeNotices, nextKey, type Notice, noticeView, STATEMENT_MAX, statementLength } from "./appeal-logic";
import { RestrictionBanner } from "./restriction-banner";
import { activeFor, noticeFor, type Refusal, refusalFrom } from "./restriction-logic";

export const NOTICE_LOCALE = language === "hi" ? "hi-IN" : "en-IN";

export function useNotices() {
  const account = useAuth().account?.id ?? "";
  return useInfiniteQuery({
    queryKey: noticeKeys.mine(account), initialPageParam: null as string | null, enabled: !!account, staleTime: 0,
    queryFn: async ({ pageParam }) => {
      const r = await listNotices(pageParam);
      if (!r.ok) throw new Error("notices");
      return r.data;
    },
    getNextPageParam: (last) => last.next_cursor,
  });
}

export function NoticesScreen() {
  const c = useColors();
  const q = useNotices();
  const rows = mergeNotices((q.data?.pages ?? []).map((p) => p.notices));
  return (
    <Page testID="account-notices" title={t("safety.notices.title")}>
      <Text style={[type.meta, { color: c.textMuted }]}>{t("safety.notices.intro")}</Text>
      {q.isLoading ? <ActivityIndicator testID="account-notices-loading" color={c.accent} /> : null}
      {q.isError ? (
        <View style={{ gap: space.s }}>
          <ErrorText testID="account-notices-error" text={t("safety.notices.failed")} />
          <Button testID="account-notices-retry-button" label={t("profile.retry")} onPress={() => q.refetch()} />
        </View>
      ) : null}
      {q.isSuccess && rows.length === 0 ? (
        <Text testID="account-notices-empty" style={[type.ui, { color: c.textMuted }]}>{t("safety.notices.empty")}</Text>
      ) : null}
      {rows.map((n) => <NoticeCard key={n.decision_id} n={n} />)}
      {q.hasNextPage ? (
        <Button testID="account-notices-more-button" label={t("safety.notices.more")} busy={q.isFetchingNextPage}
          onPress={() => q.fetchNextPage()} />
      ) : null}
    </Page>
  );
}

function NoticeCard({ n }: { n: Notice }) {
  const c = useColors();
  const [now] = useState(() => Date.now());
  const v = noticeView(n, now);
  const id = n.decision_id;
  return (
    <View testID={`notice-${id}`} style={[styles.card, { backgroundColor: c.surface, borderColor: c.hairline }]}>
      <Text testID={`notice-action-${id}`} style={[type.uiStrong, { color: c.textPrimary }]}>{tMaybe(v.actionKey, n.action)}</Text>
      <Text testID={`notice-reason-${id}`} style={[type.ui, { color: c.textSecondary }]}>
        {t("safety.notices.reason").replace("{reason}", tMaybe(v.reasonKey, n.reason_code))}
      </Text>
      <Text testID={`notice-date-${id}`} style={[type.meta, { color: c.textMuted }]}>
        {t("safety.notices.date").replace("{date}", istDate(n.decided_at, NOTICE_LOCALE))}
      </Text>
      {n.appeal ? (
        <Text testID={`notice-status-${id}`} style={[type.uiStrong, { color: n.appeal.status === "reversed" ? c.accent : c.textPrimary }]}>
          {t(v.statusKey ?? "safety.notices.status.submitted")} · {istDate(v.statusAt, NOTICE_LOCALE, true)}
        </Text>
      ) : (
        <Text testID={`notice-appeal-by-${id}`} style={[type.meta, { color: v.left ? c.textSecondary : c.textMuted }]}>
          {v.left ? t("safety.notices.appealBy").replace("{date}", appealBy(n.appeal_window_ends_at, NOTICE_LOCALE))
            .replace("{d}", String(v.left.days)).replace("{h}", String(v.left.hours)) : t("safety.notices.windowClosed")}
        </Text>
      )}
      {v.canAppeal ? <AppealForm n={n} /> : null}
    </View>
  );
}

function AppealForm({ n }: { n: Notice }) {
  const c = useColors();
  const qc = useQueryClient();
  const account = useAuth().account?.id ?? "";
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  const [last, setLast] = useState<AppealResult | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null); // T21 P4b (REQ-199): safety.appeal
  const pages = useNotices().data?.pages; // before the attempt: my active appeal restriction, if any
  const [now] = useState(() => Date.now());
  const notice = noticeFor(refusal, activeFor(mergeNotices((pages ?? []).map((x) => x.notices)) as never, "safety.appeal", now));
  const len = statementLength(text);
  const id = n.decision_id;
  if (!open) {
    return <Button testID={`notice-appeal-open-${id}`} label={t("safety.notices.appeal")} onPress={() => setOpen(true)} />;
  }

  async function submit() {
    const k = nextKey(key, last, () => newIdempotencyKey());
    setKey(k);
    setBusy(true);
    const r = await submitAppeal(id, text, k);
    setBusy(false);
    const rf = r.ok ? null : refusalFrom(r.problem as never);
    if (rf) return setRefusal(rf); // no appeal was sent: the notice says why
    const res = appealResult(r.ok, r.ok ? 201 : r.problem.status, r.ok ? undefined : r.problem.code);
    setLast(res);
    if (res.kind === "done" || res.kind === "closed") await qc.invalidateQueries({ queryKey: noticeKeys.mine(account) });
  }
  const msg = last && last.kind !== "done" ? t(last.key) : null;
  return (
    <View testID={`notice-appeal-form-${id}`} style={{ gap: space.xs }}>
      <RestrictionBanner notice={notice} testID={`notice-appeal-restricted-${id}`} />
      <Text style={[type.meta, { color: c.textMuted }]}>{t("safety.notices.statement")}</Text>
      <TextInput testID={`notice-appeal-input-${id}`} value={text} onChangeText={setText} multiline maxLength={STATEMENT_MAX + 100}
        accessibilityLabel={t("safety.notices.statement")} placeholder={t("safety.notices.statementPlaceholder")}
        placeholderTextColor={c.textMuted} style={[type.ui, styles.input, { color: c.textPrimary, backgroundColor: c.sunken }]} />
      <Text testID={`notice-appeal-counter-${id}`} style={[type.meta, { color: len > STATEMENT_MAX ? c.danger : c.textMuted, alignSelf: "flex-end" }]}>
        {`${len}/${STATEMENT_MAX}`}
      </Text>
      {msg ? <Text testID={`notice-appeal-error-${id}`} accessibilityRole="alert" style={[type.ui, { color: c.danger }]}>{msg}</Text> : null}
      <Button testID={`notice-appeal-submit-${id}`} label={last?.kind === "retry" ? t("safety.notices.retrySubmit") : t("safety.notices.submit")}
        primary busy={busy} disabled={len > STATEMENT_MAX || last?.kind === "closed"} onPress={submit} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: hairlineWidth * 2, padding: space.m, gap: space.xs },
  input: { minHeight: 88, borderRadius: radius.card, padding: space.m, textAlignVertical: "top" },
});
