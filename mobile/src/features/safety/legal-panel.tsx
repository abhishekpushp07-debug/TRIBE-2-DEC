// Tribe 20 P3b (CS-138, REQ-182, JRN-126): the legal instruction panel on the case screen, inline (never an
// overlay): instruction, authority, received and due times in IST as the server sent them, a live countdown and
// the 50%/80% escalation banners. The reference is fetched only on request, with purpose `legal`, and kept in this
// component's memory only (no query cache, no storage).
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { hairlineWidth, radius, space, type, useColors } from "@/src/design";
import { Button } from "@/src/features/auth/screens";
import { authed } from "@/src/features/auth/session";
import { t, tMaybe } from "@/src/i18n";

import { type CaseRead, countdown } from "./console-logic";
import { escalation, legalView } from "./legal-logic";

export function LegalPanel({ data }: { data: CaseRead }) {
  const c = useColors();
  const [now, setNow] = useState(() => Date.now());
  const [ref, setRef] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, []);
  if (!data.legal) return null;
  const v = legalView(data.legal, data.due_at_ist);
  const esc = escalation(data.legal.received_at, data.due_at, now);
  const cd = countdown(data.due_at, now);
  async function showReference() {
    setBusy(true);
    const r = await authed<{ instruction?: { reference: string } }>(`/api/v1/safety/cases/${data.case_id}/evidence`, { method: "POST", body: { purpose: "legal" } });
    setBusy(false);
    if (r.ok && r.data.instruction) setRef(r.data.instruction.reference);
  }
  return (
    <View testID="moderation-legal" style={{ gap: space.s }}>
      {esc ? (
        <View testID={`moderation-legal-banner-${esc}`} accessibilityRole="alert"
          style={[styles.card, { backgroundColor: c.surface, borderColor: esc === "p80" ? c.danger : c.accent }]}>
          <Text style={[type.uiStrong, { color: esc === "p80" ? c.danger : c.textPrimary }]}>{t(esc === "p80" ? "safety.legal.banner80" : "safety.legal.banner50")}</Text>
        </View>
      ) : null}
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.hairline }]}>
        <Text testID="moderation-legal-instruction" style={[type.title, { color: c.textPrimary }]}>{tMaybe(v.instructionKey, data.legal.instruction)}</Text>
        <Text testID="moderation-legal-authority" style={[type.ui, { color: c.textSecondary }]}>{tMaybe(v.authorityKey, data.legal.authority)} · {tMaybe(v.stateKey, data.legal.state)}</Text>
        <Text testID="moderation-legal-received" style={[type.meta, { color: c.textMuted }]}>{t("safety.legal.received").replace("{time}", v.received)}</Text>
        <Text testID="moderation-legal-due" style={[type.meta, { color: c.textMuted }]}>{t("safety.legal.due").replace("{time}", v.due)}</Text>
        <Text testID="moderation-legal-countdown" accessibilityLiveRegion="polite"
          style={[type.uiStrong, { color: cd.overdue ? c.danger : c.accent, fontVariant: ["tabular-nums"] }]}>
          {cd.overdue ? t("safety.console.overdue").replace("{time}", cd.text) : t("safety.console.dueIn").replace("{time}", cd.text)}
        </Text>
        {ref ? <Text testID="moderation-legal-reference" style={[type.ui, { color: c.textPrimary }]}>{ref}</Text> : (
          <Button testID="moderation-legal-reference-button" label={t("safety.legal.showReference")} busy={busy} onPress={showReference} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: hairlineWidth * 2, padding: space.m, gap: space.xs },
});
