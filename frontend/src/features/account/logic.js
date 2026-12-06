// Tribe 18 P3c (mirrors mobile features/account/logic.ts; parity test in scripts/__tests__/account.test.mjs).

/** What the screen shows: the explanation (start), the code step, or the pending card. */
export function stepFor(d, codeSent) {
  if (d?.state === "pending") return "pending";
  return codeSent ? "code" : "explain";
}

/** A problem from request, code or cancel, as one string key. A 409 on cancel means the erase began, unless the
 * server still says pending (another device changed the rev): then the screen reloads the status instead. */
export function deletionMessageKey(op, p) {
  if (p.status === 0) return "auth.network";
  if (op === "cancel" && p.status === 409) return p.state === "pending" ? "account.delete.changed" : "account.delete.started";
  if (p.status === 429) return "auth.tryAgainIn";
  if (p.reason === "code_wrong" || p.status === 400) return "auth.code.wrong";
  if (p.reason === "code_expired") return "auth.code.expired";
  if (p.status === 403) return "account.delete.proof";
  return "account.delete.failed";
}

/** The pending card's date, in the active locale, day precision (the erase runs on that day or soon after). */
export function dueDate(iso, locale) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
}

/** Welcome's "This account is closed" note: shown after a sign-out once the remembered deletion date has passed. */
export function closedNote(rememberedIso, now) {
  if (!rememberedIso) return false;
  const t = new Date(rememberedIso).getTime();
  return !Number.isNaN(t) && t <= now;
}

/** The six-digit code, from whatever was typed or pasted. */
export function digits(v) {
  return v.replace(/\D/g, "").slice(0, 6);
}

export const DELETED = ["account.delete.gone.signIn", "account.delete.gone.profile", "account.delete.gone.photos", "account.delete.gone.relationships"];
export const KEPT = ["account.delete.kept.security", "account.delete.kept.blocks", "account.delete.kept.register"];
