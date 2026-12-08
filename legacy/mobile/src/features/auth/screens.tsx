// Sign-in screens (Tribe 8 P6, REQ-22..24). Quiet paper and ink; the one moment is the Fraunces wordmark on Welcome.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { brandFont, gutter, hairlineWidth, layout, radius, space, type, useColors } from "@/src/design";
import { t } from "@/src/i18n";
import { TribePressable } from "@/src/shell/pressable";

import { exchangeGoogle, finish, flow, message, requestCode, sessionIdFrom, startGoogle, verifyCode, type Finish } from "./flow";
import { resetTo, useSignInEnabled } from "./gate";
import { isOn, useFlags } from "@/src/flags";
import { ClosedNote } from "@/src/features/account/closed-note";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function Button({ testID, label, onPress, primary, busy, disabled }: {
  testID: string; label: string; onPress: () => void; primary?: boolean; busy?: boolean; disabled?: boolean;
}) {
  const c = useColors();
  const off = disabled || busy;
  return (
    <TribePressable
      testID={testID}
      label={label}
      onPress={off ? undefined : onPress}
      disabled={disabled}
      aria-busy={busy || undefined}
      style={[styles.button, primary
        ? { backgroundColor: c.accent, opacity: disabled ? 0.5 : 1 }
        : { backgroundColor: c.surface, borderColor: c.hairline, borderWidth: hairlineWidth }]}
    >
      {busy ? <ActivityIndicator color={primary ? c.onAccent : c.textPrimary} style={styles.spinner} /> : null}
      <Text style={[type.uiStrong, { color: primary ? c.onAccent : c.textPrimary }]}>{label}</Text>
    </TribePressable>
  );
}

function Shell({ testID, children }: { testID: string; children: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View testID={testID} style={{ flex: 1, backgroundColor: c.ground }}>
      <KeyboardAwareScrollView
        bottomOffset={space.l}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.l }]}
      >
        <View style={styles.column}>{children}</View>
      </KeyboardAwareScrollView>
    </View>
  );
}

export function ErrorText({ testID, text }: { testID: string; text: string | null }) {
  const c = useColors();
  if (!text) return null;
  return <Text testID={testID} accessibilityRole="alert" style={[type.meta, { color: c.danger }]}>{text}</Text>;
}

function useFinishRouter() {
  const router = useRouter();
  return (f: Finish, setError: (s: string) => void) => {
    if (f.kind === "home") resetTo(router, "/");
    else if (f.kind === "age") router.replace("/sign-in/age");
    else if (f.kind === "under18") router.replace({ pathname: "/sign-in/age", params: { declined: "1" } });
    else setError(f.text);
  };
}

