// Tribe 18 P2 (CS-023, REQ-110, JRN-86): Settings → Muted accounts. Only my own mutes, each with the time left and
// Unmute; empty, loading and error states; more pages through the signed cursor. Expiry is the server's (read time).
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { hairlineWidth, space, type, useColors } from "@/src/design";
import { Group, Page } from "@/src/features/auth/manage";
import { Button, ErrorText } from "@/src/features/auth/screens";
import { useAuth } from "@/src/features/auth/session";
import { t } from "@/src/i18n";

import { keys, listMuted, unmute } from "./api";
import { mergePages, timeLeft } from "./logic";

export function MutedAccountsScreen() {
  const c = useColors();
  const qc = useQueryClient();
  const account = useAuth().account?.id ?? "";
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const q = useInfiniteQuery({
    queryKey: keys.muted(account), initialPageParam: null as string | null, enabled: !!account, staleTime: 0,
    queryFn: async ({ pageParam }) => {
      const r = await listMuted(pageParam);
      if (!r.ok) throw new Error("muted");
      return r.data;
    },
    getNextPageParam: (last) => last.next_cursor,
  });
  const rows = mergePages((q.data?.pages ?? []).map((p) => p.mutes), removed);

  async function onUnmute(handle: string) {
    setBusy(handle);
    setErr(null);
    const r = await unmute(handle);
    setBusy(null);
    if (!r.ok && r.problem.status !== 404) return setErr(t("relationships.unmuteFailed"));
    setRemoved(new Set([...removed, handle]));  // 404: already gone (another device); either way it is not blocked
    await qc.invalidateQueries({ queryKey: ["relationships", account, "card", handle] });
  }

  return (
    <Page testID="muted-accounts" title={t("relationships.mutedAccounts")}>
      <Text style={[type.meta, { color: c.textMuted }]}>{t("relationships.mutedAccounts.note")}</Text>
      {q.isLoading ? <ActivityIndicator testID="muted-accounts-loading" color={c.accent} /> : null}
      {q.isError ? (
        <View style={{ gap: space.s }}>
          <ErrorText testID="muted-accounts-error" text={t("relationships.mutedAccounts.failed")} />
          <Button testID="muted-accounts-retry-button" label={t("profile.retry")} onPress={() => q.refetch()} />
        </View>
      ) : null}
      {q.isSuccess && rows.length === 0 ? (
        <Text testID="muted-accounts-empty" style={[type.ui, { color: c.textMuted }]}>{t("relationships.mutedAccounts.empty")}</Text>
      ) : null}
      {rows.length ? (
        <Group>
          {rows.map((b, i) => (
            <View key={b.handle}>
              {i > 0 ? <View style={{ height: hairlineWidth, backgroundColor: c.hairline }} /> : null}
              <View testID={`muted-row-${b.handle}`} style={styles.row}>
                <View style={{ flex: 1, gap: space.xxs }}>
                  <Text style={[type.ui, { color: c.textPrimary }]} numberOfLines={1}>{b.handle}</Text>
                  <Text testID={`muted-left-${b.handle}`} style={[type.meta, { color: c.textMuted }]}>
                    {t(timeLeft(b.seconds_left).key).replace("{n}", String(timeLeft(b.seconds_left).n))}
                  </Text>
                </View>
                <Button testID={`muted-unmute-${b.handle}`} label={t("relationships.unmute")} busy={busy === b.handle}
                  onPress={() => onUnmute(b.handle)} />
              </View>
            </View>
          ))}
        </Group>
      ) : null}
      <ErrorText testID="muted-accounts-unblock-error" text={err} />
      {q.hasNextPage ? (
        <Button testID="muted-accounts-more-button" label={t("relationships.loadMore")} busy={q.isFetchingNextPage}
          onPress={() => q.fetchNextPage()} />
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, paddingHorizontal: space.m, flexDirection: "row", alignItems: "center", gap: space.s },
});
