// Tribe 18 P3c (mirrors mobile features/account/api.ts): the deletion routes through the one web client (T11 retry
// and one Idempotency-Key per action, the session refresh, T12 problems). Literal paths, so the web-use audit sees them.
import { authed } from "../auth/session";

/** The pending deletion's date, kept in this browser so Welcome can say the account is closed after the erase. A date
 * only: no token, code or session value (9w REQ-11). */
export const REMEMBER_KEY = "tribe_deletion_effective_at";

export const getDeletion = () => authed("/api/v1/account/deletion");

export const sendCode = () => authed("/api/v1/account/deletion/code", { method: "POST" });

/** With the emailed code, or with none when the sign-in on this browser is under 10 minutes old. */
export const requestDeletion = (code) => authed("/api/v1/account/deletion", { method: "POST", body: code ? { code } : {} });

export const cancelDeletion = (rev) => authed(`/api/v1/account/deletion?rev=${rev}`, { method: "DELETE" });

function store() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function remember(d) {
  const s = store();
  if (!s || !d) return;
  try {
    if (d.state === "pending" && d.effective_at) s.setItem(REMEMBER_KEY, d.effective_at);
    else s.removeItem(REMEMBER_KEY);
  } catch {
    // storage blocked: Welcome simply won't show the closed note
  }
}

export function remembered() {
  try {
    return store()?.getItem(REMEMBER_KEY) ?? null;
  } catch {
    return null;
  }
}
