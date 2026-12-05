// Tribe 18 P1 (CS-022): pure helpers for the card and the blocked list, testable in plain Node.
export type Card = { handle: string; fields: Partial<Record<"display_name" | "headline" | "pronouns", string>> & { avatar?: { asset_id: string } } };
export type Blocked = { handle: string; blocked_at: string };
export type BlockedPage = { blocks: Blocked[]; next_cursor: string | null };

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

/** Pages of the blocked list, appended in order, without duplicates; an unblocked handle drops out. */
export function mergePages(pages: BlockedPage[], removed: ReadonlySet<string>): Blocked[] {
  const seen = new Set<string>();
  const out: Blocked[] = [];
  for (const p of pages) for (const b of p.blocks) {
    if (seen.has(b.handle) || removed.has(b.handle)) continue;
    seen.add(b.handle);
    out.push(b);
  }
  return out;
}
