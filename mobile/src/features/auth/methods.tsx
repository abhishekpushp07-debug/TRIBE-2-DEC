// Tribe 9 P4 · Sign-in methods (REQ-28): each method masked (first letter + domain, or "Google"), "Add backup email"
// (email, then code) and "Remove" where the server allows it. Plain and functional (D-35).
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";

import { hairlineWidth, radius, space, type, useColors } from "@/src/design";
import { t } from "@/src/i18n";
import { TribePressable } from "@/src/shell/pressable";

import type { Problem, Result } from "./api";
import { Group, Page, problemKey } from "./manage";
import { Button, ErrorText } from "./screens";
import { authed } from "./session";

type Method = { id: string; provider: string; display: string; removable: boolean };
type Methods = { methods: Method[]; can_add_email: boolean };

export function MethodsScreen() {
  const c = useColors();
  const [data, setData] = useState<Methods | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [step, setStep] = useState<"list" | "email" | "code">("list");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");

  const fail = (p: Problem) => setError(t(problemKey(p)));
  const apply = useCallback((r: Result<Methods>) => {
    if (r.ok) setData(r.data);
    else fail(r.problem);
  }, []);
  const load = async () => apply(await authed<Methods>("/methods"));
  useEffect(() => { void authed<Methods>("/methods").then(apply); }, [apply]); // state is set in the callback, not the effect

  const run = async <T,>(id: string, go: () => Promise<{ ok: true; data: T } | { ok: false; problem: Problem }>) => {
    setBusy(id);
    setError(null);
    const r = await go();
    setBusy(null);
    if (!r.ok) {
      fail(r.problem);
      return null;
    }
    return r.data;
  };
  const remove = async (id: string) => {
    const r = await run(id, () => authed<Methods>(`/methods/${encodeURIComponent(id)}`, { method: "DELETE" }));
    if (r) setData(r);
    else await load();
  };
  const send = async () => {
    if (await run("send", () => authed("/methods/email/request", { method: "POST", body: { email: email.trim() } }))) setStep("code");
  };
  const confirm = async () => {
    const r = await run("confirm", () => authed<Methods>("/methods/email/verify", { method: "POST", body: { email: email.trim(), code } }));
    if (r) {
      setData(r);
      setStep("list");
      setEmail("");
      setCode("");
    }
  };
  const field = { color: c.textPrimary, backgroundColor: c.sunken };

  return (
    <Page testID="screen-sign-in-methods" title={t("methods.title")}>
      <ErrorText testID="methods-error" text={error} />
      {data === null ? <ActivityIndicator testID="methods-loading" color={c.textPrimary} /> : (
        <Group>
          {data.methods.map((m, i) => (
            <View key={m.id} testID={`method-row-${m.id}`}
              style={[styles.row, i > 0 && { borderTopWidth: hairlineWidth, borderColor: c.hairline }]}>
              <Text testID={`method-display-${m.id}`} style={[type.ui, { color: c.textPrimary, flex: 1 }]}>
                {m.provider === "google" ? t("methods.google") : m.display}
              </Text>
              {m.removable ? (
                <TribePressable testID={`method-remove-${m.id}`} label={t("methods.remove")} onPress={busy ? undefined : () => remove(m.id)}
                  aria-busy={busy === m.id || undefined} style={[styles.small, { borderColor: c.hairline }]}>
                  {busy === m.id ? <ActivityIndicator color={c.danger} /> : null}
                  <Text style={[type.ui, { color: c.danger }]}>{t("methods.remove")}</Text>
                </TribePressable>
              ) : null}
            </View>
          ))}
        </Group>
      )}
      {data?.can_add_email && step === "list" ? (
        <Button testID="methods-add-button" label={t("methods.add")} onPress={() => setStep("email")} />
      ) : null}
      {step === "email" ? (
        <View style={styles.form}>
          <Text style={[type.meta, { color: c.textMuted }]}>{t("methods.add.hint")}</Text>
          <TextInput testID="methods-email-input" value={email} onChangeText={setEmail} autoFocus autoCapitalize="none"
            autoComplete="email" keyboardType="email-address" inputMode="email" maxLength={254} returnKeyType="send"
            accessibilityLabel={t("auth.email.title")} placeholder={t("auth.email.placeholder")} placeholderTextColor={c.textMuted}
            onSubmitEditing={send} style={[type.ui, styles.input, field]} />
          <Button testID="methods-send-code-button" label={t("methods.sendCode")} primary busy={busy === "send"}
            disabled={!email.includes("@")} onPress={send} />
          <Button testID="methods-cancel-button" label={t("devices.cancel")} onPress={() => setStep("list")} />
        </View>
      ) : null}
      {step === "code" ? (
        <View style={styles.form}>
          <Text style={[type.meta, { color: c.textMuted }]}>{t("auth.code.sentTo")} {email.trim()}</Text>
          <TextInput testID="methods-code-input" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
            autoFocus keyboardType="number-pad" inputMode="numeric" autoComplete="one-time-code" textContentType="oneTimeCode"
            maxLength={6} accessibilityLabel={t("auth.code.label")} onSubmitEditing={confirm} style={[type.ui, styles.input, field]} />
          <Button testID="methods-confirm-button" label={t("methods.confirm")} primary busy={busy === "confirm"}
            disabled={code.length !== 6} onPress={confirm} />
          <Button testID="methods-code-cancel-button" label={t("devices.cancel")} onPress={() => setStep("list")} />
        </View>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.s, paddingHorizontal: space.m, paddingVertical: space.m12 },
  form: { gap: space.m12 },
  input: { minHeight: 48, borderRadius: radius.control, paddingHorizontal: space.m12 },
  small: { minHeight: 44, paddingHorizontal: space.m12, borderRadius: radius.control, borderWidth: hairlineWidth,
    flexDirection: "row", alignItems: "center", gap: space.xs },
});
