// Tribe 19 P1b (CS-133, REQ-126, JRN-97): Profile → My reports. My own receipts only: the status (Received, In
// review, Reviewed) and the date, never who was reported or what was done. Loading, empty, error, Show more.
import { useInfiniteQuery } from "@tanstack/react-query";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { hairlineWidth, space, type, useColors } from "@/src/design";
import { Group, Page } from "@/src/features/auth/manage";
import { Button, ErrorText } from "@/src/features/auth/screens";
import { useAuth } from "@/src/features/auth/session";
import { language, t } from "@/src/i18n";

import { keys, listMine } from "./api";
import { mergeReports, receiptRef, STATE_KEY } from "./logic";

export function MyReportsScreen() {
  const c = useColors();
  const account = useAuth().account?.id ?? "";
  const q = useInfiniteQuery({
    queryKey: keys.mine(account), initialPageParam: null as string | null, enabled: !!account, staleTime: 0,
    queryFn: async ({ pageParam }) => {
      const r = await listMine(pageParam);
      if (!r.ok) throw new Error("reports");
      return r.data;
    },
    getNextPageParam: (last) => last.next_cursor,
  });
  const rows = mergeReports((q.data?.pages ?? []).map((p) => p.reports));
  const date = (iso: string) => new Date(iso).toLocaleDateString(language === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric" });

  return (
    <Page testID="my-reports" title={t("safety.mine.title")}>
      <Text style={[type.meta, { color: c.textMuted }]}>{t("safety.mine.note")}</Text>
      {q.isLoading ? <ActivityIndicator testID="my-reports-loading" color={c.accent} /> : null}
      {q.isError ? (
        <View style={{ gap: space.s }}>
          <ErrorText testID="my-reports-error" text={t("safety.mine.failed")} />
          <Button testID="my-reports-retry-button" label={t("profile.retry")} onPress={() => q.refetch()} />
        </View>
      ) : null}
      {q.isSuccess && rows.length === 0 ? (
        <Text testID="my-reports-empty" style={[type.ui, { color: c.textMuted }]}>{t("safety.mine.empty")}</Text>
      ) : null}
      {rows.length ? (
        <Group>
          {rows.map((r, i) => (
            <View key={r.receipt_id}>
              {i > 0 ? <View style={{ height: hairlineWidth, backgroundColor: c.hairline }} /> : null}
              <View testID={`my-report-${r.receipt_id}`} style={styles.row}>
                <View style={{ flex: 1, gap: space.xxs }}>
                  <Text testID={`my-report-state-${r.receipt_id}`} style={[type.uiStrong, { color: c.textPrimary }]}>{t(STATE_KEY[r.state] ?? STATE_KEY.received)}</Text>
                  <Text style={[type.meta, { color: c.textMuted }]}>{t("safety.report.reference").replace("{ref}", receiptRef(r.receipt_id))}</Text>
                </View>
                <Text testID={`my-report-date-${r.receipt_id}`} style={[type.meta, { color: c.textSecondary }]}>{date(r.received_at)}</Text>
              </View>
            </View>
          ))}
        </Group>
      ) : null}
      {q.hasNextPage ? (
        <Button testID="my-reports-more-button" label={t("safety.mine.more")} busy={q.isFetchingNextPage}
          onPress={() => q.fetchNextPage()} />
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, paddingHorizontal: space.m, paddingVertical: space.s, flexDirection: "row", alignItems: "center", gap: space.s },
});
