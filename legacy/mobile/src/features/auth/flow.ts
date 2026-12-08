// The sign-in flow's shared steps (Tribe 8 P6). Screens call these; nothing here keeps a code, and the one-time
// ticket lives only in memory until it is exchanged.
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";

import { t } from "@/src/i18n";

import { call, WEB, type Problem, type SessionOut, type Verified } from "./api";
import { establish } from "./session";

// The Emergent-managed Google Auth page (constant by design, per the integration playbook).
const GOOGLE_AUTH = "https://auth.emergentagent.com/";

export const flow: { email: string; ticket: string | null } = { email: "", ticket: null };

export function message(p: Problem): string {
  if (p.status === 0) return t("auth.network");
  if (p.busy) return t("common.tryAgainMoment"); // T11 REQ-18: still shed after the retries
  if (p.status === 429) {
    const mins = Math.max(1, Math.ceil((p.retry_after ?? 60) / 60));
    return `${t("auth.tryAgainIn")} ${mins} ${t("auth.minutes")}`;
  }
  return p.title || t("auth.network");
}

export async function requestCode(email: string) {
  return call<{ status: string }>("/email/request", { method: "POST", body: { email } });
}

export async function verifyCode(email: string, code: string) {
  return call<Verified>("/email/verify", { method: "POST", body: { email, code } });
}

export type Finish = { kind: "home" } | { kind: "age" } | { kind: "under18" } | { kind: "error"; text: string };

/** Exchange the in-memory ticket for a session. `age` is undefined until the 18+ screen has been answered. */
export async function finish(age?: boolean): Promise<Finish> {
  if (!flow.ticket) return { kind: "error", text: t("auth.expired") };
  const device = WEB ? "web" : (process.env.EXPO_OS ?? "unknown");
  const r = await call<SessionOut>("/session", { method: "POST", body: { ticket: flow.ticket, age_confirmed: age ?? null, device } });
  if (r.ok) {
    flow.ticket = null;
    await establish(r.data);
    return { kind: "home" };
  }
  if (r.problem.needs_age_confirmation) return { kind: "age" };
  flow.ticket = null;
  if (r.problem.under_18) return { kind: "under18" };
  if (r.problem.locked) return { kind: "error", text: t("auth.locked") }; // Tribe 9 P2 (REQ-14)
  return { kind: "error", text: r.problem.status === 400 ? t("auth.expired") : message(r.problem) };
}

export function sessionIdFrom(url: string): string | null {
  const m = /[#?&]session_id=([^&#]+)/.exec(url);
  return m ? decodeURIComponent(m[1]) : null;
}

/** After Google returns a session_id: the server exchanges it, then the same ticket path as email. */
export async function exchangeGoogle(sessionId: string): Promise<Finish> {
  const r = await call<Verified>("/google/exchange", { method: "POST", body: { session_id: sessionId } });
  if (!r.ok) return { kind: "error", text: r.problem.status === 0 ? t("auth.network") : t("auth.googleFailed") };
  flow.ticket = r.data.ticket;
  return r.data.needs_age_confirmation ? { kind: "age" } : finish();
}

/**
 * Start Google sign-in.
 * - **Web:** this page navigates away to the auth page, which returns to `/auth-callback#session_id=…`.
 * - **Native:** an auth session in the system browser returns to `auth-callback`.
 * Returns null when the person cancelled or the flow failed.
 */
export async function startGoogle(): Promise<Finish | null> {
  if (WEB) {
    const redirect = `${window.location.origin}/auth-callback`;
    window.location.assign(`${GOOGLE_AUTH}?redirect=${encodeURIComponent(redirect)}`);
    return null;
  }
  const redirect = Linking.createURL("auth-callback");
  const res = await WebBrowser.openAuthSessionAsync(`${GOOGLE_AUTH}?redirect=${encodeURIComponent(redirect)}`, redirect);
  const sid = res.type === "success" ? sessionIdFrom(res.url) : null;
  if (!sid) return { kind: "error", text: t("auth.googleFailed") };
  return exchangeGoogle(sid);
}