export function WelcomeScreen() {
  const c = useColors();
  const router = useRouter();
  const flags = useFlags();
  const params = useLocalSearchParams<{ error?: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(params.error === "google" ? t("auth.googleFailed") : null);
  const go = useFinishRouter();

  const google = async () => {
    setError(null);
    setBusy(true);
    const f = await startGoogle();
    setBusy(false);
    if (f) go(f, setError);
  };

  return (
    <Shell testID="welcome-screen">
      <View style={styles.hero}>
        <Text testID="welcome-wordmark" accessibilityRole="header" accessibilityLabel={t("wordmark.label")} maxFontSizeMultiplier={1.3}
          style={{ fontFamily: brandFont.family, fontSize: 64, lineHeight: 72, color: c.textPrimary }}>Tribe</Text>
        <Text style={[type.body, { color: c.textSecondary }]}>{t("auth.welcome.line")}</Text>
      </View>
      <View style={styles.actions}>
        {isOn(flags, "identity.google") ? (
          <Button testID="welcome-google-button" label={t("auth.google")} onPress={google} busy={busy} />
        ) : null}
        {isOn(flags, "identity.email_otp") ? (
          <Button testID="welcome-email-button" label={t("auth.email")} primary onPress={() => router.push("/sign-in/email")} />
        ) : null}
        <ErrorText testID="welcome-error" text={error} />
        <ClosedNote />
      </View>
    </Shell>
  );
}

export function EmailScreen() {
  const c = useColors();
  const router = useRouter();
  const [email, setEmail] = useState(flow.email);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const value = email.trim();
    if (!EMAIL_RE.test(value)) return setError(t("auth.email.invalid"));
    setError(null);
    setBusy(true);
    const r = await requestCode(value);
    setBusy(false);
    if (!r.ok) return setError(r.problem.status === 422 ? t("auth.email.invalid") : message(r.problem));
    flow.email = value;
    router.push("/sign-in/code");
  };

  return (
    <Shell testID="email-screen">
      <Text accessibilityRole="header" style={[type.title, { color: c.textPrimary }]}>{t("auth.email.title")}</Text>
      <Text style={[type.ui, { color: c.textSecondary }]}>{t("auth.email.hint")}</Text>
      <TextInput
        testID="email-input"
        value={email}
        onChangeText={(v) => { setEmail(v); setError(null); }}
        onSubmitEditing={submit}
        placeholder={t("auth.email.placeholder")}
        placeholderTextColor={c.textMuted}
        accessibilityLabel={t("auth.email.title")}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        inputMode="email"
        returnKeyType="send"
        maxLength={254}
        style={[styles.field, type.body, { backgroundColor: c.sunken, color: c.textPrimary, borderColor: error ? c.danger : c.hairline }]}
      />
      <ErrorText testID="email-error" text={error} />
      <Button testID="email-continue-button" label={t("auth.continue")} primary busy={busy} disabled={!email.trim()} onPress={submit} />
    </Shell>
  );
}

export function CodeScreen() {
  const c = useColors();
  const router = useRouter();
  const go = useFinishRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const sent = useRef(false);

  useEffect(() => {
    if (!flow.email) router.replace("/sign-in/email");
  }, [router]);

  const submit = async (value: string) => {
    if (busy || value.length !== 6) return;
    setError(null);
    setBusy(true);
    const r = await verifyCode(flow.email, value);
    if (!r.ok) {
      setBusy(false);
      setCode("");
      if (r.problem.reason === "code_expired") return setError(t("auth.code.expired"));
      return setError(r.problem.status === 400 ? t("auth.code.wrong") : message(r.problem));
    }
    flow.ticket = r.data.ticket;
    const f = r.data.needs_age_confirmation ? ({ kind: "age" } as Finish) : await finish();
    setBusy(false);
    go(f, setError);
  };

  const onChange = (v: string) => {
    const digits = v.replace(/\D/g, "").slice(0, 6); // a pasted "123 456" or "Code: 123456" still works
    setCode(digits);
    setError(null);
    if (digits.length === 6 && !sent.current) {
      sent.current = true;
      void submit(digits).finally(() => { sent.current = false; });
    }
  };

  const resend = async () => {
    setError(null);
    const r = await requestCode(flow.email);
    if (r.ok) setNote(t("auth.code.resent"));
    else setError(message(r.problem));
  };

  return (
    <Shell testID="code-screen">
      <Text accessibilityRole="header" style={[type.title, { color: c.textPrimary }]}>{t("auth.code.title")}</Text>
      <Text testID="code-sent-to" style={[type.ui, { color: c.textSecondary }]}>{t("auth.code.sentTo")} {flow.email}</Text>
      <TextInput
        testID="code-input"
        value={code}
        onChangeText={onChange}
        accessibilityLabel={t("auth.code.label")}
        placeholder="000000"
        placeholderTextColor={c.textMuted}
        autoFocus
        keyboardType="number-pad"
        inputMode="numeric"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={12}
        editable={!busy}
        style={[styles.field, styles.code, { backgroundColor: c.sunken, color: c.textPrimary, borderColor: error ? c.danger : c.hairline }]}
      />
      <ErrorText testID="code-error" text={error} />
      {note && !error ? <Text testID="code-note" style={[type.meta, { color: c.textMuted }]}>{note}</Text> : null}
      <Button testID="code-continue-button" label={t("auth.continue")} primary busy={busy} disabled={code.length !== 6} onPress={() => submit(code)} />
      <TribePressable testID="code-resend-button" label={t("auth.code.resend")} role="link" onPress={resend} style={styles.link}>
        <Text style={[type.ui, { color: c.accent }]}>{t("auth.code.resend")}</Text>
      </TribePressable>
    </Shell>
  );
}

