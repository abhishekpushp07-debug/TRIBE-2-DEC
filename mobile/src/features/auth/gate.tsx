// The auth gate (Tribe 8 P6, REQ-22). It is active only while a sign-in method's flag is on in the verified flags.
// Production builds trust no preview key (REQ-27), so the identity flags stay at their built-in default (off) and the
// app behaves exactly as before. When the gate is active:
// - a signed-out person lands on Welcome, with no tabs;
// - a signed-in person never sees the sign-in screens.
import { useRouter, useSegments } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";

import { useColors } from "@/src/design";
import { isOn, refreshFlags, useFlags } from "@/src/flags";

import { bootstrap, skipAuth, useAuth } from "./session";

const AUTH_ROUTES = new Set(["welcome", "sign-in", "auth-callback"]);

/** T9-R1: drop every screen of the previous tree, then show `href`, so nothing of the last identity stays mounted.
 * One call per target: the gate's effect re-runs while the stack is changing, and a second dismissAll would act on
 * a stale stack. */
let lastReset: { href: string; at: number } | null = null;
export function resetTo(router: ReturnType<typeof useRouter>, href: "/welcome" | "/"): void {
  const now = Date.now();
  if (lastReset && lastReset.href === href && now - lastReset.at < 1000) return;
  lastReset = { href, at: now };
  if (router.canDismiss()) router.dismissAll();
  router.replace(href);
}

export function useSignInEnabled(): boolean {
  const flags = useFlags();
  return isOn(flags, "identity.email_otp") || isOn(flags, "identity.google");
}

export function AuthGate({ children }: { children: ReactNode }) {
  const c = useColors();
  const router = useRouter();
  const segments = useSegments();
  const auth = useAuth();
  const enabled = useSignInEnabled();
  const [flagsSettled, setFlagsSettled] = useState(false);

  useEffect(() => {
    void refreshFlags()
      .then((f) => (isOn(f, "identity.email_otp") || isOn(f, "identity.google") ? bootstrap() : skipAuth()))
      .catch(() => skipAuth())
      .finally(() => setFlagsSettled(true));
  }, []);

  const inAuth = AUTH_ROUTES.has(String(segments[0] ?? ""));
  const ready = flagsSettled && auth.status !== "loading";

  useEffect(() => {
    if (!ready) return;
    if (!enabled) {
      if (inAuth) router.replace("/");
    } else if (auth.status === "signed_out" && !inAuth) {
      resetTo(router, "/welcome"); // sign-out, session lost or locked: the signed-in tree is unmounted
    } else if (auth.status === "signed_in" && inAuth && String(segments[0]) !== "auth-callback") {
      resetTo(router, "/");
    }
  }, [ready, enabled, auth.status, inAuth, segments, router]);

  // Until the flags and the session are known, show the plain ground: never a flash of tabs before Welcome.
  const hold = !ready || (enabled && auth.status === "signed_out" && !inAuth);
  return (
    <View style={{ flex: 1, backgroundColor: c.ground }}>
      {children}
      {hold ? <View testID="auth-gate-hold" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: c.ground }} /> : null}
    </View>
  );
}
