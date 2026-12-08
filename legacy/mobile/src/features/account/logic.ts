// Tribe 18 P3c (CS-024, REQ-111/112): Settings → Delete account. Pure logic and copy keys, so the Node test can run them.
import type { StringKey } from "@/src/i18n";

export type DeletionState = "none" | "pending" | "cancelled" | "erasing" | "erased";
export type Deletion = { state: DeletionState; effective_at: string | null; requested_at?: string | null; rev: number };
export type Problem = { status: number; reason?: string; state?: string };

/** What the screen shows: the explanation (start), the code step, or the pending card. */
export type Step = "explain" | "code" | "pending";

export function stepFor(d: Deletion | null | undefined, codeSent: boolean): Step {
  if (d?.state === "pending") return "pending";
  return codeSent ? "code" : "explain";
}

/** A problem from request, code or cancel, as one string key. A 409 on cancel means the erase began, unless the
 * server still says pending (another device changed the rev): then the screen reloads the status instead. */
export function deletionMessageKey(op: "code" | "request" | "cancel", p: Problem): StringKey {
  if (p.status === 0) return "auth.network";
  if (op === "cancel" && p.status === 409) return p.state === "pending" ? "account.delete.changed" : "account.delete.started";
  if (p.status === 429) return "auth.tryAgainIn";
  if (p.reason === "code_wrong" || p.status === 400) return "auth.code.wrong";
  if (p.reason === "code_expired") return "auth.code.expired";
  if (p.status === 403) return "account.delete.proof";
  return "account.delete.failed";
}

/** The pending card's date, in the device's locale, day precision (the erase runs on that day or soon after). */
export function dueDate(iso: string | null, locale: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
}

/** Welcome's "This account is closed" note: shown after a sign-out once the remembered deletion date has passed. */
export function closedNote(rememberedIso: string | null, now: number): boolean {
  if (!rememberedIso) return false;
  const t = new Date(rememberedIso).getTime();
  return !Number.isNaN(t) && t <= now;
}

/** The six-digit code, from whatever was typed or pasted. */
export function digits(v: string): string {
  return v.replace(/\D/g, "").slice(0, 6);
}

export const DELETED: StringKey[] = ["account.delete.gone.signIn", "account.delete.gone.profile", "account.delete.gone.photos",
  "account.delete.gone.relationships"];
export const KEPT: StringKey[] = ["account.delete.kept.security", "account.delete.kept.blocks", "account.delete.kept.register"];
