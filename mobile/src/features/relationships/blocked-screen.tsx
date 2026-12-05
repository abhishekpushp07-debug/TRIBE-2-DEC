// Tribe 18 P1 (CS-022, REQ-105, REQ-106, JRN-83): Settings → Blocked accounts. Only the people I blocked, never who
// blocked me. Unblock per row; empty, loading and error states; more pages through the signed cursor.
// T19 P1b (CS-133, REQ-131): Report per row opens the report sheet under that row (a block never removes reporting).
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { hairlineWidth, space, type, useColors } from "@/src/design";
import { Group, Page } from "@/src/features/auth/manage";
import { Button, ErrorText } from "@/src/features/auth/screens";
import { useAuth } from "@/src/features/auth/session";
import { ReportSheet } from "@/src/features/safety/report-sheet";
import { t } from "@/src/i18n";

import { keys, listBlocked, unblock } from "./api";
import { blockMessageKey, mergePages } from "./logic";

export function BlockedAccountsScreen() {
  const c = useColors();
  const qc = useQueryClient();
  const account = useAuth().account?.id ?? "";
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const q = useInfiniteQuery({
    queryKey: keys.blocked(account), initialPageParam: null as string | null, enabled: !!account, staleTime: 0,
    queryFn: async ({ pageParam }) => {
      const r = await listBlocked(pageParam);
      if (!r.ok) throw new Error("blocked");
      return r.data;
    },
    getNextPageParam: (last) => last.next_cursor,
  });
  const rows = mergePages((q.data?.pages ?? []).map((p) => p.blocks), removed);

  async function onUnblock(handle: string) {
    setBusy(handle);
    setErr(null);
    const r = await unblock(handle);
    setBusy(null);
    if (!r.ok && r.problem.status !== 404) return setErr(t(blockMessageKey("unblock", r.problem.status)));
    setRemoved(new Set([...removed, handle]));  // 404: already gone (another device); either way it is not blocked
    await qc.invalidateQueries({ queryKey: ["relationships", account, "card", handle] });
  }

  return (
    <Page testID="blocked-accounts" title={t("relationships.blockedAccounts")}>
      <Text style={[type.meta, { color: c.textMuted }]}>{t("relationships.blockedAccounts.note")}</Text>
      {q.isLoading ? <ActivityIndicator testID="blocked-accounts-loading" color={c.accent} /> : null}
      {q.isError ? (
        <View style={{ gap: space.s }}>
          <ErrorText testID="blocked-accounts-error" text={t("relationships.blockedAccounts.failed")} />
          <Button testID="blocked-accounts-retry-button" label={t("profile.retry")} onPress={() => q.refetch()} />
        </View>
      ) : null}
      {q.isSuccess && rows.length === 0 ? (
        <Text testID="blocked-accounts-empty" style={[type.ui, { color: c.textMuted }]}>{t("relationships.blockedAccounts.empty")}</Text>
      ) : null}
      {rows.length ? (
        <Group>
          {rows.map((b, i) => (
            <View key={b.handle}>
              {i > 0 ? <View style={{ height: hairlineWidth, backgroundColor: c.hairline }} /> : null}
              <View testID={`blocked-row-${b.handle}`} style={styles.row}>
                <Text style={[type.ui, { color: c.textPrimary, flex: 1 }]} numberOfLines={1}>{b.handle}</Text>
                <Button testID={`blocked-report-${b.handle}`} label={t("safety.report")} onPress={() => setReporting(b.handle)} />
                <Button testID={`blocked-unblock-${b.handle}`} label={t("relationships.unblock")} busy={busy === b.handle}
                  onPress={() => onUnblock(b.handle)} />
              </View>
              {reporting === b.handle ? (
                <View style={{ padding: space.s }}>
                  <ReportSheet testID={`blocked-report-sheet-${b.handle}`} handle={b.handle} onClose={() => setReporting(null)} />
                </View>
              ) : null}
            </View>
          ))}
        </Group>
      ) : null}
      <ErrorText testID="blocked-accounts-unblock-error" text={err} />
      {q.hasNextPage ? (
        <Button testID="blocked-accounts-more-button" label={t("relationships.loadMore")} busy={q.isFetchingNextPage}
          onPress={() => q.fetchNextPage()} />
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, paddingHorizontal: space.m, flexDirection: "row", alignItems: "center", gap: space.s },
});
