// Tribe 18 P1 (CS-022): pure helpers for the card and the blocked list, testable in plain Node.
export type Card = {
  handle: string;
  fields: Partial<Record<"display_name" | "headline" | "pronouns", string>> & { avatar?: { asset_id: string } };
  muted?: { until: string | null }; // T18 P2: only on my own answer, when I muted this person
};
export type Blocked = { handle: string; blocked_at: string };
export type BlockedPage = { blocks: Blocked[]; next_cursor: string | null };
export type Muted = { handle: string; until: string | null; seconds_left: number | null };
export type MutedPage = { mutes: Muted[]; next_cursor: string | null };
export const DURATIONS = ["8h", "7d", "30d", "until_removed"] as const;
export type Duration = (typeof DURATIONS)[number];

/** A card answer: shown, or unavailable. Every unavailable reason (unknown, closed, nothing visible, blocked either
 * way) is the same 404, so the app shows one state and can't tell them apart either. */
export function cardState(r: { ok: true; data: Card } | { ok: false; problem: { status: number } }): "shown" | "unavailable" | "error" {
  if (r.ok) return "shown";
  return r.problem.status === 404 ? "unavailable" : "error";
}

/** The key for a block or unblock failure. 404 on unblock: that block is already gone (another device). */
export function blockMessageKey(op: "block" | "unblock", status?: number): "relationships.unavailable" | "relationships.blockFailed" | "relationships.unblockFailed" {
  if (status === 404) return "relationships.unavailable";
  return op === "block" ? "relationships.blockFailed" : "relationships.unblockFailed";
}

/** Pages of a list (blocked or muted), appended in order, without duplicates; a removed handle drops out. */
export function mergePages<T extends { handle: string }>(pages: T[][], removed: ReadonlySet<string>): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const p of pages) for (const b of p) {
    if (seen.has(b.handle) || removed.has(b.handle)) continue;
    seen.add(b.handle);
    out.push(b);
  }
  return out;
}

/** Time left on a mute, as a string key and a count: null is "until you unmute". Whole units, rounded up, so a mute
 * never shows "0" while it still holds. */
export function timeLeft(seconds: number | null): { key: "relationships.left.untilRemoved" | "relationships.left.days" | "relationships.left.hours" | "relationships.left.minutes"; n: number } {
  if (seconds === null) return { key: "relationships.left.untilRemoved", n: 0 };
  if (seconds >= 86400) return { key: "relationships.left.days", n: Math.ceil(seconds / 86400) };
  if (seconds >= 3600) return { key: "relationships.left.hours", n: Math.ceil(seconds / 3600) };
  return { key: "relationships.left.minutes", n: Math.max(1, Math.ceil(seconds / 60)) };
}