export function AgeScreen() {
  const c = useColors();
  const router = useRouter();
  const params = useLocalSearchParams<{ declined?: string }>();
  const go = useFinishRouter();
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const [declined, setDeclined] = useState(params.declined === "1");
  const [error, setError] = useState<string | null>(null);

  const answer = async (yes: boolean) => {
    setError(null);
    setBusy(yes ? "yes" : "no");
    const f = await finish(yes);
    setBusy(null);
    if (f.kind === "under18") setDeclined(true);
    else go(f, setError);
  };

  if (declined) {
    return (
      <Shell testID="age-declined-screen">
        <Text testID="age-declined-message" accessibilityRole="header" style={[type.title, { color: c.textPrimary }]}>
          {t("auth.age.declined")}
        </Text>
        <TribePressable testID="age-declined-back-button" label={t("auth.backToStart")} role="link" style={styles.link}
          onPress={() => router.replace("/welcome")}>
          <Text style={[type.ui, { color: c.accent }]}>{t("auth.backToStart")}</Text>
        </TribePressable>
      </Shell>
    );
  }
  return (
    <Shell testID="age-screen">
      <Text accessibilityRole="header" style={[type.title, { color: c.textPrimary }]}>{t("auth.age.title")}</Text>
      <Text style={[type.ui, { color: c.textSecondary }]}>{t("auth.age.body")}</Text>
      <View style={styles.actions}>
        <Button testID="age-confirm-button" label={t("auth.age.yes")} primary busy={busy === "yes"} disabled={busy === "no"} onPress={() => answer(true)} />
        <Button testID="age-decline-button" label={t("auth.age.no")} busy={busy === "no"} disabled={busy === "yes"} onPress={() => answer(false)} />
        <ErrorText testID="age-error" text={error} />
      </View>
    </Shell>
  );
}

/** Web return from the Google page: `/auth-callback#session_id=…`. The fragment never reaches any server log. */
export function CallbackScreen() {
  const c = useColors();
  const router = useRouter();
  const go = useFinishRouter();
  const enabled = useSignInEnabled();
  const done = useRef(false);

  useEffect(() => {
    if (done.current || typeof window === "undefined") return;
    done.current = true;
    const sid = sessionIdFrom(window.location.hash || window.location.search);
    window.history.replaceState(null, "", window.location.pathname); // drop the one-time id from the address bar
    if (!sid) {
      router.replace({ pathname: "/welcome", params: { error: "google" } });
      return;
    }
    void exchangeGoogle(sid).then((f) =>
      go(f, () => router.replace({ pathname: "/welcome", params: { error: "google" } })));
  }, [router, go, enabled]);

  return (
    <View testID="auth-callback-screen" style={[styles.center, { backgroundColor: c.ground }]}>
      <ActivityIndicator color={c.textMuted} />
      <Text style={[type.meta, { color: c.textMuted }]}>{t("auth.finishing")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, paddingHorizontal: gutter.form },
  column: { width: "100%", maxWidth: 440, alignSelf: "center", flexGrow: 1, gap: space.m },
  hero: { flexGrow: 1, justifyContent: "center", gap: space.m12, paddingVertical: space.xxl },
  actions: { gap: space.m12 },
  button: {
    minHeight: 50, borderRadius: radius.control, paddingHorizontal: space.m,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.s,
  },
  spinner: { marginRight: space.xs },
  field: { minHeight: layout.target, borderRadius: radius.control, borderWidth: 1, paddingHorizontal: space.m12, paddingVertical: space.s },
  code: { fontSize: 24, lineHeight: 32, letterSpacing: 6, fontVariant: ["tabular-nums"] },
  link: { alignSelf: "flex-start", justifyContent: "center", paddingVertical: space.xs },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.s },
});
