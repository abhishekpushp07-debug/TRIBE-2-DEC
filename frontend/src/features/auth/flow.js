// The sign-in flow's shared steps (mirrors mobile flow.ts, web branch). Nothing here keeps a code, and the one-time
// ticket lives only in memory until it is exchanged.
import { call } from "./api";
import { establish, onLeave } from "./session";
import { t } from "../../i18n";

// The Emergent-managed Google Auth page (constant by design, per the integration playbook; same as mobile).
const GOOGLE_AUTH = "https://auth.emergentagent.com/";

export const flow = { email: "", ticket: null };
onLeave(() => {
  flow.email = ""; // 9w REQ-6: the previous account's address must not prefill the next sign-in
  flow.ticket = null;
});

export function message(p) {
  if (p.status === 0) return t("auth.network");
  if (p.busy) return t("common.tryAgainMoment"); // T11 REQ-18: still shed after the retries
  if (p.status === 429) {
    const mins = Math.max(1, Math.ceil((p.retry_after ?? 60) / 60));
    return `${t("auth.tryAgainIn")} ${mins} ${t("auth.minutes")}`;
  }
  return p.title || t("auth.network");
}

export function requestCode(email) {
  return call("/email/request", { method: "POST", body: { email } });
}

export function verifyCode(email, code) {
  return call("/email/verify", { method: "POST", body: { email, code } });
}

/** Exchange the in-memory ticket for a session. `age` is undefined until the 18+ screen has been answered. */
export async function finish(age) {
  if (!flow.ticket) return { kind: "error", text: t("auth.expired") };
  const r = await call("/session", { method: "POST", body: { ticket: flow.ticket, age_confirmed: age ?? null, device: "web" } });
  if (r.ok) {
    flow.ticket = null;
    establish(r.data);
    return { kind: "home" };
  }
  if (r.problem.needs_age_confirmation) return { kind: "age" };
  flow.ticket = null;
  if (r.problem.under_18) return { kind: "under18" };
  if (r.problem.locked) return { kind: "error", text: t("auth.locked") }; // Tribe 9 P2 (REQ-14), as mobile flow.ts
  return { kind: "error", text: r.problem.status === 400 ? t("auth.expired") : message(r.problem) };
}

export function sessionIdFrom(url) {
  const m = /[#?&]session_id=([^&#]+)/.exec(url);
  return m ? decodeURIComponent(m[1]) : null;
}

/** After Google returns a session_id: the server exchanges it, then the same ticket path as email. */
export async function exchangeGoogle(sessionId) {
  const r = await call("/google/exchange", { method: "POST", body: { session_id: sessionId } });
  if (!r.ok) return { kind: "error", text: r.problem.status === 0 ? t("auth.network") : t("auth.googleFailed") };
  flow.ticket = r.data.ticket;
  return r.data.needs_age_confirmation ? { kind: "age" } : finish();
}

/** Web: this page navigates away to the auth page, which returns to `/auth-callback#session_id=…`. */
export function startGoogle() {
  const redirect = `${window.location.origin}/auth-callback`;
  window.location.assign(`${GOOGLE_AUTH}?redirect=${encodeURIComponent(redirect)}`);
}
