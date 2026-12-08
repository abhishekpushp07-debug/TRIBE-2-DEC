// Tribe 19 P3b (CS-136, REQ-149, REQ-152, JRN-109, JRN-110): Profile → Moderation. The five queues with their open
// count, oldest-case age, due-soon and past-due counts, "Claim next", pull to refresh. "Nothing waiting in your
// queues" when the claim finds nothing. A 404 anywhere means the grant is gone: back to Profile, silently.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { hairlineWidth, space, type, useColors } from "@/src/design";
import { Group, Page } from "@/src/features/auth/manage";
import { Button, ErrorText } from "@/src/features/auth/screens";
import { useAuth } from "@/src/features/auth/session";
import { t, tMaybe } from "@/src/i18n";

import { caseRoute } from "./appeal-logic";
import { queuesBanner } from "./legal-logic";
import { claimNext, consoleKeys, queues } from "./console-api";
import { age, queueRows } from "./console-logic";

export function ageText(a: ReturnType<typeof age>): string {
  return a ? t(`safety.console.age.${a.unit}`).replace("{n}", String(a.n)) : t("safety.console.age.none");
}

export function QueuesScreen() {
  const c = useColors();
  const router = useRouter();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ lost?: string }>();
  const account = useAuth().account?.id ?? "";
  const [claiming, setClaiming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const q = useQuery({
    queryKey: consoleKeys.queues(account), enabled: !!account, staleTime: 0,
    queryFn: async () => {
      const r = await queues();
      if (!r.ok && r.problem.status === 404) return null; // the grant is gone
      if (!r.ok) throw new Error("queues");
      return r.data;
    },
  });
  useEffect(() => {
    if (q.data === null) {
      qc.invalidateQueries({ queryKey: consoleKeys.me(account) }); // the Profile row goes too
      if (!params.lost) router.back(); // after a lost case, stay to say so (the grant itself may be gone)
    }
  }, [q.data, qc, account, router, params.lost]);

  async function onClaim() {
    setClaiming(true);
    setErr(null);
    setNotice(null);
    if (params.lost) router.setParams({ lost: "" });
    const r = await claimNext();
    setClaiming(false);
    if (!r.ok) {
      if (r.problem.status === 404) return router.back();
      return setErr(t("safety.console.err.failed"));
    }
    if (!r.data.claim) {
      setNotice(t("safety.console.nothing"));
      return q.refetch();
    }
    router.push({ pathname: caseRoute(r.data.claim.severity), params: { case_id: r.data.claim.case_id } } as never); // T20 P2b: lane A
  }

  const rows = queueRows(q.data ?? undefined);
  const shown = notice ?? (params.lost ? t("safety.console.lost") : null); // back from a case whose claim or grant is gone
  return (
    <Page testID="moderation" title={t("safety.console.title")} refresh={{ refreshing: q.isRefetching, onRefresh: () => q.refetch() }}>
      {shown ? <Text testID="moderation-notice" accessibilityRole="alert" style={[type.uiStrong, { color: c.textPrimary }]}>{shown}</Text> : null}
      {queuesBanner(q.data?.queues) ? (
        <Text testID="moderation-deadline-banner" accessibilityRole="alert" style={[type.uiStrong, { color: c.danger }]}>{t("safety.legal.queuesBanner")}</Text>
      ) : null}
      {q.isLoading ? <ActivityIndicator testID="moderation-loading" color={c.accent} /> : null}
      {q.isError ? (
        <View style={{ gap: space.s }}>
          <ErrorText testID="moderation-error" text={t("safety.console.queuesFailed")} />
          <Button testID="moderation-retry-button" label={t("profile.retry")} onPress={() => q.refetch()} />
        </View>
      ) : null}
      {rows.length ? (
        <Group>
          {rows.map((r, i) => (
            <View key={r.lane}>
              {i > 0 ? <View style={{ height: hairlineWidth, backgroundColor: c.hairline }} /> : null}
              <View testID={`moderation-queue-${r.lane}`} style={styles.row}>
                <View style={styles.lane}>
                  <Text style={[type.uiStrong, { color: c.textPrimary }]}>{r.lane}</Text>
                  <Text style={[type.meta, { color: c.textMuted }]}>{tMaybe(`safety.console.lane.${r.lane}`, "")}</Text>
                </View>
                <View style={styles.stats}>
                  <Text testID={`moderation-queue-${r.lane}-open`} style={[type.uiStrong, { color: c.textPrimary }]}>
                    {t("safety.console.open").replace("{n}", String(r.open))}
                  </Text>
                  <Text testID={`moderation-queue-${r.lane}-oldest`} style={[type.meta, { color: c.textSecondary }]}>
                    {t("safety.console.oldest").replace("{age}", ageText(r.age))}
                  </Text>
                  <Text testID={`moderation-queue-${r.lane}-due`} style={[type.meta, { color: r.pastDue ? c.danger : c.textMuted }]}>
                    {t("safety.console.due").replace("{soon}", String(r.dueSoon)).replace("{past}", String(r.pastDue))}
                  </Text>
                </View>
              </View>
            </View>
          ))}
        </Group>
      ) : null}
      <ErrorText testID="moderation-claim-error" text={err} />
      <Button testID="moderation-claim-button" label={t("safety.console.claim")} primary busy={claiming} disabled={!q.data} onPress={onClaim} />
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 64, paddingHorizontal: space.m, paddingVertical: space.s, flexDirection: "row", alignItems: "center", gap: space.m },
  lane: { width: 92, gap: space.xxs },
  stats: { flex: 1, gap: space.xxs, alignItems: "flex-end" },
});
