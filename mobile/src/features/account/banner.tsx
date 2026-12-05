// Tribe 18 P3c (CS-024, REQ-112): the pending banner. A sign-in during the grace period shows it, with Cancel; signing
// in never cancels a deletion by itself; only a tap on Cancel does. Shown over the tabs and on Profile while
// `identity.erasure` is on.
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { hairlineWidth, radius, space, type, useColors } from "@/src/design";
import { Button } from "@/src/features/auth/screens";
import { ErrorText } from "@/src/features/auth/screens";
import { useAuth } from "@/src/features/auth/session";
import { isOn, useFlags } from "@/src/flags";
import { t } from "@/src/i18n";

import { cancelDeletion, keys, remember } from "./api";
import { LOCALE, useDeletion } from "./delete-screen";
import { deletionMessageKey, dueDate, type Problem } from "./logic";

type Placement = { id: "tabs" | "profile"; style?: StyleProp<ViewStyle> };

function Banner({ id, style }: Placement) {
  const c = useColors();
  const qc = useQueryClient();
  const account = useAuth().account?.id ?? "";
  const q = useDeletion();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (q.data?.state !== "pending") return null;
  const rev = q.data.rev;

  async function cancel() {  // the member's own tap: a sign-in alone never cancels
    setBusy(true);
    setErr(null);
    const r = await cancelDeletion(rev);
    setBusy(false);
    if (r.ok) {
      await remember(r.data);
      return qc.setQueryData(keys.deletion(account), r.data);
    }
    const p = r.problem as Problem;
    setErr(t(deletionMessageKey("cancel", p)));
    if (p.status === 409 && p.state === "pending") await q.refetch();
  }
  return (
    <View style={style} pointerEvents="box-none">
    <View testID={`${id}-deletion-banner`} accessibilityRole="alert" style={[styles.banner, { backgroundColor: c.surface, borderColor: c.danger }]}>
      <Text testID={`${id}-deletion-banner-text`} style={[type.ui, { color: c.textPrimary, flex: 1 }]}>
        {t("account.delete.banner").replace("{date}", dueDate(q.data.effective_at, LOCALE))}
      </Text>
      <Button testID={`${id}-deletion-banner-cancel-button`} label={t("account.delete.cancel")} busy={busy} onPress={cancel} />
    </View>
    <ErrorText testID={`${id}-deletion-banner-error`} text={err} />
    </View>
  );
}

export function DeletionBanner({ id, style }: Placement) {
  const flags = useFlags();
  const auth = useAuth();
  if (auth.status !== "signed_in" || !isOn(flags, "identity.erasure")) return null;
  return <Banner id={id} style={style} />;
}

const styles = StyleSheet.create({
  banner: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.s, padding: space.m12,
    borderRadius: radius.card, borderWidth: hairlineWidth },
});
