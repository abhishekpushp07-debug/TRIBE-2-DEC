// Tribe 18 P1/P2 (mirrors mobile features/relationships/logic.ts; parity test in scripts/__tests__/relationships.test.mjs).
export const DURATIONS = ["8h", "7d", "30d", "until_removed"];

/** A card answer: shown, or unavailable. Every unavailable reason (unknown, closed, nothing visible, blocked either
 * way) is the same 404, so the app shows one state and can't tell them apart either. */
export function cardState(r) {
  if (r.ok) return "shown";
  return r.problem.status === 404 ? "unavailable" : "error";
}

/** The key for a block or unblock failure. 404 on unblock: that block is already gone (another device). */
export function blockMessageKey(op, status) {
  if (status === 404) return "relationships.unavailable";
  return op === "block" ? "relationships.blockFailed" : "relationships.unblockFailed";
}

/** Pages of a list (blocked or muted), appended in order, without duplicates; a removed handle drops out. */
export function mergePages(pages, removed) {
  const seen = new Set();
  const out = [];
  for (const p of pages) for (const b of p) {
    if (seen.has(b.handle) || removed.has(b.handle)) continue;
    seen.add(b.handle);
    out.push(b);
  }
  return out;
}

/** Time left on a mute, as a string key and a count: null is "until you unmute". Whole units, rounded up. */
export function timeLeft(seconds) {
  if (seconds === null) return { key: "relationships.left.untilRemoved", n: 0 };
  if (seconds >= 86400) return { key: "relationships.left.days", n: Math.ceil(seconds / 86400) };
  if (seconds >= 3600) return { key: "relationships.left.hours", n: Math.ceil(seconds / 3600) };
  return { key: "relationships.left.minutes", n: Math.max(1, Math.ceil(seconds / 60)) };
}
