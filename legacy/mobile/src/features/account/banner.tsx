// Tribe 18 P3c (CS-024, REQ-112): the pending banner. A sign-in during the grace period shows it, with Cancel; signing
// in never cancels a deletion by itself; only a tap on Cancel does. Shown on every tab and on Profile while
// `identity.erasure` is on. T18-R2: on the tabs it takes an inline top safe-area slot (`DeletionFrame`, the T12
// `DeprecationFrame` pattern): the strip pads the top inset and everything below gets top 0, so it never covers
// content. Under a deprecation notice (whose children already get top 0) the two stack.
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";

import { gutter, hairlineWidth, radius, space, type, useColors } from "@/src/design";
import { Button, ErrorText } from "@/src/features/auth/screens";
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
  if (!useShown()) return null;
  return <Banner id={id} style={style} />;
}

const styles = StyleSheet.create({
  frame: { flex: 1 },
  slot: { paddingHorizontal: gutter.feed, paddingBottom: space.s, borderBottomWidth: hairlineWidth },
  banner: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.s, padding: space.m12,
    borderRadius: radius.card, borderWidth: hairlineWidth },
});

function useShown(): boolean {
  const flags = useFlags();
  const auth = useAuth();
  return auth.status === "signed_in" && isOn(flags, "identity.erasure");
}

/** The tab shell's frame. One stable tree whether or not a deletion is pending, so the tabs never remount. */
export function DeletionFrame({ children }: { children: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const shown = useShown();
  const q = useDeletion(shown);
  const pending = shown && q.data?.state === "pending";
  return (
    <View style={styles.frame}>
      {pending ? (
        <View testID="tabs-deletion-slot" style={[styles.slot, { paddingTop: insets.top + space.s, backgroundColor: c.ground,
          borderBottomColor: c.hairline }]}>
          <Banner id="tabs" />
        </View>
      ) : null}
      <SafeAreaInsetsContext.Provider value={{ ...insets, top: pending ? 0 : insets.top }}>
        <View style={styles.frame}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}
